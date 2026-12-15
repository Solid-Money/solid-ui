import {
  TIER_PRESENTATION,
  tierOfferRows,
  tierOfferSubtitle,
  tierPresentationContent,
  tierPresentationFees,
} from '@/components/Rewards/NewRewards/tierBenefitsPresentation';
import {
  RewardsTier,
  type TierBalanceTrackDto,
  type TierBenefits,
  type TierFees,
  type TierOffer,
} from '@/lib/types';

const { CORE, PRIME, ULTRA } = RewardsTier;
const benefits = (tier: RewardsTier, overrides: Partial<TierBenefits> = {}) =>
  ({ tier, ...overrides }) as TierBenefits;
const offer = (overrides: Partial<TierOffer> = {}): TierOffer => ({
  tier: PRIME,
  annualFeeUsd: 149.5,
  cashAvailable: true,
  lockFuse: 37_500,
  lockAvailable: true,
  held: false,
  ...overrides,
});

describe('tierPresentationContent', () => {
  it('quotes actual subscription and yield benefits consistently across stats and perks', () => {
    const content = tierPresentationContent(
      PRIME,
      benefits(PRIME, {
        subscriptionDiscountRate: 25,
        yieldBoostPercentage: 2.5,
        yieldBoostBalanceCap: 12_500,
      }),
    );
    expect(content.subscriptionRate).toBe('25%');
    expect(content.stats).toContainEqual({ value: '25%', label: 'Subscriptions' });
    expect(content.stats).toContainEqual({ value: '+2.5%', label: 'Yield boost' });
    expect(content.perks[0].description).toBe('+2.5% APY on up to $12,500 in savings');
    expect(content.perks[1].description).toBe('25% on subscriptions, 8% on rides');
  });

  it('preserves meaningful zeros instead of promising fallback rewards', () => {
    const content = tierPresentationContent(
      ULTRA,
      benefits(ULTRA, {
        subscriptionDiscountRate: 0,
        yieldBoostPercentage: 0,
        yieldBoostBalanceCap: 0,
      }),
    );
    expect(content.subscriptionRate).toBe('0%');
    expect(content.stats).toContainEqual({ value: '0%', label: 'Subscriptions' });
    expect(content.stats).toContainEqual({ value: '0%', label: 'Yield boost' });
    expect(content.perks[0].description).toBe('0% APY on up to $0 in savings');
    expect(content.perks[1].description).toBe('0% on subscriptions, 10% on rides');
  });

  // Deep equality on the design fields only: the content also carries the
  // resolved category list, which is derived from the API rather than designed
  // and is asserted on its own below.
  it.each([CORE, PRIME, ULTRA])('keeps the design when %s numerical fields are absent', tier => {
    for (const content of [
      tierPresentationContent(tier),
      tierPresentationContent(tier, benefits(tier)),
    ]) {
      expect(content).toMatchObject(TIER_PRESENTATION[tier]);
      expect(Object.keys(content).sort()).toEqual(
        [...Object.keys(TIER_PRESENTATION[tier]), 'subscriptionCategories'].sort(),
      );
    }
  });

  // The comparison page used to read its ride and airline rates straight off
  // the design table, so an admin could re-price or pause a category and that
  // page would go on advertising the old one.
  describe('per-category rates', () => {
    const rates = (entries: Record<string, number>) =>
      Object.entries(entries).map(([key, rate]) => ({ key, label: key, rate }));

    it('quotes the rates the API reports, not the design', () => {
      const content = tierPresentationContent(
        ULTRA,
        benefits(ULTRA, {
          subscriptionDiscountRate: 20,
          subscriptionCategoryRates: rates({
            ai: 20,
            streaming: 20,
            music: 20,
            rides: 12,
            airlines: 15,
          }),
        }),
      );

      expect(content.rideRate).toBe('12%');
      expect(content.airlineRate).toBe('15%');
      expect(content.subscriptionCategories.find(category => category.key === 'rides')?.rate).toBe(
        12,
      );
      expect(content.perks[1].description).toBe('20% on subscriptions, 12% on rides');
      expect(content.perks[2].description).toBe('15% back on 12 global airlines');
    });

    it('drops a paused category from the rows it draws', () => {
      const content = tierPresentationContent(
        ULTRA,
        benefits(ULTRA, {
          subscriptionDiscountRate: 20,
          subscriptionCategoryRates: rates({ ai: 20, streaming: 20, music: 20 }),
        }),
      );

      expect(content.subscriptionCategories.map(category => category.key)).toEqual([
        'ai',
        'streaming',
        'music',
      ]);
      expect(content.rideRate).toBeNull();
      expect(content.airlineRate).toBeNull();
    });

    it('stops the perk copy selling rides once they are paused', () => {
      const content = tierPresentationContent(
        PRIME,
        benefits(PRIME, {
          subscriptionDiscountRate: 10,
          subscriptionCategoryRates: rates({ ai: 10, streaming: 10, music: 10 }),
        }),
      );

      expect(content.perks[1].title).toBe('Subscription rewards');
      expect(content.perks[1].description).toBe('10% on subscriptions');
    });

    // Dropping the perk rather than printing "0%" is only safe because each
    // perk names its own icon; taking the glyph from the row would slide the
    // cashback-cap icon onto whatever followed.
    it('drops the airline perk entirely when airlines pay nothing', () => {
      const content = tierPresentationContent(
        ULTRA,
        benefits(ULTRA, {
          subscriptionDiscountRate: 20,
          subscriptionCategoryRates: rates({ ai: 20, rides: 10, airlines: 0 }),
        }),
      );

      expect(content.perks.map(perk => perk.icon)).toEqual(['yield', 'subscription']);
    });

    // A rate of 0 the API did send is the locked state that sells the upgrade,
    // so the row stays — unlike a paused category, which is simply absent.
    it('keeps a locked category as a row at 0', () => {
      const content = tierPresentationContent(
        PRIME,
        benefits(PRIME, {
          subscriptionDiscountRate: 10,
          subscriptionCategoryRates: rates({ ai: 10, rides: 8, airlines: 0 }),
        }),
      );

      expect(content.subscriptionCategories.map(category => category.key)).toContain('airlines');
      expect(
        content.subscriptionCategories.find(category => category.key === 'airlines')?.rate,
      ).toBe(0);
      expect(content.airlineRate).toBeNull();
    });
  });

  it('uses a partial live response without replacing other design fallback values', () => {
    const content = tierPresentationContent(
      ULTRA,
      benefits(ULTRA, { subscriptionDiscountRate: 50 }),
    );
    expect(content.subscriptionRate).toBe('50%');
    expect(content.stats).toContainEqual({ value: '+3%', label: 'Yield boost' });
    expect(content.perks[0].description).toBe('+3% APY on up to $25K in savings');
    expect(content.airlineRate).toBe('10%');
    expect(TIER_PRESENTATION[ULTRA].subscriptionRate).toBe('20%');
  });

  describe('on cashback bands', () => {
    // Not the launch figures, so nothing here can pass on hardcoded copy.
    const band = { tier: PRIME, fullRate: 4.5, limitUsd: 2500 };

    it('quotes the band’s rate as the cashback stat', () => {
      expect(tierPresentationContent(PRIME, undefined, band).stats).toContainEqual({
        value: '4.5%',
        label: 'Cashback',
      });
    });

    it('turns Prime’s cap perk into its band (Figma 31651:18274)', () => {
      const perk = tierPresentationContent(PRIME, undefined, band).perks.find(
        entry => entry.icon === 'cap',
      );
      expect(perk).toEqual({
        icon: 'cap',
        title: '4.5% cashback on more spend',
        description: 'Full rate on your first $2,500 a month',
      });
    });

    it('keeps today’s cap copy and launch stat without a band', () => {
      const content = tierPresentationContent(PRIME);
      expect(content.stats).toContainEqual({ value: '4%', label: 'Cashback' });
      expect(content.perks.find(entry => entry.icon === 'cap')).toMatchObject({
        title: 'Higher cashback caps',
        description: 'Up to $100 cashback a month',
      });
    });
  });
});

describe('tierPresentationFees', () => {
  it('preserves every authoritative fee row, including stocks, and actual cashback caps', () => {
    const live = {
      lines: [
        { key: 'fx', label: 'FX conversion', rate: 0.0015, value: '0.15%' },
        { key: 'stocks', label: 'Stocks', rate: 0.002, value: '0.2%' },
      ],
      cashbackCap: 'Up to $175 monthly',
    } as TierFees;
    expect(tierPresentationFees(PRIME, live)).toEqual({
      lines: live.lines,
      cashbackCap: 'Up to $175 monthly',
    });
  });

  it('uses the design fallback only when the actual fee table is absent or empty', () => {
    const fallback = tierPresentationFees(PRIME);
    expect(tierPresentationFees(PRIME, { lines: [] } as unknown as TierFees)).toEqual(fallback);
    expect(fallback.lines.find(line => line.key === 'bank_deposit')?.value).toBe('0.25%');
    expect(fallback.lines.find(line => line.key === 'fx')?.value).toBe('Free');
  });
});

describe('membership offer presentation', () => {
  it('quotes actual endpoint prices and lock amounts instead of invented defaults', () => {
    expect(tierOfferRows(offer())).toEqual([
      { label: 'Annual membership', value: '$149.5/year' },
      { label: 'Or lock FUSE', value: '37.5K FUSE' },
    ]);
    expect(tierOfferSubtitle(offer())).toBe('$149.5/year or 37.5K FUSE locked');
  });

  it('strikes the full lock through when an invite discount shrinks it', () => {
    const discounted = offer({
      lockFuse: 24_500,
      lockInviteDiscount: { pct: 50, inviterUsername: 'artem.betev', fullLockFuse: 49_000 },
    });
    expect(tierOfferRows(discounted)).toContainEqual({
      label: 'Or lock FUSE',
      value: '24.5K FUSE',
      listValue: '49K FUSE',
      note: "50% off with artem.betev's invite",
    });
  });

  it('says why the first year is cheaper when an invite discount prices it', () => {
    const discounted = offer({
      annualFeeUsd: 199,
      firstYearFeeUsd: 99.5,
      inviteDiscount: { pct: 50, inviterUsername: 'artem.betev' },
    });
    expect(tierOfferRows(discounted)[0]).toMatchObject({
      label: 'Annual membership',
      listValue: '$199',
      note: "50% off your first year with artem.betev's invite",
    });
  });

  it('does not invent an offer when membership data or available routes are missing', () => {
    expect(tierOfferRows(undefined)).toEqual([]);
    expect(tierOfferSubtitle(undefined)).toBeNull();
    const unavailable = offer({ cashAvailable: false, lockAvailable: false });
    expect(tierOfferRows(unavailable)).toEqual([]);
    expect(tierOfferSubtitle(unavailable)).toBeNull();
    expect(tierOfferRows(offer({ annualFeeUsd: null, lockFuse: 0 }))).toEqual([]);
  });

  it('shows only the route actually on sale', () => {
    expect(tierOfferSubtitle(offer({ cashAvailable: false }))).toBe('Requires 37.5K FUSE locked');
    expect(tierOfferSubtitle(offer({ lockAvailable: false }))).toBe('$149.5/year');
  });

  /**
   * The first year is on sale and the renewals are not, so the panel strikes
   * the annual fee through beside the sale price, and the plain-text subtitle
   * says what it was.
   */
  it('prices a sale at the first year, against the annual fee', () => {
    const sale = offer({
      tier: ULTRA,
      annualFeeUsd: 999,
      firstYearFeeUsd: 799,
      lockFuse: 600_000,
    });

    expect(tierOfferRows(sale)).toEqual([
      { label: 'Annual membership', value: '$799/year', listValue: '$999' },
      { label: 'Or lock FUSE', value: '600K FUSE' },
    ]);
    expect(tierOfferSubtitle(sale)).toBe('$799/year (was $999) or 600K FUSE locked');
    expect(tierOfferSubtitle({ ...sale, lockAvailable: false })).toBe('$799/year (was $999)');
  });

  it('strikes nothing through outside a sale', () => {
    const [cash] = tierOfferRows(offer({ annualFeeUsd: 199, firstYearFeeUsd: 199 }));

    expect(cash).toEqual({ label: 'Annual membership', value: '$199/year' });
  });

  /**
   * An upgrade paid by transfer needs the treasury to pay. Without it the
   * routes offer the lock alone, so the price must not be advertised beside a
   * button that cannot take it — the same test `availableRoutes` sells by.
   */
  describe('an upgrade paid by transfer', () => {
    const upgrade = offer({
      tier: ULTRA,
      annualFeeUsd: 999,
      firstYearFeeUsd: 799,
      lockFuse: 600_000,
      paymentMode: 'transfer',
    });
    const contracts = {
      billingTokenAddress: '0x3333333333333333333333333333333333333333',
      revenueTreasuryAddress: '0x4444444444444444444444444444444444444444',
    };

    it('is priced in cash when the treasury is known', () => {
      expect(tierOfferSubtitle(upgrade, contracts)).toBe(
        '$799/year (was $999) or 600K FUSE locked',
      );
    });

    it('is offered by its lock alone without the treasury', () => {
      const noTreasury = { ...contracts, revenueTreasuryAddress: null };

      expect(tierOfferRows(upgrade, noTreasury)).toEqual([
        { label: 'Lock FUSE', value: '600K FUSE' },
      ]);
      expect(tierOfferSubtitle(upgrade, noTreasury)).toBe('Requires 600K FUSE locked');
      // No contracts at all is the same answer, never a price.
      expect(tierOfferSubtitle(upgrade)).toBe('Requires 600K FUSE locked');
      expect(tierOfferSubtitle({ ...upgrade, lockAvailable: false }, noTreasury)).toBeNull();
    });
  });

  describe('the Hold in Earn route', () => {
    const track: TierBalanceTrackDto = {
      tier: PRIME,
      status: 'none',
      thresholdUsd: 7_300,
      shortfallUsd: 2_000,
      progressPct: 70,
      daysHeld: 0,
      qualifiesOn: null,
      unlockedAt: null,
      graceEndsAt: null,
      reentryAt: null,
    };

    it('is the last way to get the tier, at the threshold the backend sends', () => {
      expect(tierOfferRows(offer(), undefined, track)).toEqual([
        { label: 'Annual membership', value: '$149.5/year' },
        { label: 'Or lock FUSE', value: '37.5K FUSE' },
        { label: 'Or hold in Earn', value: '$7.3K', balanceTrack: track },
      ]);
      expect(tierOfferSubtitle(offer(), undefined, track)).toBe(
        '$149.5/year, 37.5K FUSE locked or $7.3K in Earn',
      );
    });

    it('reads with one purchase route, or none', () => {
      expect(tierOfferSubtitle(offer({ cashAvailable: false }), undefined, track)).toBe(
        '37.5K FUSE locked or $7.3K in Earn',
      );
      expect(tierOfferSubtitle(offer({ lockAvailable: false }), undefined, track)).toBe(
        '$149.5/year or $7.3K in Earn',
      );
      // Neither purchase route on, or no membership offer at all.
      expect(tierOfferRows(undefined, undefined, track)).toEqual([
        { label: 'Hold in Earn', value: '$7.3K', balanceTrack: track },
      ]);
      expect(tierOfferSubtitle(undefined, undefined, track)).toBe('Hold $7.3K in Earn');
    });

    it('keeps the two-route copy when the route is not offered', () => {
      expect(tierOfferSubtitle(offer(), undefined, undefined)).toBe(
        '$149.5/year or 37.5K FUSE locked',
      );
    });
  });
});
