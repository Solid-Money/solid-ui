import { formatUnits } from 'viem';

import { formatGiftMoneyShort } from './format';

import type { GiftConfig, GiftCurrency, GiftToken } from './types';

/** What one gift can hold, in the currency of its token. */
export type GiftLimits = { currency: GiftCurrency; min: number; max: number; left: number };

/**
 * The limits for a gift of `token`. They are set in dollars; for a euro token
 * they are turned into whole euros on the safe side, so a gift this lets
 * through can't be over (or under) them once it is valued in dollars.
 */
export const giftLimits = (
  config: Pick<GiftConfig, 'minPacketUsd' | 'maxPacketUsd' | 'remainingTodayUsd'>,
  token: Pick<GiftToken, 'currency' | 'price' | 'usdPrice'>,
): GiftLimits => {
  const { minPacketUsd, maxPacketUsd, remainingTodayUsd } = config;
  const { currency, price, usdPrice } = token;
  if (currency === 'USD') {
    return { currency, min: minPacketUsd, max: maxPacketUsd, left: remainingTodayUsd };
  }
  const usdPerUnit = usdPrice / price;
  return {
    currency,
    min: Math.ceil(minPacketUsd / usdPerUnit),
    max: Math.floor(maxPacketUsd / usdPerUnit),
    left: Math.floor(remainingTodayUsd / usdPerUnit),
  };
};

/** Why this amount can't be sent, for the line under it; null when it can. */
export const giftAmountProblem = (
  amount: number,
  { currency, min, max, left }: GiftLimits,
): string | null => {
  if (amount < min) return `The smallest gift is ${formatGiftMoneyShort(min, currency)}`;
  if (amount > max) {
    return `The most you can put in one gift is ${formatGiftMoneyShort(max, currency)}`;
  }
  if (amount > left) {
    return left > 0
      ? `You have ${formatGiftMoneyShort(left, currency)} left to send today`
      : 'You’ve reached today’s limit. You can send more tomorrow.';
  }
  return null;
};

/** `amount`, in the token's currency, as its smallest units, rounded down. */
export const giftUnits = (amount: number, token: Pick<GiftToken, 'decimals' | 'price'>): bigint => {
  if (!(amount > 0) || !(token.price > 0)) return 0n;
  // Whole cents over the price in millionths: no floating point in the result.
  const cents = BigInt(Math.round(amount * 100));
  const price = BigInt(Math.round(token.price * 1e6));
  return (cents * 10n ** BigInt(token.decimals + 4)) / price;
};

/** What `units` of the token are worth in its currency, rounded down to the cent. */
export const giftWorth = (units: bigint, token: Pick<GiftToken, 'decimals' | 'price'>): number => {
  const price = BigInt(Math.round(token.price * 1e6));
  return Number((units * price) / 10n ** BigInt(token.decimals + 4)) / 100;
};

/** `amount`, in the token's currency, in dollars to the nearest cent. */
export const giftAmountUsd = (
  amount: number,
  token: Pick<GiftToken, 'price' | 'usdPrice'>,
): number => Math.round((amount * token.usdPrice * 100) / token.price) / 100;

/** `25.00 USDC` · `23.56 soUSD`: units as sent, cut (not rounded) to two decimals. */
export const giftTokenAmount = (
  units: bigint,
  token: Pick<GiftToken, 'decimals' | 'symbol'>,
): string => {
  const [whole, fraction = ''] = formatUnits(units, token.decimals).split('.');
  return `${whole}.${fraction.slice(0, 2).padEnd(2, '0')} ${token.symbol}`;
};

/** Whether a gift of `usd` can earn the sender's friend the bonus. */
export const giftEarnsBonus = (usd: number, bonus: GiftConfig['bonus']): boolean =>
  bonus.enabled && bonus.bonusUsd > 0 && usd >= bonus.minPacketUsd;
