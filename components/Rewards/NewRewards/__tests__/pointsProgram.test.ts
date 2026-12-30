import { format } from 'date-fns';

import {
  formatSeasonDate,
  legacyHoldDescription,
  legacyMoveDescription,
  legacyRatesFromConfig,
  ratesStatusLabel,
  seasonRateSections,
} from '@/components/Rewards/NewRewards/pointsProgram';
import { type FullRewardsConfig, type PointsProgramView } from '@/lib/types';

// The real module pulls in wagmi, which Jest can't parse; this mirrors it.
jest.mock('@/lib/utils', () => ({
  formatNumber: (value: number, max = 6, min = 2) =>
    new Intl.NumberFormat('en-us', {
      maximumFractionDigits: max,
      minimumFractionDigits: Math.min(value >= 1 ? min : 0, max),
    }).format(value),
}));

const NOW = new Date('2027-01-10T12:00:00Z');

const program = (overrides: Partial<PointsProgramView> = {}): PointsProgramView => ({
  live: true,
  scheduled: false,
  season: { id: 'season-2', name: 'Season 2', startAt: '2027-01-05T12:00:00Z', endAt: null },
  rates: {
    cardSpendPerUsd: 10,
    cardSpendFuseCashbackPerUsd: 15,
    swapPerUsd: 20,
    swapDailyCapUsd: 10000,
    aiApiPerUsd: 20,
    membershipPerUsd: 50,
    balances: {
      usd: 1,
      eur: 1,
      btc: 2,
      eth: 2,
      fuse: 2,
      lockedFuse: 3,
      creditBorrowed: 2,
      idleCardBalance: 0.5,
    },
  },
  legacy: {
    cardSpendPerUsd: 1,
    swapPerUsd: 1,
    holdingPerUsdPerHour: 1,
    cardBalancePerUsdPerHour: 1,
  },
  multipliers: { prime: 1.5, ultra: 2 },
  myTier: 1,
  myMultiplier: 1,
  referral: {
    recurringEnabled: true,
    recurringShare: 0.1,
    boostEnabled: true,
    boostShare: 0.1,
    boostWindowDays: 90,
  },
  bonuses: [
    { key: 'card', points: 1000, earned: true },
    { key: 'firstSwap', points: 500, earned: false },
  ],
  seasonPoints: 1234,
  totalPoints: 99999,
  ...overrides,
});

const sectionByKey = (view: PointsProgramView, key: string) =>
  seasonRateSections(view).find(section => section.key === key);

describe('seasonRateSections', () => {
  it('lists every rate the backend sends, in its own words', () => {
    const activity = sectionByKey(program(), 'activity');

    expect(activity?.lines.map(line => [line.label, line.value])).toEqual([
      ['Card spend', '10'],
      ['Card spend, cashback in FUSE', '15'],
      ['Swaps and stock buys', '20'],
      ['AI API', '20'],
      ['Memberships', '50'],
    ]);
    expect(activity?.lines[2].note).toBe('On up to $10,000 a day');
    expect(sectionByKey(program(), 'balances')?.lines.map(line => line.value)).toEqual([
      '1',
      '1',
      '2',
      '2',
      '2',
      '3',
      '2',
      '0.5',
    ]);
  });

  it('leaves out a rate of 0, and a section left with nothing', () => {
    const view = program();
    view.rates.aiApiPerUsd = 0;
    view.rates.swapDailyCapUsd = 0;
    view.referral = { ...view.referral, recurringEnabled: false, boostEnabled: false };

    const activity = sectionByKey(view, 'activity');
    expect(activity?.lines.map(line => line.key)).not.toContain('aiApi');
    expect(activity?.lines.find(line => line.key === 'swap')?.note).toBeUndefined();
    expect(sectionByKey(view, 'referral')).toBeUndefined();
  });

  it('lists stocks in vaults and in the wallet apart, each only while it earns', () => {
    const view = program();
    view.rates.balances = { ...view.rates.balances, stocksVault: 1, stocksWallet: 0.5 };
    const lines = () =>
      sectionByKey(view, 'balances')?.lines.map(line => [line.key, line.label, line.value]);

    expect(lines()).toEqual(
      expect.arrayContaining([
        ['stocksVault', 'Stocks in vaults', '1'],
        ['stocksWallet', 'Stocks in your wallet', '0.5'],
      ]),
    );

    // Wallet stocks switched off.
    view.rates.balances.stocksWallet = 0;
    expect(lines()?.map(([key]) => key)).not.toContain('stocksWallet');
    expect(lines()?.map(([key]) => key)).toContain('stocksVault');

    // A backend that sends no stock rates: neither is listed.
    expect(sectionByKey(program(), 'balances')?.lines.map(line => line.key)).not.toEqual(
      expect.arrayContaining(['stocksVault']),
    );
  });

  it("highlights the user's own multiplier only when it does something", () => {
    expect(sectionByKey(program(), 'multipliers')?.lines.some(line => line.highlight)).toBe(false);

    const ultra = sectionByKey(program({ myTier: 3, myMultiplier: 2 }), 'multipliers');
    expect(ultra?.lines.find(line => line.highlight)?.label).toBe('Ultra');
  });

  it('marks the bonuses the user already has', () => {
    const bonuses = sectionByKey(program(), 'bonuses');

    expect(bonuses?.lines).toEqual([
      expect.objectContaining({ label: 'Get your card', value: '+1,000', done: true }),
      expect.objectContaining({ label: 'First swap', value: '+500' }),
    ]);
    expect(bonuses?.lines[1].done).toBeUndefined();
  });

  it('quotes the referral share and the friend boost window', () => {
    const referral = sectionByKey(program(), 'referral');

    expect(referral?.lines.map(line => [line.value, line.note])).toEqual([
      ['10%', undefined],
      ['+10%', 'For their first 90 days'],
    ]);
  });

  it('quotes the friend boost with no time limit when its window is 0 days', () => {
    const view = program();
    view.referral = { ...view.referral, boostWindowDays: 0 };
    const boost = sectionByKey(view, 'referral')?.lines.find(line => line.key === 'boost');

    expect(boost?.value).toBe('+10%');
    expect(boost?.note).toBeUndefined();
  });
});

// The labels show dates in the device's time zone, so the expected days are
// formatted the same way: the suite passes in any zone.
const localDay = (iso: string, pattern = 'MMM d') => format(new Date(iso), pattern);

describe('ratesStatusLabel', () => {
  it('says nothing about live rates without an end date', () => {
    expect(ratesStatusLabel(program(), NOW)).toBeUndefined();
  });

  it('says when live rates end, without naming a season', () => {
    expect(
      ratesStatusLabel(
        program({
          season: {
            id: 's',
            name: 'Season 2',
            startAt: '2027-01-05T12:00:00Z',
            endAt: '2027-03-01T12:00:00Z',
          },
        }),
        NOW,
      ),
    ).toBe(`These rates apply until ${localDay('2027-03-01T12:00:00Z')}`);
  });

  it('says when announced rates start, without naming a season', () => {
    expect(
      ratesStatusLabel(
        program({
          live: false,
          scheduled: true,
          season: { id: 's', name: 'Season 2', startAt: '2027-02-01T12:00:00Z', endAt: null },
        }),
        NOW,
      ),
    ).toBe(`New rates start on ${localDay('2027-02-01T12:00:00Z')}`);
  });

  it('says nothing without a program', () => {
    expect(ratesStatusLabel(program({ live: false, season: null }), NOW)).toBeUndefined();
    expect(ratesStatusLabel(undefined, NOW)).toBeUndefined();
  });
});

describe('formatSeasonDate', () => {
  it('adds the year only when it is not this one', () => {
    expect(formatSeasonDate('2028-03-02T12:00:00Z', NOW)).toBe(
      localDay('2028-03-02T12:00:00Z', 'MMM d, yyyy'),
    );
    expect(formatSeasonDate('not a date', NOW)).toBeUndefined();
    expect(formatSeasonDate(null, NOW)).toBeUndefined();
  });
});

describe('Season 1 copy', () => {
  it('quotes the hourly rates the backend sends', () => {
    const legacy = program().legacy;

    expect(legacyHoldDescription(legacy)).toBe(
      'All your balances count. Every $1 in your savings vaults or card earns 1 point every hour.',
    );
    expect(legacyMoveDescription({ ...legacy, swapPerUsd: 2 })).toBe(
      'Every $1 you spend with your card earns 1 point. Every $1 you swap earns 2 points.',
    );
  });

  it('drops a source that earns nothing', () => {
    expect(
      legacyHoldDescription({
        cardSpendPerUsd: 1,
        swapPerUsd: 1,
        holdingPerUsdPerHour: 5,
        cardBalancePerUsdPerHour: 0,
      }),
    ).toBe('Every $1 in your savings vaults earns 5 points every hour.');
    expect(
      legacyMoveDescription({
        cardSpendPerUsd: 0,
        swapPerUsd: 0,
        holdingPerUsdPerHour: 1,
        cardBalancePerUsdPerHour: 1,
      }),
    ).toBeUndefined();
  });

  it('reads the rates from the rewards config on an older backend', () => {
    const config = {
      points: {
        cardSpendEnabled: true,
        swapEnabled: false,
        holdingFundsEnabled: true,
        cardBalanceEnabled: true,
        cardSpendPointsPerDollar: 3,
        swapPointsPerDollar: 4,
        holdingFundsMultiplier: 5,
        cardBalancePointsPerDollarPerHour: 6,
      },
    } as FullRewardsConfig;

    expect(legacyRatesFromConfig(config)).toEqual({
      cardSpendPerUsd: 3,
      swapPerUsd: 0,
      holdingPerUsdPerHour: 5,
      cardBalancePerUsdPerHour: 6,
    });
    expect(legacyRatesFromConfig(undefined)).toBeUndefined();
  });
});
