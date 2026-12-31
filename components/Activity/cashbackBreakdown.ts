import {
  categoryCashbackPresentation,
  formatCashbackRate,
} from '@/components/Rewards/NewRewards/categoryCashback';
import { subscriptionCategoryLabel } from '@/components/Rewards/NewRewards/subscriptionBrands';
import {
  TIER_LABELS,
  tierPresentationContent,
} from '@/components/Rewards/NewRewards/tierBenefitsPresentation';
import {
  bandedRateForTier,
  cashbackBandForTier,
  type CashbackRowBandBreakdown,
  describeCashbackRowBand,
  resolveCashbackBands,
  utcBandMonth,
} from '@/lib/cashbackBands';
import {
  earningRateOf,
  type LimitedPurchase,
  limitedPurchaseOf,
} from '@/lib/cashbackPurchaseLimit';
import { IS_TIER_CASHBACK_HARDCODED } from '@/lib/config';
import {
  resolveTierCashbackRate,
  resolveUserCashbackRate,
  TIER_CASHBACK_RATES,
} from '@/lib/tierCashback';
import {
  type Cashback,
  type CashbackCurrency,
  type CashbackInfo,
  RewardsTier,
  type RewardsUserData,
  type TierBenefits,
} from '@/lib/types';
import { CURRENCY_SYMBOLS } from '@/lib/utils/cardHelpers';
import { getEarnedCashbackValue } from '@/lib/utils/spendingInsights';

const DAY_MS = 86_400_000;

/**
 * Categories a charge is billed under that are not subscriptions. A ride or a
 * flight is paid on the category rate exactly like Netflix is, but "Rides
 * subscription" on a Grab receipt describes something the user never bought.
 */
const NON_SUBSCRIPTION_CATEGORIES: ReadonlySet<string> = new Set(['rides', 'airlines']);

/** The tier a purchase is compared against in the upsell line. */
const NEXT_TIER: Record<RewardsTier, RewardsTier | null> = {
  [RewardsTier.CORE]: RewardsTier.PRIME,
  [RewardsTier.PRIME]: RewardsTier.ULTRA,
  [RewardsTier.ULTRA]: null,
};

export type CashbackTiming =
  /** Landed. `paidAt` is the date the escrow matured. */
  | { kind: 'paid'; paidAt: string }
  /** Still held. `holdDays` is the escrow length, when the row's dates give it. */
  | { kind: 'releasing'; payoutAt: string; holdDays?: number };

/** One run of footer copy; `highlight` draws it in brand green. */
export interface CashbackFooterSegment {
  text: string;
  highlight?: boolean;
}

export interface CashbackFooter {
  /**
   * `upsell` — what the next tier would have paid on this purchase.
   * `categories` — the other category rates the user's own tier pays.
   */
  kind: 'upsell' | 'categories';
  segments: CashbackFooterSegment[];
  linkLabel: string;
}

/** Everything the transaction screen's cashback card prints. */
export interface CashbackBreakdown {
  /** "+$2.00", or the status when there is no figure yet. */
  amountLabel: string;
  isIneligible: boolean;
  isSubscription: boolean;
  /** "Standard" / "AI subscription". */
  typeLabel: string;
  /** "3%" — omitted when no rate can be named honestly. "3% + 1%" across a cashback band. */
  rateLabel?: string;
  /** "Core" / "Prime perk". */
  tierLabel?: string;
  /**
   * For a purchase a cashback band priced: the month's spend once it was added,
   * and why it earned the rate it did (Figma 31621:17452 / 31621:17568).
   */
  band?: Pick<CashbackRowBandBreakdown, 'spentRowLabel' | 'spentLabel' | 'note'>;
  /**
   * For a purchase a per-purchase limit cut: "$500.00 of $2,000.00", and that
   * only that first part earned. The amount and the rate above are already
   * the limited ones.
   */
  purchaseLimit?: { valueLabel: string; note: string };
  timing?: CashbackTiming;
  footer?: CashbackFooter;
}

export interface CashbackBreakdownInput {
  info: CashbackInfo;
  /** The raw row, for the rate and dates `CashbackInfo` does not carry. */
  cashback?: Cashback;
  /**
   * What the purchase cost in USD, for the upsell figure on a USD row. A EUR row
   * is quoted on its own euro `fiatAmount` instead, so this is not read for one.
   */
  purchaseUsd: number | null;
  rewardsData?: RewardsUserData;
  tierBenefits?: TierBenefits[];
  /** Now, for which month a banded purchase counts as this one. */
  now?: Date;
}

const isUsableNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

const formatAmount = (value: number, currency: CashbackCurrency): string =>
  `${CURRENCY_SYMBOLS[currency]}${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * What the purchase cost in the row's currency, for the upsell. A EUR row is
 * earned on its euro `fiatAmount`; pricing it from the purchase's dollar value
 * would quote a converted figure next to a euro payout.
 */
const resolvePurchaseAmount = (
  cashback: Cashback | undefined,
  currency: CashbackCurrency,
  purchaseUsd: number | null,
  limited: LimitedPurchase | null,
): number | null => {
  // A limited purchase earned on its first part only, and would have on the
  // next tier too: the upsell is priced on that part, in the row's currency.
  if (limited) return limited.eligible;
  if (currency !== 'EUR') return purchaseUsd;
  const euros = Math.abs(parseFloat(cashback?.fiatAmount ?? ''));
  return Number.isFinite(euros) ? euros : null;
};

/** "A", "A and B", "A, B and C". */
const joinLabels = (labels: string[]): string =>
  labels.length < 2
    ? (labels[0] ?? '')
    : `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`;

/**
 * The tier a purchase was priced at.
 *
 * A row a cashback band priced names its tier, and its stored rate is a blend
 * (or the base rate) that matches no tier, so only the band can answer for it.
 *
 * Any other row does not record the tier itself, and the user's tier today can
 * differ from the one they held at purchase — an upgrade during escrow would
 * otherwise label a 3% purchase "Prime" — so a tier-sourced rate is matched
 * against the launch rates.
 */
const tierForStoredRate = (cashback: Cashback | undefined, percentage: number | undefined) => {
  if (cashback?.cashbackBand?.priced) return cashback.cashbackBand.tier;
  if (percentage === undefined || cashback?.cashbackPercentageSource !== 'Tier') return undefined;
  return (Object.keys(TIER_CASHBACK_RATES) as RewardsTier[]).find(
    tier => Math.abs(TIER_CASHBACK_RATES[tier] - percentage) < 0.001,
  );
};

/**
 * The rate, in percentage points, `tier` would have paid on this purchase, or
 * undefined when that cannot be priced honestly.
 *
 * A purchase a cashback band priced is priced on the next tier's band too —
 * its full rate only on what still fit under that tier's limit given the
 * month's spend so far — never on the flat rate, which would overstate it once
 * the month is past both bands. Without the bands to read that from, or before
 * the band has split the purchase, there is no figure.
 */
const nextTierRate = (
  tier: RewardsTier,
  cashback: Cashback | undefined,
  rewardsData: RewardsUserData | undefined,
  tierBenefits: TierBenefits[] | undefined,
): number | undefined => {
  const band = cashback?.cashbackBand;
  if (band?.priced) {
    if (band.pending) return undefined;
    const bands = resolveCashbackBands(rewardsData);
    const tierBand = cashbackBandForTier(bands, tier);
    return bands && tierBand ? bandedRateForTier(band, tierBand, bands.baseRate) : undefined;
  }
  // A category, campaign or custom-rate row only counts toward the band: its
  // rate is its own, and a higher tier would not have changed it.
  if (band) return undefined;

  const live = tierBenefits?.find(benefits => benefits.tier === tier);
  const liveRate = live ? parseFloat(live.cardCashback.title) : undefined;
  return resolveTierCashbackRate(tier, liveRate, IS_TIER_CASHBACK_HARDCODED);
};

const resolveTiming = (info: CashbackInfo, cashback?: Cashback): CashbackTiming | undefined => {
  if (info.isIneligible) return undefined;

  const payoutAt = info.payoutAt ?? cashback?.payoutAt;
  if (!payoutAt) return undefined;
  if (info.isPaid) return { kind: 'paid', paidAt: payoutAt };

  const payoutMs = new Date(payoutAt).getTime();
  const createdMs = cashback?.createdAt ? new Date(cashback.createdAt).getTime() : NaN;
  const holdDays = Math.round((payoutMs - createdMs) / DAY_MS);

  return {
    kind: 'releasing',
    payoutAt,
    holdDays: Number.isFinite(holdDays) && holdDays > 0 ? holdDays : undefined,
  };
};

/**
 * "Prime would have paid you $4.00 on this purchase, plus 10% on subscriptions."
 * In the row's currency: "€4.00" on a euro purchase.
 */
const resolveUpsell = (
  tier: RewardsTier,
  earned: { value: number; currency: CashbackCurrency; rate?: number },
  purchaseAmount: number | null,
  cashback: Cashback | undefined,
  rewardsData: RewardsUserData | undefined,
  tierBenefits: TierBenefits[] | undefined,
): CashbackFooter | undefined => {
  const next = NEXT_TIER[tier];
  if (!next || !purchaseAmount) return undefined;

  const nextRate = nextTierRate(next, cashback, rewardsData, tierBenefits);
  if (nextRate === undefined) return undefined;
  const live = tierBenefits?.find(benefits => benefits.tier === next);
  const wouldHavePaid = Math.round(purchaseAmount * nextRate) / 100;

  // Nothing to sell when the next tier would not have paid more — a cardholder
  // on a custom rate, say, or a purchase too small to show a difference.
  if (earned.rate !== undefined && nextRate <= earned.rate) return undefined;
  if (wouldHavePaid < 0.01 || wouldHavePaid <= earned.value + 0.004) return undefined;

  const nextSubscriptionRate = tierPresentationContent(next, live).subscriptionRate;

  return {
    kind: 'upsell',
    segments: [
      { text: `${TIER_LABELS[next]} would have paid you ` },
      { text: formatAmount(wouldHavePaid, earned.currency), highlight: true },
      {
        text: nextSubscriptionRate
          ? ` on this purchase, plus ${nextSubscriptionRate} on subscriptions. `
          : ' on this purchase. ',
      },
    ],
    linkLabel: 'Compare tiers',
  };
};

/**
 * "Prime also pays 10% on Streaming and Music, and 8% on Rides."
 *
 * Built from the categories the API still reports, so a category an admin has
 * switched off is not advertised on a receipt the day after it stopped paying.
 */
const resolveCategories = (
  tier: RewardsTier,
  subscriptionRate: number,
  excludeCategory: string | undefined,
  categoryRates: RewardsUserData['subscriptionCategoryRates'],
): CashbackFooter | undefined => {
  const { categories } = categoryCashbackPresentation(tier, subscriptionRate, categoryRates);
  const groups: { rate: number; labels: string[] }[] = [];

  // The API's list, labels and order — so a category added in the admin portal
  // is named here too, and one that was paused is not.
  for (const category of categories) {
    if (category.key === excludeCategory) continue;
    if (!category.rate) continue;
    const last = groups[groups.length - 1];
    if (last && last.rate === category.rate) last.labels.push(category.label);
    else groups.push({ rate: category.rate, labels: [category.label] });
  }

  if (!groups.length) return undefined;

  const segments: CashbackFooterSegment[] = [{ text: `${TIER_LABELS[tier]} also pays ` }];
  groups.forEach((group, index) => {
    if (index > 0) segments.push({ text: index === groups.length - 1 ? ', and ' : ', ' });
    segments.push({ text: formatCashbackRate(group.rate), highlight: true });
    segments.push({ text: ` on ${joinLabels(group.labels)}` });
  });
  segments.push({ text: '. ' });

  return { kind: 'categories', segments, linkLabel: 'See categories' };
};

/**
 * What the cashback card on a card transaction says (Figma 27704:3788 /
 * 27704:3904): the figure, which programme paid it and at what rate, the tier
 * behind it, when it pays, and one line on what more the user could earn.
 */
export const buildCashbackBreakdown = ({
  info,
  cashback,
  purchaseUsd,
  rewardsData,
  tierBenefits,
  now = new Date(),
}: CashbackBreakdownInput): CashbackBreakdown => {
  const isSubscription = !!info.isSubscriptionDiscount;
  const amountLabel = info.isIneligible
    ? 'Ineligible'
    : (info.amount ?? (info.isEscrowed ? 'Escrowed' : 'Pending'));

  const currentTier = rewardsData?.currentTier;
  const subscriptionRate = isUsableNumber(rewardsData?.subscriptionDiscountRate)
    ? rewardsData.subscriptionDiscountRate
    : 0;

  let typeLabel: string;
  let rate: number | undefined;
  let rateLabel: string | undefined;
  let tierLabel: string | undefined;
  let band: CashbackBreakdown['band'];

  // A purchase a per-purchase limit cut stores its rate scaled to the whole
  // purchase (3% on the first $500 of $2,000 is stored as 0.75%), so the rate
  // quoted, the tier matched and the upsell are all read off the earning part.
  const limited = info.isIneligible ? null : limitedPurchaseOf(cashback);
  const limitCurrency: CashbackCurrency = cashback?.currency ?? 'USD';
  const purchaseLimit: CashbackBreakdown['purchaseLimit'] = limited
    ? {
        valueLabel: `${formatAmount(limited.eligible, limitCurrency)} of ${formatAmount(
          limited.purchase,
          limitCurrency,
        )}`,
        note: `Cashback is earned on the first part of each purchase. Only the first ${formatAmount(
          limited.eligible,
          limitCurrency,
        )} of this one earned it.`,
      }
    : undefined;

  if (isSubscription) {
    const categoryKey = info.subscriptionCategory;
    const category = subscriptionCategoryLabel(categoryKey);
    typeLabel = !category
      ? 'Subscription'
      : categoryKey && NON_SUBSCRIPTION_CATEGORIES.has(categoryKey)
        ? category
        : `${category} subscription`;
    // Category rows carry no rate of their own. What the user's tier pays on
    // THIS category is the one that paid — Ultra's 10% on Rides, not the 20%
    // it pays on subscriptions — as long as they still hold a tier with the
    // perk; a downgraded user's tier today says nothing about this charge.
    // A row from before categories were recorded falls back to the flat rate.
    const perkRate =
      currentTier && categoryKey
        ? categoryCashbackPresentation(
            currentTier,
            subscriptionRate,
            rewardsData?.subscriptionCategoryRates,
          ).rateFor(categoryKey)
        : subscriptionRate;
    if (currentTier && perkRate > 0) {
      rateLabel = formatCashbackRate(perkRate);
      tierLabel = `${TIER_LABELS[currentTier]} perk`;
    }
  } else {
    typeLabel = 'Standard';
    const storedRate = isUsableNumber(cashback?.cashbackPercentage)
      ? earningRateOf(cashback.cashbackPercentage * 100, limited)
      : undefined;
    rate = storedRate ?? (rewardsData ? resolveUserCashbackRate(rewardsData) : undefined);
    if (rate !== undefined && rate > 0) rateLabel = formatCashbackRate(rate);
    // A banded purchase's stored rate is the blend of its parts: the band says
    // which rate each part earned — "3%", "1%" or "3% + 1%" — and why. "This
    // month" is the actual UTC month now, not the month of a rewards response
    // that may have been cached before the month turned over.
    const rowBand = describeCashbackRowBand(cashback?.cashbackBand, utcBandMonth(now));
    if (rowBand) {
      rateLabel = rowBand.rateLabel;
      band = {
        spentRowLabel: rowBand.spentRowLabel,
        spentLabel: rowBand.spentLabel,
        note: rowBand.note,
      };
    }
    const tier = tierForStoredRate(cashback, storedRate) ?? currentTier;
    if (tier) tierLabel = TIER_LABELS[tier];
  }

  let footer: CashbackFooter | undefined;
  if (currentTier && !info.isIneligible) {
    const earned = {
      ...(cashback
        ? getEarnedCashbackValue(cashback)
        : { value: 0, currency: 'USD' as CashbackCurrency }),
      rate,
    };
    const purchaseAmount = resolvePurchaseAmount(cashback, earned.currency, purchaseUsd, limited);
    footer =
      (!isSubscription
        ? resolveUpsell(currentTier, earned, purchaseAmount, cashback, rewardsData, tierBenefits)
        : undefined) ??
      resolveCategories(
        currentTier,
        subscriptionRate,
        isSubscription ? info.subscriptionCategory : undefined,
        rewardsData?.subscriptionCategoryRates,
      );
  }

  return {
    amountLabel,
    isIneligible: info.isIneligible,
    isSubscription,
    typeLabel,
    rateLabel,
    tierLabel,
    band,
    purchaseLimit,
    timing: resolveTiming(info, cashback),
    footer,
  };
};
