import { cashbackBandForTier, resolveCashbackBands } from '@/lib/cashbackBands';
import { offerFirstYearFeeUsd } from '@/lib/tierUpgrade';
import { RewardsTier } from '@/lib/types';

import type { RewardsCashbackBands, RewardsUserData, TierBenefits, TierOffer } from '@/lib/types';

export const BLACK_FRIDAY_PREVIEW_END = '2026-12-04T00:00:00Z';

const DESIGN_OFFERS = {
  [RewardsTier.PRIME]: {
    beforeUsd: 199,
    saleUsd: 139,
    beforeFuse: 70_000,
    saleFuse: 49_000,
    earnHoldUsd: 7_500,
  },
  [RewardsTier.ULTRA]: {
    beforeUsd: 999,
    saleUsd: 699,
    beforeFuse: 600_000,
    saleFuse: 420_000,
    earnHoldUsd: 35_000,
  },
};

export interface BlackFridayOffer {
  beforeUsd: number;
  saleUsd: number;
  beforeFuse?: number;
  lockFuse?: number;
  /** QA design value until the membership API quotes an Earn qualification. */
  earnHoldUsd?: number;
  /**
   * The purchase rate during the campaign, in percentage points. On the capped
   * program it is set only when the tier benefits endpoint is quoting the
   * promotional rate. For a cardholder on cashback bands it is their tier's own
   * band rate, which the campaign does not change — see `cashbackOnBands`.
   */
  cashback?: number;
  cashbackCap?: string;
  /**
   * `cashback` is the tier's cashback band rate, not a promotion: bands carry
   * their own rates, and the capped program's campaign rate does not apply to
   * them. Nothing about it is drawn as part of the sale.
   */
  cashbackOnBands?: boolean;
  endsAt: string;
  preview: boolean;
}

export function blackFridayOffer(
  tier: RewardsTier,
  offer: TierOffer | undefined,
  benefits: Pick<TierBenefits, 'cardCashback' | 'cardCashbackCap'> | undefined,
  campaign: { enabled: boolean; preview: boolean },
  now = Date.now(),
): BlackFridayOffer | undefined {
  if (!campaign.enabled || tier === RewardsTier.CORE) return undefined;

  const design = DESIGN_OFFERS[tier];
  if (campaign.preview) {
    return {
      beforeUsd: design.beforeUsd,
      saleUsd: design.saleUsd,
      beforeFuse: design.beforeFuse,
      lockFuse: design.saleFuse,
      earnHoldUsd: design.earnHoldUsd,
      ...(tier === RewardsTier.ULTRA ? { cashback: 10, cashbackCap: '$200' } : {}),
      endsAt: BLACK_FRIDAY_PREVIEW_END,
      preview: true,
    };
  }

  if (!offer?.cashAvailable) return undefined;

  const firstYear = offerFirstYearFeeUsd(offer);
  const annual = offer.annualFeeUsd;
  const endsAt = offer.saleEndsAt;
  if (
    !endsAt ||
    !(Date.parse(endsAt) > now) ||
    firstYear == null ||
    annual == null ||
    firstYear >= annual
  ) {
    return undefined;
  }

  // Only a lock the sale actually lowers is shown as part of it. One quoted at
  // the pre-sale amount or more read as the discounted price under "30% OFF"
  // (a lock pinned before the sale, quoted by a backend that never re-priced
  // it). And a tier the user already holds has nothing left to lock for.
  const lockFuse =
    offer.lockAvailable && offer.lockFuse > 0 && !offer.held && offer.lockFuse < design.beforeFuse
      ? offer.lockFuse
      : undefined;
  const cashbackTitle = benefits?.cardCashback.title;
  const rate = Number(cashbackTitle?.match(/^([0-9.]+)%$/)?.[1]);
  const cashbackCap = benefits?.cardCashbackCap.title.match(/[$€][\d,.]+/)?.[0];

  return {
    beforeUsd: annual,
    saleUsd: firstYear,
    lockFuse,
    beforeFuse: lockFuse === design.saleFuse ? design.beforeFuse : undefined,
    ...(tier === RewardsTier.ULTRA && rate === 10 ? { cashback: rate, cashbackCap } : {}),
    endsAt,
    preview: false,
  };
}

/**
 * The campaign's promotional cashback rate, when there is one to draw in the
 * sale's gold — with "instead of" the usual rate struck beside it. Never for a
 * cardholder on cashback bands, whose rate the campaign does not change.
 */
export const promotionalCashback = (offer: BlackFridayOffer | undefined): number | undefined =>
  offer?.cashback && !offer.cashbackOnBands ? offer.cashback : undefined;

/**
 * The offer as a cardholder on cashback bands is shown it.
 *
 * Bands have their own rates (`cashbackBands.tiers`), independent of the
 * capped program's promotional ones, so the campaign's cashback rate — Ultra's
 * 10% for the week — does not apply: `cashback` becomes the tier's band rate,
 * marked as such so no promotion is drawn for it. The monthly cap goes too;
 * bands have none. Without bands the offer comes back untouched.
 */
export const blackFridayOfferForBands = (
  offer: BlackFridayOffer | undefined,
  tier: RewardsTier,
  bands: RewardsCashbackBands | undefined,
): BlackFridayOffer | undefined =>
  offer && bands
    ? {
        ...offer,
        cashback: cashbackBandForTier(bands, tier)?.fullRate,
        cashbackCap: undefined,
        cashbackOnBands: true,
      }
    : offer;

/**
 * The offer as this cardholder is shown it, from their rewards data.
 *
 * - On cashback bands: {@link blackFridayOfferForBands}, with the tier's band rate.
 * - Known to be on the capped program: the offer untouched.
 * - Not known yet — the rewards data still loading, or failed with nothing
 *   cached — or on bands whose band could not be read: the campaign's
 *   promotional cashback is held back. The 10% must not be shown to someone it
 *   may not apply to; the sale itself still stands.
 */
export const blackFridayOfferForCardholder = (
  offer: BlackFridayOffer | undefined,
  tier: RewardsTier,
  rewards: Pick<RewardsUserData, 'cashbackBands' | 'onCashbackBands'> | undefined,
): BlackFridayOffer | undefined => {
  if (!offer) return offer;
  const bands = rewards ? resolveCashbackBands(rewards) : undefined;
  if (bands) return blackFridayOfferForBands(offer, tier, bands);
  if (!rewards || rewards.onCashbackBands) {
    return { ...offer, cashback: undefined, cashbackCap: undefined };
  }
  return offer;
};

export const formatBlackFridayFuse = (amount: number) =>
  `${(amount / 1000).toLocaleString('en-US', { maximumFractionDigits: 2 })}K`;
