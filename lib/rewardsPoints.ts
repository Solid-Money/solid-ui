import { PointsEarningConfig, RewardsType } from '@/lib/types';

/** The savings vaults as the rewards config names them, and as users know them. */
const HOLDING_VAULT_LABELS: readonly [key: string, label: string][] = [
  ['soUsd', 'USDC'],
  ['soEth', 'ETH'],
  ['soFuse', 'FUSE'],
  ['soEur', 'EURC'],
  ['soBtc', 'BTC'],
];

/** soFUSE locked for a tier, as the rewards config names it. */
const LOCKED_FUSE_KEY = 'soFuseLocked';

/** "A, B and C", for a short list of names. */
function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/**
 * The Save tooltip: which vaults count toward deposit points, as the rewards config says, and
 * whether FUSE locked for a tier counts too. Every vault, locked FUSE included, when the config
 * does not say (an older backend).
 */
export function holdingVaultsTooltip(countedVaults?: string[]): string {
  const all = !countedVaults?.length;
  const counted = all
    ? HOLDING_VAULT_LABELS
    : HOLDING_VAULT_LABELS.filter(([key]) => countedVaults.includes(key));
  const lockedCounts = all || countedVaults.includes(LOCKED_FUSE_KEY);
  if (!counted.length && lockedCounts) {
    return 'Amount deposited is the FUSE you have locked for your tier';
  }
  const names = (counted.length ? counted : HOLDING_VAULT_LABELS).map(([, label]) => label);
  const vaults = `Amount deposited is calculated across the ${joinNames(names)} vaults`;
  return lockedCounts ? `${vaults}, including FUSE locked for your tier` : vaults;
}

/**
 * Reward types counted as "From deposits": balance awards, their corrections, and hours a
 * backfill paid that no Season 1 award had. Season 1 pays savings and the card balance by the
 * hour; a points season pays every balance once a day.
 */
const DEPOSIT_REWARD_TYPES: ReadonlySet<string> = new Set([
  RewardsType.DEPOSIT,
  RewardsType.DEPOSIT_CORRECTION,
  RewardsType.DEPOSIT_BACKFILL,
  RewardsType.CARD_BALANCE,
  RewardsType.SEASON_BALANCE,
]);

/** Points earned from balances, corrections and backfills of past deposit awards included. */
export function depositPoints(rewardsByType: { type: string; totalPoints?: number }[]): number {
  return rewardsByType
    .filter(reward => DEPOSIT_REWARD_TYPES.has(reward.type))
    .reduce((sum, reward) => sum + (reward.totalPoints || 0), 0);
}

/** "1 point", "5 points", "0.5 points". */
function pointsPhrase(value: number): string {
  return `${value} ${value === 1 ? 'point' : 'points'}`;
}

/** The card-balance rate until the config is read, or when an older backend leaves it out. */
export const DEFAULT_CARD_BALANCE_POINTS_PER_HOUR = 1;

/**
 * Holding points, in words, at the configured rates: savings at the holding multiplier, the card
 * balance at its own rate, each only while it is switched on. The shipped rate (1 per $1 per hour)
 * until the config is read.
 */
export function holdPointsCopy(points?: PointsEarningConfig): string {
  const savingsOn = points?.holdingFundsEnabled !== false;
  const cardOn = points?.cardBalanceEnabled !== false;
  const savings = points?.holdingFundsMultiplier ?? 1;
  const card = points?.cardBalancePointsPerDollarPerHour ?? DEFAULT_CARD_BALANCE_POINTS_PER_HOUR;
  if (savingsOn && cardOn) {
    return savings === card
      ? `All your balances count. Every $1 in your savings vaults or card earns ${pointsPhrase(savings)} every hour.`
      : `All your balances count. Every $1 in your savings vaults earns ${pointsPhrase(savings)} every hour, and every $1 on your card ${pointsPhrase(card)}.`;
  }
  if (savingsOn)
    return `Every $1 in your savings vaults earns ${pointsPhrase(savings)} every hour.`;
  if (cardOn) return `Every $1 on your card earns ${pointsPhrase(card)} every hour.`;
  return 'Holding points are paused.';
}

/** Spend and swap points, in words, at the configured rates. */
export function movePointsCopy(points?: PointsEarningConfig): string {
  const spendOn = points?.cardSpendEnabled !== false;
  const swapOn = points?.swapEnabled !== false;
  const spend = points?.cardSpendPointsPerDollar ?? 1;
  const swap = points?.swapPointsPerDollar ?? 1;
  const parts: string[] = [];
  if (spendOn) parts.push(`Every $1 you spend with your card earns ${pointsPhrase(spend)}.`);
  if (swapOn) {
    parts.push(
      spendOn && spend === swap
        ? `Every $1 you swap earns ${pointsPhrase(swap)} too.`
        : `Every $1 you swap earns ${pointsPhrase(swap)}.`,
    );
  }
  return parts.length
    ? `${parts.join(' ')} It adds up fast.`
    : 'Spending and swapping points are paused.';
}
