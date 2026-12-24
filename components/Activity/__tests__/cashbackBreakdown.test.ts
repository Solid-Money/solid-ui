import { buildCashbackBreakdown } from '@/components/Activity/cashbackBreakdown';
import {
  type Cashback,
  type CashbackInfo,
  CashbackStatus,
  CashbackType,
  RewardsTier,
  type RewardsUserData,
} from '@/lib/types';

const rewards = (tier: RewardsTier, subscriptionDiscountRate = 0): RewardsUserData =>
  ({
    currentTier: tier,
    cashbackRate: { core: 3, prime: 4, ultra: 5 }[tier],
    subscriptionDiscountRate,
  }) as RewardsUserData;

const row = (overrides: Partial<Cashback> = {}): Cashback =>
  ({
    _id: 'cb',
    transactionId: 'tx',
    status: CashbackStatus.Escrowed,
    createdAt: '2026-09-28T10:00:00.000Z',
    payoutAt: '2026-10-12T10:00:00.000Z',
    ...overrides,
  }) as Cashback;

const info = (overrides: Partial<CashbackInfo> = {}): CashbackInfo => ({
  amount: '+$3.00',
  isPending: true,
  isEscrowed: true,
  isPaid: false,
  isIneligible: false,
  payoutAt: '2026-10-12T10:00:00.000Z',
  ...overrides,
});

const footerText = (breakdown: ReturnType<typeof buildCashbackBreakdown>) =>
  breakdown.footer?.segments.map(segment => segment.text).join('');

describe('buildCashbackBreakdown', () => {
  it('describes standard Core cashback in escrow, with the Prime upsell (Figma 27704:3540)', () => {
    const breakdown = buildCashbackBreakdown({
      info: info(),
      cashback: row({
        cashbackPercentage: 0.03,
        cashbackPercentageSource: 'Tier',
        projectedUsdValue: 3,
      }),
      purchaseUsd: 100,
      rewardsData: rewards(RewardsTier.CORE),
    });

    expect(breakdown).toMatchObject({
      amountLabel: '+$3.00',
      isSubscription: false,
      typeLabel: 'Standard',
      rateLabel: '3%',
      tierLabel: 'Core',
      timing: { kind: 'releasing', payoutAt: '2026-10-12T10:00:00.000Z', holdDays: 14 },
      footer: { kind: 'upsell', linkLabel: 'Compare tiers' },
    });
    expect(footerText(breakdown)).toBe(
      'Prime would have paid you $4.00 on this purchase, plus 10% on subscriptions. ',
    );
    expect(breakdown.footer?.segments.filter(segment => segment.highlight)).toEqual([
      { text: '$4.00', highlight: true },
    ]);
  });

  it('describes a paid Prime AI subscription perk, with the other categories (Figma 27704:3904)', () => {
    const breakdown = buildCashbackBreakdown({
      info: info({
        amount: '+$2.00',
        isPending: false,
        isEscrowed: false,
        isPaid: true,
        isSubscriptionDiscount: true,
        subscriptionCategory: 'ai',
        payoutAt: '2026-09-17T10:00:00.000Z',
      }),
      cashback: row({
        status: CashbackStatus.Paid,
        type: CashbackType.SubscriptionDiscount,
        subscriptionCategory: 'ai',
      }),
      purchaseUsd: 20,
      rewardsData: rewards(RewardsTier.PRIME, 10),
    });

    expect(breakdown).toMatchObject({
      amountLabel: '+$2.00',
      isSubscription: true,
      typeLabel: 'AI subscription',
      rateLabel: '10%',
      tierLabel: 'Prime perk',
      timing: { kind: 'paid', paidAt: '2026-09-17T10:00:00.000Z' },
      footer: { kind: 'categories', linkLabel: 'See categories' },
    });
    expect(footerText(breakdown)).toBe(
      'Prime also pays 10% on Streaming, Music and Gaming, and 8% on Rides. ',
    );
    expect(
      breakdown.footer?.segments.filter(segment => segment.highlight).map(s => s.text),
    ).toEqual(['10%', '8%']);
  });

  it('lists every Ultra category on a standard purchase, with no tier left to sell', () => {
    const breakdown = buildCashbackBreakdown({
      info: info({ amount: '+$5.00' }),
      cashback: row({ cashbackPercentage: 0.05, cashbackPercentageSource: 'Tier' }),
      purchaseUsd: 100,
      rewardsData: rewards(RewardsTier.ULTRA, 20),
    });

    expect(breakdown.tierLabel).toBe('Ultra');
    expect(footerText(breakdown)).toBe(
      'Ultra also pays 20% on AI, Streaming, Music and Gaming, and 10% on Rides and Airlines. ',
    );
  });

  it('names the tier the stored rate was paid at, not the tier the user holds today', () => {
    const breakdown = buildCashbackBreakdown({
      info: info(),
      cashback: row({
        cashbackPercentage: 0.03,
        cashbackPercentageSource: 'Tier',
        projectedUsdValue: 3,
      }),
      purchaseUsd: 100,
      rewardsData: rewards(RewardsTier.PRIME, 10),
    });

    expect(breakdown.rateLabel).toBe('3%');
    expect(breakdown.tierLabel).toBe('Core');
    expect(footerText(breakdown)).toBe(
      'Ultra would have paid you $5.00 on this purchase, plus 20% on subscriptions. ',
    );
  });

  it('quotes a custom rate as stored and falls back to the live rate on older rows', () => {
    const custom = buildCashbackBreakdown({
      info: info(),
      cashback: row({ cashbackPercentage: 0.075, cashbackPercentageSource: 'User' }),
      purchaseUsd: 100,
      rewardsData: rewards(RewardsTier.CORE),
    });
    expect(custom.rateLabel).toBe('7.5%');
    expect(custom.tierLabel).toBe('Core');
    // Prime's 4% would not have paid more than 7.5%, so there is nothing to sell.
    expect(custom.footer).toBeUndefined();

    const legacy = buildCashbackBreakdown({
      info: info(),
      cashback: row(),
      purchaseUsd: 100,
      rewardsData: rewards(RewardsTier.CORE),
    });
    expect(legacy.rateLabel).toBe('3%');
  });

  it('says nothing about rate, tier or upsell on an ineligible purchase', () => {
    const breakdown = buildCashbackBreakdown({
      info: info({ amount: null, isPending: false, isEscrowed: false, isIneligible: true }),
      cashback: row({ status: CashbackStatus.Ineligible }),
      purchaseUsd: 100,
      rewardsData: rewards(RewardsTier.CORE),
    });

    expect(breakdown.amountLabel).toBe('Ineligible');
    expect(breakdown.timing).toBeUndefined();
    expect(breakdown.footer).toBeUndefined();
  });

  it('leaves the perk rate and tier out once the user no longer holds a tier with the perk', () => {
    const breakdown = buildCashbackBreakdown({
      info: info({ isSubscriptionDiscount: true, subscriptionCategory: 'streaming' }),
      cashback: row({ type: CashbackType.SubscriptionDiscount }),
      purchaseUsd: 15,
      rewardsData: rewards(RewardsTier.CORE),
    });

    expect(breakdown.typeLabel).toBe('Streaming subscription');
    expect(breakdown.rateLabel).toBeUndefined();
    expect(breakdown.tierLabel).toBeUndefined();
    expect(breakdown.footer).toBeUndefined();
  });

  // A Grab ride billed under Rides used to read "Rides subscription · 20%" for
  // an Ultra member: the flat subscription rate, on a category that pays 10%.
  describe('a category charge', () => {
    const ULTRA_RATES = [
      { key: 'ai', label: 'AI', rate: 20 },
      { key: 'streaming', label: 'Streaming', rate: 20 },
      { key: 'rides', label: 'Rides', rate: 10 },
      { key: 'airlines', label: 'Airlines', rate: 10 },
    ];

    const ride = (rewardsData: RewardsUserData) =>
      buildCashbackBreakdown({
        info: info({
          amount: '+$1.05',
          isSubscriptionDiscount: true,
          subscriptionCategory: 'rides',
        }),
        cashback: row({
          type: CashbackType.SubscriptionDiscount,
          subscriptionCategory: 'rides',
        }),
        purchaseUsd: 10.52,
        rewardsData,
      });

    it("quotes the category's own rate, not the flat subscription rate", () => {
      const breakdown = ride({
        ...rewards(RewardsTier.ULTRA, 20),
        subscriptionCategoryRates: ULTRA_RATES,
      });

      expect(breakdown).toMatchObject({
        isSubscription: true,
        typeLabel: 'Rides',
        rateLabel: '10%',
        tierLabel: 'Ultra perk',
      });
    });

    it('falls back to the design rate on a backend that sends no category list', () => {
      expect(ride(rewards(RewardsTier.ULTRA, 20)).rateLabel).toBe('10%');
    });

    it('still calls a subscription a subscription', () => {
      const breakdown = buildCashbackBreakdown({
        info: info({ isSubscriptionDiscount: true, subscriptionCategory: 'ai' }),
        cashback: row({ type: CashbackType.SubscriptionDiscount }),
        purchaseUsd: 20,
        rewardsData: {
          ...rewards(RewardsTier.ULTRA, 20),
          subscriptionCategoryRates: ULTRA_RATES,
        },
      });

      expect(breakdown.typeLabel).toBe('AI subscription');
      expect(breakdown.rateLabel).toBe('20%');
    });

    it('names no rate for a category the tier no longer earns on', () => {
      const breakdown = ride({
        ...rewards(RewardsTier.PRIME, 10),
        subscriptionCategoryRates: [
          { key: 'ai', label: 'AI', rate: 10 },
          { key: 'rides', label: 'Rides', rate: 0 },
        ],
      });

      expect(breakdown.rateLabel).toBeUndefined();
      expect(breakdown.tierLabel).toBeUndefined();
    });
  });

  it('names the status when there is no figure yet, and skips the hold length without dates', () => {
    const breakdown = buildCashbackBreakdown({
      info: info({ amount: null }),
      cashback: row({ createdAt: undefined as unknown as string }),
      purchaseUsd: null,
    });

    expect(breakdown.amountLabel).toBe('Escrowed');
    expect(breakdown.rateLabel).toBeUndefined();
    expect(breakdown.tierLabel).toBeUndefined();
    expect(breakdown.timing).toEqual({
      kind: 'releasing',
      payoutAt: '2026-10-12T10:00:00.000Z',
      holdDays: undefined,
    });
    expect(breakdown.footer).toBeUndefined();
  });
});

describe('buildCashbackBreakdown on a euro purchase', () => {
  it("quotes the next tier's figure in euros, on the purchase's euro amount", () => {
    // A €100 purchase, earning 3% in euros. The dollar price of the purchase
    // (`purchaseUsd`) must not be what the upsell is worked out on.
    const breakdown = buildCashbackBreakdown({
      info: info({ amount: '+€3.00' }),
      cashback: row({
        currency: 'EUR',
        fiatAmount: '100.00',
        fiatCurrency: 'EUR',
        cashbackPercentage: 0.03,
        cashbackPercentageSource: 'Tier',
        projectedEurValue: 3,
      }),
      purchaseUsd: 117,
      rewardsData: rewards(RewardsTier.CORE),
    });

    expect(breakdown.amountLabel).toBe('+€3.00');
    expect(footerText(breakdown)).toBe(
      'Prime would have paid you €4.00 on this purchase, plus 10% on subscriptions. ',
    );
  });

  it('compares against the euro payout, not a dollar one', () => {
    // Paid €4.00 at the Prime rate already: there is nothing to sell, even
    // though the purchase's dollar value would have suggested more.
    const breakdown = buildCashbackBreakdown({
      info: info({ amount: '+€4.00', isPaid: true, isPending: false, isEscrowed: false }),
      cashback: row({
        currency: 'EUR',
        status: CashbackStatus.Paid,
        fiatAmount: '100.00',
        soEurAmount: '4',
        soEurRate: '1',
      }),
      purchaseUsd: 117,
      rewardsData: rewards(RewardsTier.CORE),
    });

    expect(breakdown.footer?.kind).not.toBe('upsell');
  });

  it('offers no upsell when the euro row carries no purchase amount', () => {
    const breakdown = buildCashbackBreakdown({
      info: info({ amount: '+€3.00' }),
      cashback: row({ currency: 'EUR', projectedEurValue: 3 }),
      purchaseUsd: 117,
      rewardsData: rewards(RewardsTier.CORE),
    });

    expect(breakdown.footer?.kind).not.toBe('upsell');
  });
});

/**
 * A Core member on cashback bands. The figures are deliberately not the launch
 * ones (3.5% / 1.5% / $1,200; Prime 4.5% on $2,500) so nothing passes on
 * hardcoded copy: every rate and limit here is the API's.
 */
describe('buildCashbackBreakdown on cashback bands', () => {
  const NOW = new Date('2026-11-20T12:00:00.000Z');
  const bandedRewards = (): RewardsUserData =>
    ({
      ...rewards(RewardsTier.CORE),
      cashbackBands: {
        month: '2026-11',
        resetsAt: '2026-12-01T00:00:00.000Z',
        tier: RewardsTier.CORE,
        spentUsd: 1260,
        limitUsd: 1200,
        remainingFullRateUsd: 0,
        fullRate: 3.5,
        baseRate: 1.5,
        currentRate: 1.5,
        state: 'after',
        tiers: [
          { tier: RewardsTier.CORE, fullRate: 3.5, limitUsd: 1200 },
          { tier: RewardsTier.PRIME, fullRate: 4.5, limitUsd: 2500 },
          { tier: RewardsTier.ULTRA, fullRate: 6, limitUsd: 5000 },
        ],
      },
    }) as RewardsUserData;
  const band = (overrides: Partial<NonNullable<Cashback['cashbackBand']>> = {}) => ({
    month: '2026-11',
    spendUsd: 100,
    spendBeforeUsd: 1160,
    priced: true,
    tier: RewardsTier.CORE,
    limitUsd: 1200,
    fullRate: 0.035,
    baseRate: 0.015,
    fullRateSpendUsd: 40,
    baseRateSpendUsd: 60,
    ...overrides,
  });

  it('shows both rates of a purchase that crossed the band, with the split (Figma 31621:17459)', () => {
    // $40 at 3.5% + $60 at 1.5% = $2.30, a blended 2.3%.
    const breakdown = buildCashbackBreakdown({
      info: info({ amount: '+$2.30' }),
      cashback: row({
        cashbackPercentage: 0.023,
        cashbackPercentageSource: 'Tier',
        projectedUsdValue: 2.3,
        cashbackBand: band(),
      }),
      purchaseUsd: 100,
      rewardsData: bandedRewards(),
      now: NOW,
    });

    expect(breakdown).toMatchObject({
      typeLabel: 'Standard',
      rateLabel: '3.5% + 1.5%',
      tierLabel: 'Core',
      band: {
        spentRowLabel: 'Spent this month',
        spentLabel: '$1,260',
        note: 'This purchase crossed $1,200 for the month: $40.00 earns 3.5% and $60.00 earns 1.5%.',
      },
    });
    // Prime's band still had room for the whole purchase: $100 at 4.5%.
    expect(footerText(breakdown)).toBe(
      'Prime would have paid you $4.50 on this purchase, plus 10% on subscriptions. ',
    );
  });

  it('explains a purchase past the band at the base rate (Figma 31621:17343)', () => {
    const breakdown = buildCashbackBreakdown({
      info: info({ amount: '+$1.50' }),
      cashback: row({
        cashbackPercentage: 0.015,
        cashbackPercentageSource: 'Tier',
        projectedUsdValue: 1.5,
        cashbackBand: band({ spendBeforeUsd: 1300, fullRateSpendUsd: 0, baseRateSpendUsd: 100 }),
      }),
      purchaseUsd: 100,
      rewardsData: bandedRewards(),
      now: NOW,
    });

    // The stored 1.5% matches no tier's launch rate; the band names the tier.
    expect(breakdown).toMatchObject({
      rateLabel: '1.5%',
      tierLabel: 'Core',
      band: {
        spentLabel: '$1,400',
        note: 'You passed $1,200 this month, so this purchase earns 1.5%. Back to 3.5% on the 1st.',
      },
    });
  });

  it('speaks of a November purchase in the past on December 1, even from a stale November cache', () => {
    // The rewards response cached before midnight still says '2026-11'; the
    // wording follows the actual UTC month, not that response.
    const DECEMBER_1 = new Date('2026-12-01T00:05:00.000Z');
    const pastBand = buildCashbackBreakdown({
      info: info({ amount: '+$1.50' }),
      cashback: row({
        cashbackPercentage: 0.015,
        cashbackPercentageSource: 'Tier',
        projectedUsdValue: 1.5,
        cashbackBand: band({ spendBeforeUsd: 1300, fullRateSpendUsd: 0, baseRateSpendUsd: 100 }),
      }),
      purchaseUsd: 100,
      rewardsData: bandedRewards(),
      now: DECEMBER_1,
    });
    expect(pastBand.band).toEqual({
      spentRowLabel: 'Spent in November',
      spentLabel: '$1,400',
      note: 'You had passed $1,200 in November, so this purchase earned 1.5%.',
    });

    const crossed = buildCashbackBreakdown({
      info: info({ amount: '+$2.30' }),
      cashback: row({
        cashbackPercentage: 0.023,
        cashbackPercentageSource: 'Tier',
        projectedUsdValue: 2.3,
        cashbackBand: band(),
      }),
      purchaseUsd: 100,
      rewardsData: bandedRewards(),
      now: DECEMBER_1,
    });
    expect(crossed.band).toMatchObject({
      spentRowLabel: 'Spent in November',
      note: 'This purchase crossed $1,200 for the month: $40.00 earned 3.5% and $60.00 earned 1.5%.',
    });
  });

  it('prices the upsell on the next tier’s band, not its flat rate', () => {
    // $2,460 spent before: Prime's $2,500 band had $40 of room, so Prime would
    // have paid $40 at 4.5% + $60 at 1.5% = $2.70, not 4.5% of $100.
    const breakdown = buildCashbackBreakdown({
      info: info({ amount: '+$1.50' }),
      cashback: row({
        cashbackPercentage: 0.015,
        cashbackPercentageSource: 'Tier',
        projectedUsdValue: 1.5,
        cashbackBand: band({ spendBeforeUsd: 2460, fullRateSpendUsd: 0, baseRateSpendUsd: 100 }),
      }),
      purchaseUsd: 100,
      rewardsData: bandedRewards(),
      now: NOW,
    });

    expect(footerText(breakdown)).toBe(
      'Prime would have paid you $2.70 on this purchase, plus 10% on subscriptions. ',
    );
  });

  it('sells nothing when the next tier’s band would not have paid more', () => {
    // Past Prime's band as well: Prime pays the same base rate.
    const breakdown = buildCashbackBreakdown({
      info: info({ amount: '+$1.50' }),
      cashback: row({
        cashbackPercentage: 0.015,
        cashbackPercentageSource: 'Tier',
        projectedUsdValue: 1.5,
        cashbackBand: band({ spendBeforeUsd: 3000, fullRateSpendUsd: 0, baseRateSpendUsd: 100 }),
      }),
      purchaseUsd: 100,
      rewardsData: bandedRewards(),
      now: NOW,
    });

    expect(breakdown.footer?.kind).not.toBe('upsell');
  });

  it('reads a row the band did not price, or has not split yet, off its stored rate', () => {
    for (const cashbackBand of [band({ priced: false }), band({ pending: true })]) {
      const breakdown = buildCashbackBreakdown({
        info: info({ amount: '+$5.00' }),
        cashback: row({ cashbackPercentage: 0.05, projectedUsdValue: 5, cashbackBand }),
        purchaseUsd: 100,
        rewardsData: bandedRewards(),
        now: NOW,
      });

      expect(breakdown.rateLabel).toBe('5%');
      expect(breakdown.band).toBeUndefined();
      expect(breakdown.footer?.kind).not.toBe('upsell');
    }
  });

  it('leaves a row from before bands exactly as it was', () => {
    const breakdown = buildCashbackBreakdown({
      info: info(),
      cashback: row({
        cashbackPercentage: 0.03,
        cashbackPercentageSource: 'Tier',
        projectedUsdValue: 3,
      }),
      purchaseUsd: 100,
      rewardsData: rewards(RewardsTier.CORE),
      now: NOW,
    });

    expect(breakdown).toMatchObject({ rateLabel: '3%', tierLabel: 'Core' });
    expect(breakdown.band).toBeUndefined();
  });
});

/**
 * A purchase the per-purchase limit cut: only its first part earned, and the
 * stored rate is scaled to the whole purchase (3% on $500 of $2,000 = 0.75%).
 */
describe('buildCashbackBreakdown on a purchase the per-purchase limit cut', () => {
  const limitedRow = (overrides: Partial<Cashback> = {}) =>
    row({
      fiatAmount: '2000.00',
      cashbackEligibleAmount: '500.00',
      cashbackPercentage: 0.0075,
      cashbackPercentageSource: 'Tier',
      projectedUsdValue: 15,
      ...overrides,
    });

  it('quotes the rate the first part earned, and says what it earned on', () => {
    const breakdown = buildCashbackBreakdown({
      info: info({ amount: '+$15.00' }),
      cashback: limitedRow(),
      purchaseUsd: 2000,
      rewardsData: rewards(RewardsTier.CORE),
    });

    expect(breakdown).toMatchObject({
      amountLabel: '+$15.00',
      rateLabel: '3%',
      tierLabel: 'Core',
      purchaseLimit: { valueLabel: '$500.00 of $2,000.00' },
    });
    expect(breakdown.purchaseLimit?.note).toContain('Only the first $500.00 of this one');
  });

  it('prices the upsell on the part that earns, not the whole purchase', () => {
    const breakdown = buildCashbackBreakdown({
      info: info({ amount: '+$15.00' }),
      cashback: limitedRow(),
      purchaseUsd: 2000,
      rewardsData: rewards(RewardsTier.CORE),
    });

    // Prime's 4% on $500, not on $2,000 ($80).
    expect(footerText(breakdown)).toBe(
      'Prime would have paid you $20.00 on this purchase, plus 10% on subscriptions. ',
    );
  });

  it('names the tier from the earning rate, not the scaled one', () => {
    const breakdown = buildCashbackBreakdown({
      info: info({ amount: '+$20.00' }),
      // Paid at Prime's 4%, stored as 1% of the whole purchase.
      cashback: limitedRow({ cashbackPercentage: 0.01, projectedUsdValue: 20 }),
      purchaseUsd: 2000,
      rewardsData: rewards(RewardsTier.ULTRA),
    });

    expect(breakdown).toMatchObject({ rateLabel: '4%', tierLabel: 'Prime' });
  });

  it('says so in euros on a euro purchase', () => {
    const breakdown = buildCashbackBreakdown({
      info: info({ amount: '+€15.00' }),
      cashback: limitedRow({
        currency: 'EUR',
        fiatCurrency: 'EUR',
        projectedUsdValue: undefined,
        projectedEurValue: 15,
      }),
      purchaseUsd: 2340,
      rewardsData: rewards(RewardsTier.CORE),
    });

    expect(breakdown.purchaseLimit?.valueLabel).toBe('€500.00 of €2,000.00');
    expect(footerText(breakdown)).toBe(
      'Prime would have paid you €20.00 on this purchase, plus 10% on subscriptions. ',
    );
  });

  it('leaves a whole purchase, and an ineligible one, without the line', () => {
    expect(
      buildCashbackBreakdown({
        info: info(),
        cashback: row({ fiatAmount: '100.00', cashbackPercentage: 0.03 }),
        purchaseUsd: 100,
        rewardsData: rewards(RewardsTier.CORE),
      }).purchaseLimit,
    ).toBeUndefined();
    expect(
      buildCashbackBreakdown({
        info: info({ isIneligible: true }),
        cashback: limitedRow(),
        purchaseUsd: 2000,
        rewardsData: rewards(RewardsTier.CORE),
      }).purchaseLimit,
    ).toBeUndefined();
  });
});
