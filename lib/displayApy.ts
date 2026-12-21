import type { APYs } from '@/lib/types';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Days each APY window the analytics API reports covers. */
export const APY_WINDOW_DAYS = {
  oneDay: 1,
  sevenDay: 7,
  fifteenDay: 15,
  thirtyDay: 30,
} as const;

/**
 * How long a new vault is shown at its all-time APY. Until then its 7, 15 and
 * 30-day windows still reach back to its first days, before it earned: they
 * read low, and move as those days drop out.
 */
export const NEW_VAULT_DAYS = 15;

type Now = Date | number;

/**
 * Whether the vault's rate history began under NEW_VAULT_DAYS ago. An analytics
 * API that doesn't say when (`firstRateAt` absent or null) reads as not new, and
 * so does a start ahead of this device's clock: a clock that far behind would
 * otherwise make every vault look new.
 */
export const isNewVault = (apys: APYs | undefined, now: Now = Date.now()) => {
  if (!apys?.firstRateAt) return false;
  const startedAt = Date.parse(apys.firstRateAt);
  if (Number.isNaN(startedAt)) return false;
  const age = Number(now) - startedAt;
  return age >= 0 && age < NEW_VAULT_DAYS * DAY_MS;
};

/**
 * When `isNewVault` next changes for this vault, as a timestamp: its start while
 * that is still ahead of the clock, else the end of its first NEW_VAULT_DAYS.
 * Undefined once it never will, or when the API doesn't say when it started.
 */
export const newVaultChangesAt = (
  apys: APYs | undefined,
  now: Now = Date.now(),
): number | undefined => {
  if (!apys?.firstRateAt) return undefined;
  const startedAt = Date.parse(apys.firstRateAt);
  if (Number.isNaN(startedAt)) return undefined;
  if (Number(now) < startedAt) return startedAt;
  const endsAt = startedAt + NEW_VAULT_DAYS * DAY_MS;
  return Number(now) < endsAt ? endsAt : undefined;
};

/**
 * A new vault's all-time APY, when there is a positive one. Undefined for any
 * other vault, and for a new one that has earned nothing yet.
 */
export const newVaultApy = (apys: APYs | undefined, now: Now = Date.now()) => {
  const allTime = apys?.allTime ?? 0;
  return isNewVault(apys, now) && allTime > 0 ? allTime : undefined;
};

/**
 * The whole days a new vault's all-time APY covers: its age, at least 1. Only
 * read for a new vault, whose start is known and behind the clock.
 */
const daysSinceStart = (apys: APYs | undefined, now: Now) => {
  const startedAt = Date.parse(apys?.firstRateAt ?? '');
  return Math.max(1, Math.floor((Number(now) - startedAt) / DAY_MS));
};

/**
 * The best of the 7, 15 and 30-day windows, and the days it covers (30 days, at
 * 0%, when none is positive). Never the all-time rate.
 */
export const bestWindowApy = (apys: APYs | undefined): { apy: number; days: number } => {
  const best = [
    { apy: apys?.sevenDay ?? 0, days: APY_WINDOW_DAYS.sevenDay },
    { apy: apys?.fifteenDay ?? 0, days: APY_WINDOW_DAYS.fifteenDay },
    { apy: apys?.thirtyDay ?? 0, days: APY_WINDOW_DAYS.thirtyDay },
  ]
    .filter(window => window.apy > 0)
    .reduce<{ apy: number; days: number } | undefined>(
      (a, b) => (!a || b.apy > a.apy ? b : a),
      undefined,
    );

  return best ?? { apy: 0, days: APY_WINDOW_DAYS.thirtyDay };
};

/**
 * The APY a vault is shown at, and the days it covers: a new vault's all-time
 * rate over its age so far, otherwise its best window (see bestWindowApy).
 */
export const displayApy = (
  apys: APYs | undefined,
  now: Now = Date.now(),
): { apy: number; days: number } => {
  const allTime = newVaultApy(apys, now);
  return allTime !== undefined
    ? { apy: allTime, days: daysSinceStart(apys, now) }
    : bestWindowApy(apys);
};

/**
 * The APY the last 30 days' interest is read from (see interestOverPastDays):
 * the 30-day window, or the best window while it has none. Never a new vault's
 * all-time rate, so the headline leaving it at day 15 doesn't change what was
 * earned.
 */
export const pastThirtyDaysApy = (apys: APYs | undefined) =>
  apys?.thirtyDay || bestWindowApy(apys).apy;

/** The span an APY covers, for copy like "over the last …": "24 hours" or "7 days". */
export const apyPeriodText = (days: number) => (days === 1 ? '24 hours' : `${days} days`);

/**
 * An APY as a percentage, to one decimal. A positive rate one decimal would
 * round to "0.0%" gets two, or "<0.01%" below that, so it never reads as
 * nothing; a true 0 is still "0.0%".
 */
export const formatApyPercent = (apy: number) => {
  if (apy > 0 && apy < 0.005) return '<0.01%';
  if (apy > 0 && apy < 0.05) return `${apy.toFixed(2)}%`;
  return `${apy.toFixed(1)}%`;
};
