import { format, isSameYear } from 'date-fns';

import {
  type FullRewardsConfig,
  type PointsProgramBalanceRates,
  type PointsProgramBonusKey,
  type PointsProgramView,
} from '@/lib/types';
import { formatNumber } from '@/lib/utils';

/**
 * The copy behind "How do you earn points?", built from what the backend says
 * the rates are — never from numbers kept in the app.
 *
 * While a points season is live its rates apply (per $1 of activity, per $1
 * of balance per day). Before that, Season 1's apply (per $1 spent or swapped,
 * per $1 held per hour). A rate of 0 means that source earns nothing, so it is
 * left out rather than shown as "0".
 */

/** Season 1 rates: what applies while no season is live. */
export type LegacyPointsRates = PointsProgramView['legacy'];

export interface PointsRateLine {
  key: string;
  label: string;
  value: string;
  /** A short second line under the label. */
  note?: string;
  /** The user's own line, e.g. their tier's multiplier. */
  highlight?: boolean;
  /** A one-off the user already has, e.g. an earned bonus. */
  done?: boolean;
}

export interface PointsRateSection {
  key: 'activity' | 'balances' | 'multipliers' | 'referral' | 'bonuses';
  title: string;
  caption: string;
  lines: PointsRateLine[];
}

const isPositive = (value: number | undefined): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0;

const formatPoints = (value: number) => formatNumber(value, 2, 0);

const formatPercent = (share: number) => `${formatNumber(share * 100, 2, 0)}%`;

/** "1 point", "10 points", "0.5 points". */
export const pointsLabel = (value: number) =>
  `${formatPoints(value)} ${value === 1 ? 'point' : 'points'}`;

/** "Jan 5" this year, "Jan 5, 2028" otherwise. Undefined for a missing or bad date. */
export const formatSeasonDate = (iso: string | null | undefined, now: Date = new Date()) => {
  if (!iso) return undefined;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return undefined;
  return format(date, isSameYear(date, now) ? 'MMM d' : 'MMM d, yyyy');
};

/**
 * One line about the season: "Season 2 started on Jan 5", or "Season 2 starts
 * on Jan 5" while it is announced. Undefined when there is no season to talk
 * about.
 */
export const seasonStatusLabel = (
  program: PointsProgramView | undefined,
  now: Date = new Date(),
) => {
  const season = program?.season;
  if (!season) return undefined;
  const startDate = formatSeasonDate(season.startAt, now);
  if (program.live) {
    const endDate = formatSeasonDate(season.endAt, now);
    if (!startDate) return season.name;
    return endDate
      ? `${season.name} started on ${startDate} and ends on ${endDate}`
      : `${season.name} started on ${startDate}`;
  }
  if (program.scheduled && startDate) return `${season.name} starts on ${startDate}`;
  return undefined;
};

/**
 * Season 1 rates from the rewards config, for a backend that has no points
 * program endpoint yet. A source that is switched off earns 0.
 */
export const legacyRatesFromConfig = (
  config: FullRewardsConfig | undefined,
): LegacyPointsRates | undefined => {
  const points = config?.points;
  if (!points) return undefined;
  return {
    cardSpendPerUsd: points.cardSpendEnabled === false ? 0 : points.cardSpendPointsPerDollar,
    swapPerUsd: points.swapEnabled === false ? 0 : points.swapPointsPerDollar,
    holdingPerUsdPerHour: points.holdingFundsEnabled === false ? 0 : points.holdingFundsMultiplier,
    cardBalancePerUsdPerHour:
      points.cardBalanceEnabled === false ? 0 : (points.cardBalancePointsPerDollarPerHour ?? 0),
  };
};

/** Season 1, holding: what $1 in savings or on the card earns every hour. */
export const legacyHoldDescription = (rates: LegacyPointsRates | undefined) => {
  if (!rates) return 'All your balances count. Money in your savings vaults or card earns points.';
  const savings = rates.holdingPerUsdPerHour;
  const card = rates.cardBalancePerUsdPerHour;
  if (isPositive(savings) && savings === card) {
    return `All your balances count. Every $1 in your savings vaults or card earns ${pointsLabel(savings)} every hour.`;
  }
  const parts = [
    isPositive(savings) &&
      `Every $1 in your savings vaults earns ${pointsLabel(savings)} every hour.`,
    isPositive(card) && `Every $1 on your card earns ${pointsLabel(card)} every hour.`,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' ') : undefined;
};

/** Season 1, activity: what $1 spent or swapped earns. */
export const legacyMoveDescription = (rates: LegacyPointsRates | undefined) => {
  if (!rates) return 'Spending with your card and swapping earn points.';
  const spend = rates.cardSpendPerUsd;
  const swap = rates.swapPerUsd;
  const parts = [
    isPositive(spend) && `Every $1 you spend with your card earns ${pointsLabel(spend)}.`,
    isPositive(swap) &&
      `Every $1 you swap earns ${pointsLabel(swap)}${swap === spend ? ' too' : ''}.`,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' ') : undefined;
};

const BALANCE_LABELS: Record<keyof PointsProgramBalanceRates, string> = {
  usd: 'USD Yield',
  eur: 'EUR Yield',
  btc: 'BTC vault',
  eth: 'ETH vault',
  fuse: 'FUSE in Earn',
  lockedFuse: 'Locked FUSE',
  stocksVault: 'Stocks in vaults',
  stocksWallet: 'Stocks in your wallet',
  creditBorrowed: 'Credit borrowed',
  idleCardBalance: 'Card balance',
};

/** The balances that count as savings, as opposed to card or Credit. */
const SAVINGS_BALANCES = ['usd', 'eur', 'btc', 'eth', 'fuse', 'lockedFuse'] as const;

export const BONUS_LABELS: Record<PointsProgramBonusKey, string> = {
  card: 'Get your card',
  firstDeposit: 'First deposit',
  firstSwap: 'First swap',
  firstStock: 'First stock buy',
  firstEarnDeposit: 'First Earn deposit',
  firstAiApiCall: 'First AI API call',
};

/** The best per-day rate on money saved, for one-line summaries. */
export const topSavingsRate = (balances: PointsProgramBalanceRates) =>
  Math.max(0, ...SAVINGS_BALANCES.map(key => balances[key]).filter(isPositive));

const activitySection = ({ rates }: PointsProgramView): PointsRateSection => ({
  key: 'activity',
  title: 'Spend and swap',
  caption: 'Points per $1',
  lines: [
    { key: 'cardSpend', label: 'Card spend', rate: rates.cardSpendPerUsd },
    {
      key: 'cardSpendFuseCashback',
      label: 'Card spend, cashback in FUSE',
      rate: rates.cardSpendFuseCashbackPerUsd,
    },
    {
      key: 'swap',
      label: 'Swaps and stock buys',
      rate: rates.swapPerUsd,
      note: isPositive(rates.swapDailyCapUsd)
        ? `On up to $${formatNumber(rates.swapDailyCapUsd, 2, 0)} a day`
        : undefined,
    },
    { key: 'aiApi', label: 'AI API', rate: rates.aiApiPerUsd },
    { key: 'membership', label: 'Memberships', rate: rates.membershipPerUsd },
  ]
    .filter(line => isPositive(line.rate))
    .map(({ rate, ...line }) => ({ ...line, value: formatPoints(rate) })),
});

const balancesSection = ({ rates }: PointsProgramView): PointsRateSection => ({
  key: 'balances',
  title: 'Balances',
  caption: 'Points per $1 a day, on your lowest balance of the day',
  // A rate of 0, or one an older backend does not send, earns nothing: left out.
  lines: (Object.keys(BALANCE_LABELS) as (keyof PointsProgramBalanceRates)[]).flatMap(key => {
    const rate = rates.balances[key];
    return isPositive(rate) ? [{ key, label: BALANCE_LABELS[key], value: formatPoints(rate) }] : [];
  }),
});

const multipliersSection = ({
  multipliers,
  myTier,
  myMultiplier,
}: PointsProgramView): PointsRateSection => {
  const ownTier = isPositive(myMultiplier) && myMultiplier > 1 ? myTier : undefined;
  return {
    key: 'multipliers',
    title: 'Tier multipliers',
    caption: 'Prime and Ultra multiply your activity and balance points',
    lines: [
      { key: 'prime', label: 'Prime', multiplier: multipliers.prime, tier: 2 },
      { key: 'ultra', label: 'Ultra', multiplier: multipliers.ultra, tier: 3 },
    ]
      .filter(line => isPositive(line.multiplier) && line.multiplier > 1)
      .map(({ key, label, multiplier, tier }) => ({
        key,
        label,
        value: `×${formatNumber(multiplier, 2, 0)}`,
        ...(ownTier === tier ? { note: 'Your tier', highlight: true } : {}),
      })),
  };
};

const referralSection = ({ referral }: PointsProgramView): PointsRateSection => ({
  key: 'referral',
  title: 'Invite friends',
  caption: 'Earn when the friends you invite earn',
  lines: [
    ...(referral.recurringEnabled && isPositive(referral.recurringShare)
      ? [
          {
            key: 'recurring',
            label: "Your share of friends' points",
            value: formatPercent(referral.recurringShare),
          },
        ]
      : []),
    // A boost window of 0 days means the boost has no time limit.
    ...(referral.boostEnabled && isPositive(referral.boostShare)
      ? [
          {
            key: 'boost',
            label: 'Extra points for your friend',
            value: `+${formatPercent(referral.boostShare)}`,
            ...(isPositive(referral.boostWindowDays)
              ? {
                  note: `For their first ${formatNumber(referral.boostWindowDays, 0, 0)} days`,
                }
              : {}),
          },
        ]
      : []),
  ],
});

const bonusesSection = ({ bonuses }: PointsProgramView): PointsRateSection => ({
  key: 'bonuses',
  title: 'First-time bonuses',
  caption: 'Points for your first time doing each',
  lines: bonuses
    .filter(bonus => BONUS_LABELS[bonus.key] && isPositive(bonus.points))
    .map(bonus => ({
      key: bonus.key,
      label: BONUS_LABELS[bonus.key],
      value: `+${formatPoints(bonus.points)}`,
      ...(bonus.earned ? { note: 'Earned', done: true } : {}),
    })),
});

/**
 * Every way to earn points in a live season, grouped the way the sheet shows
 * them. Sections left with nothing to show are dropped.
 */
export const seasonRateSections = (program: PointsProgramView): PointsRateSection[] =>
  [
    activitySection(program),
    balancesSection(program),
    multipliersSection(program),
    referralSection(program),
    bonusesSection(program),
  ].filter(section => section.lines.length > 0);
