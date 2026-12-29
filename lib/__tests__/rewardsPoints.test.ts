import {
  depositPoints,
  holdingVaultsTooltip,
  holdPointsCopy,
  movePointsCopy,
} from '@/lib/rewardsPoints';
import { PointsEarningConfig, RewardsType } from '@/lib/types';

const points = (overrides: Partial<PointsEarningConfig> = {}): PointsEarningConfig => ({
  cardSpendEnabled: true,
  swapEnabled: true,
  holdingFundsEnabled: true,
  cardBalanceEnabled: true,
  cardSpendPointsPerDollar: 1,
  swapPointsPerDollar: 1,
  holdingFundsMultiplier: 1,
  cardBalancePointsPerDollarPerHour: 1,
  ...overrides,
});

describe('holdingVaultsTooltip', () => {
  it('names the vaults the rewards config counts', () => {
    expect(holdingVaultsTooltip(['soUsd', 'soFuse'])).toBe(
      'Amount deposited is calculated across the USDC and FUSE vaults',
    );
  });

  it('names every vault, and locked FUSE, when the config does not say', () => {
    expect(holdingVaultsTooltip()).toBe(
      'Amount deposited is calculated across the USDC, ETH, FUSE, EURC and BTC vaults, including FUSE locked for your tier',
    );
  });

  it('says when FUSE locked for a tier counts', () => {
    expect(holdingVaultsTooltip(['soUsd', 'soFuse', 'soFuseLocked'])).toBe(
      'Amount deposited is calculated across the USDC and FUSE vaults, including FUSE locked for your tier',
    );
    expect(holdingVaultsTooltip(['soFuseLocked'])).toBe(
      'Amount deposited is the FUSE you have locked for your tier',
    );
  });
});

describe('depositPoints', () => {
  it('counts corrections and backfills of deposit awards with the awards', () => {
    expect(
      depositPoints([
        { type: RewardsType.DEPOSIT, totalPoints: 1_000 },
        { type: RewardsType.DEPOSIT_CORRECTION, totalPoints: 250 },
        { type: RewardsType.DEPOSIT_BACKFILL, totalPoints: 40 },
        { type: RewardsType.RECURRING_REFERRAL, totalPoints: 99 },
      ]),
    ).toBe(1_290);
  });

  it('counts card balance and season balance awards as balance points', () => {
    expect(
      depositPoints([
        { type: RewardsType.DEPOSIT, totalPoints: 1_000 },
        { type: RewardsType.CARD_BALANCE, totalPoints: 40 },
        { type: RewardsType.SEASON_BALANCE, totalPoints: 300 },
        { type: RewardsType.CARD_SPEND, totalPoints: 7 },
      ]),
    ).toBe(1_340);
  });
});

describe('points copy', () => {
  it('uses the configured rates', () => {
    expect(holdPointsCopy(points({ holdingFundsMultiplier: 5 }))).toBe(
      'All your balances count. Every $1 in your savings vaults earns 5 points every hour, and every $1 on your card 1 point.',
    );
    expect(movePointsCopy(points({ swapPointsPerDollar: 2 }))).toBe(
      'Every $1 you spend with your card earns 1 point. Every $1 you swap earns 2 points. It adds up fast.',
    );
  });

  it('quotes the card at its own default when an older backend leaves its rate out', () => {
    expect(
      holdPointsCopy(
        points({ holdingFundsMultiplier: 5, cardBalancePointsPerDollarPerHour: undefined }),
      ),
    ).toBe(
      'All your balances count. Every $1 in your savings vaults earns 5 points every hour, and every $1 on your card 1 point.',
    );
  });

  it('promises only the holding points that are switched on', () => {
    expect(holdPointsCopy(points({ cardBalanceEnabled: false, holdingFundsMultiplier: 5 }))).toBe(
      'Every $1 in your savings vaults earns 5 points every hour.',
    );
    expect(holdPointsCopy(points({ holdingFundsEnabled: false }))).toBe(
      'Every $1 on your card earns 1 point every hour.',
    );
    expect(holdPointsCopy(points({ holdingFundsEnabled: false, cardBalanceEnabled: false }))).toBe(
      'Holding points are paused.',
    );
  });

  it('keeps the shipped copy until the config is read', () => {
    expect(holdPointsCopy()).toBe(
      'All your balances count. Every $1 in your savings vaults or card earns 1 point every hour.',
    );
    expect(movePointsCopy()).toBe(
      'Every $1 you spend with your card earns 1 point. Every $1 you swap earns 1 point too. It adds up fast.',
    );
  });

  it('leaves out what is switched off', () => {
    expect(holdPointsCopy(points({ cardBalanceEnabled: false }))).toBe(
      'Every $1 in your savings vaults earns 1 point every hour.',
    );
    expect(movePointsCopy(points({ cardSpendEnabled: false }))).toBe(
      'Every $1 you swap earns 1 point. It adds up fast.',
    );
  });
});
