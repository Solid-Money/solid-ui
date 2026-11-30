import { blackFridayOffer, withoutCashbackCap } from '@/lib/blackFriday';
import { RewardsTier } from '@/lib/types';

import type { TierOffer } from '@/lib/types';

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

describe('withoutCashbackCap', () => {
  const preview = { enabled: true, preview: true };
  const ultra = () => blackFridayOffer(RewardsTier.ULTRA, undefined, undefined, preview, now);

  it('drops the monthly cap for a cardholder on cashback bands', () => {
    expect(ultra()).toMatchObject({ cashback: 10, cashbackCap: '$200' });
    const banded = withoutCashbackCap(ultra(), true);
    expect(banded).toMatchObject({ cashback: 10 });
    expect(banded?.cashbackCap).toBeUndefined();
  });

  it('leaves the offer exactly as it was for everyone else', () => {
    const offer = ultra();
    expect(withoutCashbackCap(offer, false)).toBe(offer);
    expect(withoutCashbackCap(undefined, true)).toBeUndefined();
  });
});
