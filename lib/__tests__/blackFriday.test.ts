import {
  blackFridayOffer,
  blackFridayOfferForBands,
  blackFridayOfferForCardholder,
  promotionalCashback,
} from '@/lib/blackFriday';
import { RewardsTier } from '@/lib/types';

import type { RewardsCashbackBands, TierOffer } from '@/lib/types';

const endsAt = '2026-12-04T00:00:00Z';
const now = Date.parse('2026-11-28T00:00:00Z');
const prime: TierOffer = {
  tier: RewardsTier.PRIME,
  annualFeeUsd: 199,
  firstYearFeeUsd: 139,
  saleEndsAt: endsAt,
  cashAvailable: true,
  lockAvailable: true,
  lockFuse: 49_000,
  held: false,
};
const live = { enabled: true, preview: false };

describe('Black Friday tier presentation', () => {
  it('uses the quoted introductory price, renewal, lock and expiry', () => {
    expect(blackFridayOffer(RewardsTier.PRIME, prime, undefined, live, now)).toEqual({
      beforeUsd: 199,
      saleUsd: 139,
      beforeFuse: 70_000,
      lockFuse: 49_000,
      endsAt,
      preview: false,
    });
  });

  /** An early Prime locker, before the backend re-priced pinned locks. */
  it('never shows a lock at the pre-sale price as the sale price', () => {
    const ultra: TierOffer = {
      ...prime,
      tier: RewardsTier.ULTRA,
      annualFeeUsd: 999,
      firstYearFeeUsd: 699,
      lockFuse: 600_000,
    };

    const offer = blackFridayOffer(RewardsTier.ULTRA, ultra, undefined, live, now);

    expect(offer).toMatchObject({ beforeUsd: 999, saleUsd: 699 });
    expect(offer?.lockFuse).toBeUndefined();
    expect(offer?.beforeFuse).toBeUndefined();
  });

  it('strikes the pre-sale amount through once the lock is quoted at the sale price', () => {
    const ultra: TierOffer = {
      ...prime,
      tier: RewardsTier.ULTRA,
      annualFeeUsd: 999,
      firstYearFeeUsd: 699,
      lockFuse: 420_000,
    };

    expect(blackFridayOffer(RewardsTier.ULTRA, ultra, undefined, live, now)).toMatchObject({
      beforeFuse: 600_000,
      lockFuse: 420_000,
    });
  });

  /** A lock pinned before an earlier price rise is cheaper still, and theirs. */
  it('shows a lock below the sale price without a pre-sale amount', () => {
    const offer = blackFridayOffer(
      RewardsTier.ULTRA,
      {
        ...prime,
        tier: RewardsTier.ULTRA,
        annualFeeUsd: 999,
        firstYearFeeUsd: 699,
        lockFuse: 400_000,
      },
      undefined,
      live,
      now,
    );

    expect(offer?.lockFuse).toBe(400_000);
    expect(offer?.beforeFuse).toBeUndefined();
  });

  it('offers no lock for a tier the user already holds', () => {
    const offer = blackFridayOffer(
      RewardsTier.PRIME,
      { ...prime, held: true },
      undefined,
      live,
      now,
    );

    expect(offer).toMatchObject({ beforeUsd: 199, saleUsd: 139 });
    expect(offer?.lockFuse).toBeUndefined();
  });

  it('hides sale presentation when Promotions is switched off, even with a cached quote', () => {
    expect(
      blackFridayOffer(RewardsTier.PRIME, prime, undefined, { ...live, enabled: false }, now),
    ).toBeUndefined();
  });

  it('requires an active sale quote in release builds', () => {
    expect(blackFridayOffer(RewardsTier.PRIME, undefined, undefined, live, now)).toBeUndefined();
    expect(
      blackFridayOffer(RewardsTier.PRIME, prime, undefined, live, Date.parse(endsAt)),
    ).toBeUndefined();
    expect(
      blackFridayOffer(RewardsTier.PRIME, { ...prime, firstYearFeeUsd: 199 }, undefined, live, now),
    ).toBeUndefined();
  });

  it('hides a sale if cash checkout is unavailable', () => {
    expect(
      blackFridayOffer(RewardsTier.PRIME, { ...prime, cashAvailable: false }, undefined, live, now),
    ).toBeUndefined();
  });

  it('shows the cashback cap in the currency quoted by benefits', () => {
    expect(
      blackFridayOffer(
        RewardsTier.ULTRA,
        { ...prime, tier: RewardsTier.ULTRA, annualFeeUsd: 999, firstYearFeeUsd: 699 },
        { cardCashback: { title: '10%' }, cardCashbackCap: { title: 'Up to €200\nmonthly' } },
        live,
        now,
      ),
    ).toMatchObject({ cashback: 10, cashbackCap: '€200' });
  });

  it('lets development preview the design with no billable quote', () => {
    expect(
      blackFridayOffer(
        RewardsTier.ULTRA,
        undefined,
        undefined,
        { enabled: true, preview: true },
        now,
      ),
    ).toMatchObject({
      beforeUsd: 999,
      saleUsd: 699,
      lockFuse: 420_000,
      earnHoldUsd: 35_000,
      cashback: 10,
      preview: true,
    });
    expect(
      blackFridayOffer(
        RewardsTier.PRIME,
        undefined,
        undefined,
        { enabled: true, preview: true },
        now,
      ),
    ).toMatchObject({ earnHoldUsd: 7_500 });
  });
});

describe('Black Friday cashback on cashback bands', () => {
  const preview = { enabled: true, preview: true };
  const ultra = () => blackFridayOffer(RewardsTier.ULTRA, undefined, undefined, preview, now);
  const primeSale = () => blackFridayOffer(RewardsTier.PRIME, undefined, undefined, preview, now);
  // Band rates are their own, and deliberately not the launch 3/4/5 here.
  const bands = {
    tier: RewardsTier.PRIME,
    fullRate: 4.5,
    baseRate: 1,
    limitUsd: 2500,
    tiers: [
      { tier: RewardsTier.CORE, fullRate: 3.5, limitUsd: 1200 },
      { tier: RewardsTier.PRIME, fullRate: 4.5, limitUsd: 2500 },
      { tier: RewardsTier.ULTRA, fullRate: 6, limitUsd: 5000 },
    ],
  } as RewardsCashbackBands;

  it('quotes the tier’s band rate instead of the campaign’s 10%, with no cap', () => {
    expect(ultra()).toMatchObject({ cashback: 10, cashbackCap: '$200' });
    const banded = blackFridayOfferForBands(ultra(), RewardsTier.ULTRA, bands);

    expect(banded).toMatchObject({ cashback: 6, cashbackOnBands: true, saleUsd: 699 });
    expect(banded?.cashbackCap).toBeUndefined();
  });

  it('holds the promotional rate back until the rewards data says which program applies', () => {
    // Still loading, or failed with nothing cached: no 10%, the sale stands.
    const unknown = blackFridayOfferForCardholder(ultra(), RewardsTier.ULTRA, undefined);
    expect(promotionalCashback(unknown)).toBeUndefined();
    expect(unknown).toMatchObject({ saleUsd: 699 });
    expect(unknown?.cashbackCap).toBeUndefined();

    // On bands whose band could not be read: held back too.
    expect(
      promotionalCashback(
        blackFridayOfferForCardholder(ultra(), RewardsTier.ULTRA, { onCashbackBands: true }),
      ),
    ).toBeUndefined();

    // On bands: the band rate, not a promotion.
    expect(
      blackFridayOfferForCardholder(ultra(), RewardsTier.ULTRA, { cashbackBands: bands }),
    ).toMatchObject({ cashback: 6, cashbackOnBands: true });

    // Known to be on the capped program: the campaign's 10%, as before.
    expect(promotionalCashback(blackFridayOfferForCardholder(ultra(), RewardsTier.ULTRA, {}))).toBe(
      10,
    );
  });

  it('draws no promotional rate — no 10%, no strike-through — for a banded cardholder', () => {
    expect(promotionalCashback(blackFridayOfferForBands(ultra(), RewardsTier.ULTRA, bands))).toBe(
      undefined,
    );
    expect(
      promotionalCashback(blackFridayOfferForBands(primeSale(), RewardsTier.PRIME, bands)),
    ).toBe(undefined);
  });

  it('falls back to the top-level band for the user’s own tier', () => {
    const ownTierOnly = { ...bands, tiers: [] } as RewardsCashbackBands;
    expect(blackFridayOfferForBands(primeSale(), RewardsTier.PRIME, ownTierOnly)?.cashback).toBe(
      4.5,
    );
    expect(
      blackFridayOfferForBands(ultra(), RewardsTier.ULTRA, ownTierOnly)?.cashback,
    ).toBeUndefined();
  });

  it('leaves the offer exactly as it was for a cardholder on caps', () => {
    const offer = ultra();
    expect(blackFridayOfferForBands(offer, RewardsTier.ULTRA, undefined)).toBe(offer);
    expect(promotionalCashback(offer)).toBe(10);
    expect(promotionalCashback(primeSale())).toBeUndefined();
    expect(blackFridayOfferForBands(undefined, RewardsTier.ULTRA, bands)).toBeUndefined();
  });
});
