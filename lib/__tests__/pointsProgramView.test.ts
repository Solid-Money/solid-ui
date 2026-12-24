import { parsePointsProgramView } from '@/lib/pointsProgramView';

const valid = () => ({
  live: true,
  scheduled: false,
  season: { id: 'season-2', name: 'Season 2', startAt: '2027-01-05T00:00:00.000Z', endAt: null },
  rates: {
    cardSpendPerUsd: 10,
    cardSpendFuseCashbackPerUsd: 20,
    swapPerUsd: 1,
    swapDailyCapUsd: 0,
    aiApiPerUsd: 10,
    membershipPerUsd: 10,
    balances: {
      usd: 1,
      eur: 1,
      btc: 1,
      eth: 1,
      fuse: 1,
      lockedFuse: 2,
      creditBorrowed: 1,
      idleCardBalance: 1,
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
    boostWindowDays: 0,
  },
  bonuses: [{ key: 'card', points: 500, earned: false }],
  seasonPoints: 0,
  totalPoints: 1200,
});

describe('parsePointsProgramView', () => {
  it('accepts a complete reply, with or without a season', () => {
    expect(parsePointsProgramView(valid())).toEqual(valid());
    expect(parsePointsProgramView({ ...valid(), season: null, live: false })).toMatchObject({
      season: null,
    });
  });

  it.each([
    ['no Season 1 rates', { legacy: undefined }],
    ['bonuses that are not a list', { bonuses: null }],
    ['a bonus without points', { bonuses: [{ key: 'card', earned: false }] }],
    ['a missing balance rate', { rates: { ...valid().rates, balances: { usd: 1 } } }],
    ['a rate that is not a number', { rates: { ...valid().rates, swapPerUsd: '1' } }],
    ['an unknown tier', { myTier: 4 }],
    ['no referral settings', { referral: undefined }],
  ])('refuses a reply with %s', (_label, patch) => {
    expect(() => parsePointsProgramView({ ...valid(), ...patch })).toThrow(
      'Malformed points program response',
    );
  });

  it('accepts the stock rates, and a reply from a backend that has none yet', () => {
    const withStocks = {
      ...valid(),
      rates: {
        ...valid().rates,
        balances: { ...valid().rates.balances, stocksVault: 1, stocksWallet: 0 },
      },
    };
    expect(parsePointsProgramView(withStocks).rates.balances).toMatchObject({
      stocksVault: 1,
      stocksWallet: 0,
    });
    expect(parsePointsProgramView(valid()).rates.balances.stocksVault).toBeUndefined();
  });

  it('refuses a stock rate that is not a number', () => {
    expect(() =>
      parsePointsProgramView({
        ...valid(),
        rates: {
          ...valid().rates,
          balances: { ...valid().rates.balances, stocksWallet: '1' },
        },
      }),
    ).toThrow('Malformed points program response');
  });

  it('refuses something that is not an object', () => {
    expect(() => parsePointsProgramView(null)).toThrow();
    expect(() => parsePointsProgramView([])).toThrow();
  });
});
