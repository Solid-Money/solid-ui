import {
  formatAiApiLongDate,
  formatAiApiMonth,
  formatAiApiShortDate,
} from '@/components/AiApi/aiApiFormat';
import { formatCashbackRate } from '@/components/Rewards/NewRewards/categoryCashback';

import type {
  CashbackBandsTier,
  CashbackRowBand,
  RewardsCashbackBands,
  RewardsTier,
  RewardsUserData,
} from '@/lib/types';

/**
 * Cashback bands: each tier earns its full rate on the first part of a month's
 * eligible card spend, then a base rate on the rest, with no monthly cap.
 *
 * The backend decides who is on them, and says so by sending `cashbackBands` on
 * the rewards data. That block is the whole gate: every surface here asks
 * {@link resolveCashbackBands}, and without it shows today's capped program
 * exactly as before. Every figure — the rates, the limits, what was spent, when
 * the month resets — is the API's; nothing below knows what Core earns.
 */

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/** A missing, non-finite or negative amount counts as nothing rather than NaN. */
const toPositive = (value: unknown): number => (isFiniteNumber(value) && value > 0 ? value : 0);

/** Under half a cent is no spend: float dust from a split landing exactly on the line. */
const SPEND_EPSILON = 0.005;

const MONTH_PATTERN = /^\d{4}-\d{2}$/;

/**
 * The user's bands, or undefined for anyone on today's capped program.
 *
 * A block without a limit or rates to quote cannot be drawn honestly, so it
 * counts as absent: the cap screens the backend still describes are a better
 * answer than a bands table of zeros.
 */
export const resolveCashbackBands = (
  rewards: Pick<RewardsUserData, 'cashbackBands'> | undefined,
): RewardsCashbackBands | undefined => {
  const bands = rewards?.cashbackBands;
  if (!bands || typeof bands !== 'object') return undefined;
  if (toPositive(bands.limitUsd) <= 0) return undefined;
  if (!isFiniteNumber(bands.fullRate) || !isFiniteNumber(bands.baseRate)) return undefined;
  return bands;
};

/**
 * One tier's full-rate band, for that tier's page: from `tiers`, falling back
 * to the top-level figures for the user's own tier.
 */
export const cashbackBandForTier = (
  bands: RewardsCashbackBands | undefined,
  tier: RewardsTier | undefined,
): CashbackBandsTier | undefined => {
  if (!bands || !tier) return undefined;
  const listed = Array.isArray(bands.tiers)
    ? bands.tiers.find(entry => entry?.tier === tier)
    : undefined;
  const band =
    listed ??
    (bands.tier === tier
      ? { tier, fullRate: bands.fullRate, limitUsd: bands.limitUsd }
      : undefined);
  if (!band || !isFiniteNumber(band.fullRate) || band.fullRate < 0) return undefined;
  return toPositive(band.limitUsd) > 0 ? band : undefined;
};

/** "3%", from percentage points. */
export const formatBandRate = (points: number): string => formatCashbackRate(toPositive(points));

/** "$1,000": whole dollars, rounded down so a month is never shown past where it is. */
export const formatBandUsd = (amount: number): string =>
  `$${Math.floor(toPositive(amount) + 1e-9).toLocaleString('en-US')}`;

/** "$40.00": a part of one purchase, to the cent. */
const formatSpendUsd = (amount: number): string =>
  `$${toPositive(amount).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

/** "November", from a band's 'YYYY-MM'. */
const formatBandMonth = (month: string): string | undefined =>
  MONTH_PATTERN.test(month) ? formatAiApiMonth(`${month}-01T00:00:00Z`) : undefined;

/** The month a purchase made now counts in: 'YYYY-MM', UTC, as the bands are kept. */
export const utcBandMonth = (now: Date = new Date()): string =>
  `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;

/** How far the month's spend has filled each part of the band bar, 0-1. */
export interface CashbackBandProgress {
  /** The full-rate band: spent over its limit. Full once the month is past it. */
  firstBand: number;
  /**
   * Spend past the band. The rest is open-ended, so its track is drawn as one
   * more limit's worth of spend: half full at 1.5× the limit, full from 2×.
   */
  rest: number;
}

export const cashbackBandProgress = (bands: RewardsCashbackBands): CashbackBandProgress => {
  const limit = toPositive(bands.limitUsd);
  const spent = toPositive(bands.spentUsd);
  if (limit <= 0) return { firstBand: 0, rest: 0 };
  if (bands.state === 'after') {
    return { firstBand: 1, rest: Math.min(1, Math.max(0, spent - limit) / limit) };
  }
  return { firstBand: Math.min(1, spent / limit), rest: 0 };
};

/** The month's bands, as the Rewards card and the cashback sheet print them. */
export interface CashbackBandsSummary {
  state: 'inside' | 'after';
  /** "4%" — what the next purchase earns. */
  currentRateLabel: string;
  /** "4%" — the tier's rate inside the band. */
  fullRateLabel: string;
  /** "1%" — the rate past it. */
  baseRateLabel: string;
  /** "$2,000" — the band's limit. */
  limitLabel: string;
  /** "$640" — spend counted inside the band. */
  fullRateSpentLabel: string;
  /** "$300" — spend counted past the band; "$0" while inside it. */
  baseRateSpentLabel: string;
  /** "Dec 1" — when the counter starts again. Absent when the date can't be read. */
  resetsLabel?: string;
  /**
   * "Jun 30, 2027" — the user keeps their previous terms until then. Absent
   * for everyone on today's terms, or when the date can't be read.
   */
  previousTermsUntilLabel?: string;
  progress: CashbackBandProgress;
}

export const summarizeCashbackBands = (
  bands: RewardsCashbackBands | undefined,
): CashbackBandsSummary | undefined => {
  if (!bands) return undefined;
  const limit = toPositive(bands.limitUsd);
  const spent = toPositive(bands.spentUsd);
  const state = bands.state === 'after' ? 'after' : 'inside';
  const currentRate = isFiniteNumber(bands.currentRate)
    ? bands.currentRate
    : state === 'after'
      ? bands.baseRate
      : bands.fullRate;
  const resetsAt = typeof bands.resetsAt === 'string' ? Date.parse(bands.resetsAt) : NaN;
  const postponedUntil =
    typeof bands.postponedUntil === 'string' ? Date.parse(bands.postponedUntil) : NaN;

  return {
    state,
    currentRateLabel: formatBandRate(currentRate),
    fullRateLabel: formatBandRate(bands.fullRate),
    baseRateLabel: formatBandRate(bands.baseRate),
    limitLabel: formatBandUsd(limit),
    fullRateSpentLabel: formatBandUsd(Math.min(spent, limit)),
    baseRateSpentLabel: formatBandUsd(Math.max(0, spent - limit)),
    resetsLabel: Number.isFinite(resetsAt) ? formatAiApiShortDate(new Date(resetsAt)) : undefined,
    ...(Number.isFinite(postponedUntil) && {
      previousTermsUntilLabel: formatAiApiLongDate(new Date(postponedUntil)),
    }),
    progress: cashbackBandProgress(bands),
  };
};

/** The tier pages' cashback footnote, with this tier's band and the shared base rate. */
export const cashbackBandsFootnote = (band: CashbackBandsTier, baseRate: number): string =>
  `Cashback is ${formatBandRate(band.fullRate)} on your first ${formatBandUsd(
    band.limitUsd,
  )} of eligible card spend each month and ${formatBandRate(baseRate)} on the rest.`;

/** What a purchase's receipt says about the band it was priced on. */
export interface CashbackRowBandBreakdown {
  /** "3%", "1%" or "3% + 1%". */
  rateLabel: string;
  /** The tier the band was priced at, when the row names it. */
  tier?: RewardsTier;
  /** "Spent this month", or "Spent in November" for an earlier month. */
  spentRowLabel: string;
  /** "$1,060" — the month's counted spend once this purchase was added. */
  spentLabel: string;
  /** Why the purchase earned what it did, when it is not simply the full rate. */
  note?: string;
}

/**
 * The receipt's account of a banded purchase: which rate each part earned, and
 * why.
 *
 * Only for a row the band priced and has finished splitting. A category,
 * campaign or custom-rate row merely counts toward the band, and one still
 * pending has no split yet — both read as before, off the stored rate.
 *
 * @param currentMonth The month a purchase made now counts in ('YYYY-MM'), for
 * the present-tense copy and "back to 3% on the 1st".
 */
export const describeCashbackRowBand = (
  band: CashbackRowBand | undefined,
  currentMonth: string,
): CashbackRowBandBreakdown | undefined => {
  if (!band || !band.priced || band.pending) return undefined;
  if (!isFiniteNumber(band.fullRate) || !isFiniteNumber(band.baseRate)) return undefined;

  const fullSpend = toPositive(band.fullRateSpendUsd);
  const baseSpend = toPositive(band.baseRateSpendUsd);
  const hasFull = fullSpend >= SPEND_EPSILON;
  const hasBase = baseSpend >= SPEND_EPSILON;
  if (!hasFull && !hasBase) return undefined;

  const fullRate = formatBandRate(band.fullRate * 100);
  const baseRate = formatBandRate(band.baseRate * 100);
  const limit =
    toPositive(band.limitUsd) > 0 ? formatBandUsd(toPositive(band.limitUsd)) : undefined;
  const monthName = formatBandMonth(band.month);
  const isCurrentMonth = band.month === currentMonth || !monthName;
  const earns = isCurrentMonth ? 'earns' : 'earned';

  let note: string | undefined;
  if (hasFull && hasBase) {
    const split = `${formatSpendUsd(fullSpend)} ${earns} ${fullRate} and ${formatSpendUsd(
      baseSpend,
    )} ${earns} ${baseRate}.`;
    note = limit ? `This purchase crossed ${limit} for the month: ${split}` : split;
  } else if (hasBase && limit) {
    note = isCurrentMonth
      ? `You passed ${limit} this month, so this purchase earns ${baseRate}. Back to ${fullRate} on the 1st.`
      : `You had passed ${limit} in ${monthName}, so this purchase earned ${baseRate}.`;
  }

  return {
    rateLabel: hasFull && hasBase ? `${fullRate} + ${baseRate}` : hasBase ? baseRate : fullRate,
    tier: band.tier,
    spentRowLabel: isCurrentMonth ? 'Spent this month' : `Spent in ${monthName}`,
    spentLabel: formatBandUsd(toPositive(band.spendBeforeUsd) + toPositive(band.spendUsd)),
    note,
  };
};

/**
 * What another tier's band would have paid on this purchase, in percentage
 * points of it: that tier's full rate on whatever still fit under its limit
 * given the month's spend before the purchase, the base rate on the rest.
 *
 * The flat "amount × next tier's rate" overstates it once a month is past the
 * next tier's band too, so this is what the receipt's upsell prices from.
 */
export const bandedRateForTier = (
  band: CashbackRowBand,
  tierBand: CashbackBandsTier,
  baseRate: number,
): number | undefined => {
  const spend = toPositive(band.spendUsd);
  if (spend < SPEND_EPSILON) return undefined;
  const room = Math.max(0, toPositive(tierBand.limitUsd) - toPositive(band.spendBeforeUsd));
  const fullPart = Math.min(spend, room);
  return (
    (fullPart * toPositive(tierBand.fullRate) + (spend - fullPart) * toPositive(baseRate)) / spend
  );
};
