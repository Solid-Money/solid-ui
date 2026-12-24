import type { PointsProgramBalanceRates, PointsProgramView } from '@/lib/types';

/**
 * The points program as the rewards API answers it, checked before use.
 *
 * Network data is untrusted: a reply missing a part the screens read (the
 * Season 1 rates, the bonuses, a rate) would otherwise throw while rendering.
 * A malformed reply is refused here instead, so the query fails and callers
 * fall back to the Season 1 copy they show without a program.
 */

const BALANCE_KEYS: readonly (keyof PointsProgramBalanceRates)[] = [
  'usd',
  'eur',
  'btc',
  'eth',
  'fuse',
  'lockedFuse',
  'creditBorrowed',
  'idleCardBalance',
];

/** Rates a backend sends only once it reads them; a number when present. */
const LATER_BALANCE_KEYS: readonly (keyof PointsProgramBalanceRates)[] = [
  'stocksVault',
  'stocksWallet',
];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const isDateOrNull = (value: unknown) => value === null || typeof value === 'string';

const numbers = (value: unknown, keys: readonly string[]) =>
  isRecord(value) && keys.every(key => isNumber(value[key]));

const numbersIfAny = (value: unknown, keys: readonly string[]) =>
  isRecord(value) && keys.every(key => value[key] === undefined || isNumber(value[key]));

const isSeason = (value: unknown) =>
  value === null ||
  (isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    isDateOrNull(value.startAt) &&
    isDateOrNull(value.endAt));

const isRates = (value: unknown) =>
  numbers(value, [
    'cardSpendPerUsd',
    'cardSpendFuseCashbackPerUsd',
    'swapPerUsd',
    'swapDailyCapUsd',
    'aiApiPerUsd',
    'membershipPerUsd',
  ]) &&
  numbers((value as Record<string, unknown>).balances, BALANCE_KEYS) &&
  numbersIfAny((value as Record<string, unknown>).balances, LATER_BALANCE_KEYS);

const isReferral = (value: unknown) =>
  isRecord(value) &&
  typeof value.recurringEnabled === 'boolean' &&
  typeof value.boostEnabled === 'boolean' &&
  numbers(value, ['recurringShare', 'boostShare', 'boostWindowDays']);

const isBonus = (value: unknown) =>
  isRecord(value) &&
  typeof value.key === 'string' &&
  isNumber(value.points) &&
  typeof value.earned === 'boolean';

/** The reply as a {@link PointsProgramView}; throws when it is not one. */
export function parsePointsProgramView(value: unknown): PointsProgramView {
  const valid =
    isRecord(value) &&
    typeof value.live === 'boolean' &&
    typeof value.scheduled === 'boolean' &&
    isSeason(value.season) &&
    isRates(value.rates) &&
    numbers(value.legacy, [
      'cardSpendPerUsd',
      'swapPerUsd',
      'holdingPerUsdPerHour',
      'cardBalancePerUsdPerHour',
    ]) &&
    numbers(value.multipliers, ['prime', 'ultra']) &&
    (value.myTier === 1 || value.myTier === 2 || value.myTier === 3) &&
    isNumber(value.myMultiplier) &&
    isReferral(value.referral) &&
    Array.isArray(value.bonuses) &&
    value.bonuses.every(isBonus) &&
    isNumber(value.seasonPoints) &&
    isNumber(value.totalPoints);
  if (!valid) throw new Error('Malformed points program response');
  return value as unknown as PointsProgramView;
}
