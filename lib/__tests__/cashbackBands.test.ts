import {
  bandedRateForTier,
  cashbackBandForTier,
  cashbackBandProgress,
  cashbackBandsFootnote,
  describeCashbackRowBand,
  formatBandRate,
  formatBandUsd,
  resolveCashbackBands,
  summarizeCashbackBands,
  utcBandMonth,
} from '@/lib/cashbackBands';
import {
  type CashbackRowBand,
  type RewardsCashbackBands,
  RewardsTier,
  type RewardsUserData,
} from '@/lib/types';

const { CORE, PRIME, ULTRA } = RewardsTier;

/**
 * A Prime member's month. The figures are deliberately not the launch ones —
 * every number on the bands screens has to come from here, so a test written
 * against 3/4/5% and $1,000/$2,000/$4,000 could pass on hardcoded copy.
 */
const bands = (overrides: Partial<RewardsCashbackBands> = {}): RewardsCashbackBands => ({
  month: '2026-11',
  resetsAt: '2026-12-01T00:00:00.000Z',
  tier: PRIME,
  spentUsd: 640,
  limitUsd: 2500,
  remainingFullRateUsd: 1860,
  fullRate: 4.5,
  baseRate: 1.5,
  currentRate: 4.5,
  state: 'inside',
  tiers: [
    { tier: CORE, fullRate: 3.5, limitUsd: 1200 },
    { tier: PRIME, fullRate: 4.5, limitUsd: 2500 },
    { tier: ULTRA, fullRate: 6, limitUsd: 5000 },
  ],
  ...overrides,
});

const rowBand = (overrides: Partial<CashbackRowBand> = {}): CashbackRowBand => ({
  month: '2026-11',
  spendUsd: 100,
  spendBeforeUsd: 1160,
  priced: true,
  tier: CORE,
  limitUsd: 1200,
  fullRate: 0.035,
  baseRate: 0.015,
  fullRateSpendUsd: 40,
  baseRateSpendUsd: 60,
  ...overrides,
});

describe('resolveCashbackBands', () => {
  it('is the gate: absent bands mean today’s capped program', () => {
    expect(resolveCashbackBands(undefined)).toBeUndefined();
    expect(resolveCashbackBands({} as RewardsUserData)).toBeUndefined();
  });

  it('hands back the block the backend sent', () => {
    const block = bands();
    expect(resolveCashbackBands({ cashbackBands: block } as RewardsUserData)).toBe(block);
  });

  it('treats a block it cannot quote from as absent rather than drawing zeros', () => {
    for (const broken of [
      bands({ limitUsd: 0 }),
      bands({ limitUsd: NaN }),
      bands({ fullRate: undefined as unknown as number }),
      bands({ baseRate: NaN }),
    ]) {
      expect(resolveCashbackBands({ cashbackBands: broken } as RewardsUserData)).toBeUndefined();
    }
  });
});

describe('cashbackBandForTier', () => {
  it('reads each tier’s band from the API list', () => {
    expect(cashbackBandForTier(bands(), CORE)).toEqual({
      tier: CORE,
      fullRate: 3.5,
      limitUsd: 1200,
    });
    expect(cashbackBandForTier(bands(), ULTRA)).toEqual({
      tier: ULTRA,
      fullRate: 6,
      limitUsd: 5000,
    });
  });

  it('falls back to the top-level figures for the user’s own tier', () => {
    expect(cashbackBandForTier(bands({ tiers: [] }), PRIME)).toEqual({
      tier: PRIME,
      fullRate: 4.5,
      limitUsd: 2500,
    });
    expect(cashbackBandForTier(bands({ tiers: [] }), ULTRA)).toBeUndefined();
  });

  it('has nothing to say without bands, a tier, or a usable limit', () => {
    expect(cashbackBandForTier(undefined, CORE)).toBeUndefined();
    expect(cashbackBandForTier(bands(), undefined)).toBeUndefined();
    expect(
      cashbackBandForTier(bands({ tiers: [{ tier: CORE, fullRate: 3, limitUsd: 0 }] }), CORE),
    ).toBeUndefined();
  });
});

describe('formatting', () => {
  it('prints rates in percentage points and limits in whole dollars', () => {
    expect(formatBandRate(4.5)).toBe('4.5%');
    expect(formatBandRate(1)).toBe('1%');
    expect(formatBandUsd(2500)).toBe('$2,500');
    expect(formatBandUsd(999.99)).toBe('$999');
    expect(formatBandUsd(NaN)).toBe('$0');
  });

  it('writes the tier pages’ footnote from the band and the shared base rate', () => {
    expect(cashbackBandsFootnote({ tier: CORE, fullRate: 3.5, limitUsd: 1200 }, 1.5)).toBe(
      'Cashback is 3.5% on your first $1,200 of eligible card spend each month and 1.5% on the rest.',
    );
  });

  it('names the month a purchase made now counts in, in UTC', () => {
    expect(utcBandMonth(new Date('2026-11-30T23:59:59.000Z'))).toBe('2026-11');
    expect(utcBandMonth(new Date('2027-01-01T00:00:00.000Z'))).toBe('2027-01');
  });
});

describe('cashbackBandProgress', () => {
  it('fills the full-rate track toward its limit while inside it', () => {
    expect(cashbackBandProgress(bands({ spentUsd: 500 }))).toEqual({ firstBand: 0.2, rest: 0 });
  });

  it('fills it completely and moves on to the rest once past it', () => {
    expect(
      cashbackBandProgress(bands({ spentUsd: 3125, state: 'after', currentRate: 1.5 })),
    ).toEqual({ firstBand: 1, rest: 0.25 });
  });

  it('never overfills either track', () => {
    expect(cashbackBandProgress(bands({ spentUsd: 99_000, state: 'after' }))).toEqual({
      firstBand: 1,
      rest: 1,
    });
    expect(cashbackBandProgress(bands({ spentUsd: 3000, state: 'inside' })).firstBand).toBe(1);
  });
});

describe('summarizeCashbackBands', () => {
  it('describes the month inside the first band', () => {
    expect(summarizeCashbackBands(bands())).toEqual({
      state: 'inside',
      currentRateLabel: '4.5%',
      fullRateLabel: '4.5%',
      baseRateLabel: '1.5%',
      limitLabel: '$2,500',
      fullRateSpentLabel: '$640',
      baseRateSpentLabel: '$0',
      resetsLabel: 'Dec 1',
      progress: { firstBand: 0.256, rest: 0 },
    });
  });

  it('describes the month after it, quoting the rate the next purchase earns', () => {
    const summary = summarizeCashbackBands(
      bands({ spentUsd: 2800, remainingFullRateUsd: 0, currentRate: 1.5, state: 'after' }),
    );
    expect(summary).toMatchObject({
      state: 'after',
      currentRateLabel: '1.5%',
      fullRateSpentLabel: '$2,500',
      baseRateSpentLabel: '$300',
    });
  });

  it('works the current rate out from the state when it is missing', () => {
    expect(
      summarizeCashbackBands(
        bands({ state: 'after', spentUsd: 2600, currentRate: undefined as unknown as number }),
      )?.currentRateLabel,
    ).toBe('1.5%');
  });

  it('says until when the previous terms apply, and nothing for everyone else', () => {
    expect(
      summarizeCashbackBands(bands({ postponedUntil: '2027-06-30T23:59:00.000Z' }))
        ?.previousTermsUntilLabel,
    ).toBe('Jun 30, 2027');
    expect(summarizeCashbackBands(bands({ postponedUntil: null }))).not.toHaveProperty(
      'previousTermsUntilLabel',
    );
    expect(summarizeCashbackBands(bands({ postponedUntil: 'later' }))).not.toHaveProperty(
      'previousTermsUntilLabel',
    );
  });

  it('leaves the reset date out rather than printing an invalid one', () => {
    expect(summarizeCashbackBands(bands({ resetsAt: 'soon' }))?.resetsLabel).toBeUndefined();
  });

  it('has nothing to summarize without bands', () => {
    expect(summarizeCashbackBands(undefined)).toBeUndefined();
  });
});

describe('describeCashbackRowBand', () => {
  it('splits a purchase that crossed the line', () => {
    expect(describeCashbackRowBand(rowBand(), '2026-11')).toEqual({
      rateLabel: '3.5% + 1.5%',
      tier: CORE,
      spentRowLabel: 'Spent this month',
      spentLabel: '$1,260',
      note: 'This purchase crossed $1,200 for the month: $40.00 earns 3.5% and $60.00 earns 1.5%.',
    });
  });

  it('explains a purchase made after the band at the base rate', () => {
    expect(
      describeCashbackRowBand(
        rowBand({ spendBeforeUsd: 1300, fullRateSpendUsd: 0, baseRateSpendUsd: 100 }),
        '2026-11',
      ),
    ).toMatchObject({
      rateLabel: '1.5%',
      spentLabel: '$1,400',
      note: 'You passed $1,200 this month, so this purchase earns 1.5%. Back to 3.5% on the 1st.',
    });
  });

  it('quotes the full rate alone, with nothing to explain, inside the band', () => {
    const described = describeCashbackRowBand(
      rowBand({ spendBeforeUsd: 200, fullRateSpendUsd: 100, baseRateSpendUsd: 0 }),
      '2026-11',
    );
    expect(described).toMatchObject({ rateLabel: '3.5%', spentLabel: '$300' });
    expect(described?.note).toBeUndefined();
  });

  it('speaks of an earlier month in the past tense', () => {
    expect(
      describeCashbackRowBand(
        rowBand({ month: '2026-10', fullRateSpendUsd: 0, baseRateSpendUsd: 100 }),
        '2026-11',
      ),
    ).toMatchObject({
      spentRowLabel: 'Spent in October',
      note: 'You had passed $1,200 in October, so this purchase earned 1.5%.',
    });
  });

  it('leaves rows the band did not price, or has not split yet, to the stored rate', () => {
    expect(describeCashbackRowBand(undefined, '2026-11')).toBeUndefined();
    expect(describeCashbackRowBand(rowBand({ priced: false }), '2026-11')).toBeUndefined();
    expect(describeCashbackRowBand(rowBand({ pending: true }), '2026-11')).toBeUndefined();
    expect(
      describeCashbackRowBand(rowBand({ fullRate: undefined, baseRate: undefined }), '2026-11'),
    ).toBeUndefined();
    expect(
      describeCashbackRowBand(rowBand({ fullRateSpendUsd: 0, baseRateSpendUsd: 0 }), '2026-11'),
    ).toBeUndefined();
  });
});

describe('bandedRateForTier', () => {
  const prime = { tier: PRIME, fullRate: 4.5, limitUsd: 2500 };

  it('pays the next tier’s full rate on what still fits under its band', () => {
    // $1,160 spent before a $100 purchase: all of it fits under $2,500.
    expect(bandedRateForTier(rowBand(), prime, 1.5)).toBeCloseTo(4.5);
  });

  it('blends when the purchase crosses the next tier’s line too', () => {
    // $40 left under $2,500: $40 at 4.5% and $60 at 1.5%, 2.7% of $100.
    expect(bandedRateForTier(rowBand({ spendBeforeUsd: 2460 }), prime, 1.5)).toBeCloseTo(2.7);
  });

  it('is only the base rate once the month is past the next tier’s band as well', () => {
    expect(bandedRateForTier(rowBand({ spendBeforeUsd: 3000 }), prime, 1.5)).toBeCloseTo(1.5);
  });

  it('has nothing to price on a purchase that counted no spend', () => {
    expect(bandedRateForTier(rowBand({ spendUsd: 0 }), prime, 1.5)).toBeUndefined();
  });
});
