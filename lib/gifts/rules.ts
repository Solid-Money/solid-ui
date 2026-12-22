import { formatUnits } from 'viem';

import { formatGiftUsdShort } from './format';

import type { GiftConfig, GiftToken } from './types';

/** Why this amount can't be sent, for the line under it; null when it can. */
export const giftAmountProblem = (
  usd: number,
  config: Pick<GiftConfig, 'minPacketUsd' | 'maxPacketUsd' | 'remainingTodayUsd'>,
): string | null => {
  if (usd < config.minPacketUsd) {
    return `The smallest gift is ${formatGiftUsdShort(config.minPacketUsd)}`;
  }
  if (usd > config.maxPacketUsd) {
    return `The most you can put in one gift is ${formatGiftUsdShort(config.maxPacketUsd)}`;
  }
  if (usd > config.remainingTodayUsd) {
    return config.remainingTodayUsd > 0
      ? `You have ${formatGiftUsdShort(config.remainingTodayUsd)} left to send today`
      : 'You’ve reached today’s limit. You can send more tomorrow.';
  }
  return null;
};

/** `usd` in the token's smallest unit, rounded down. */
export const giftUnits = (usd: number, token: Pick<GiftToken, 'decimals' | 'usdPrice'>): bigint => {
  if (!(usd > 0) || !(token.usdPrice > 0)) return 0n;
  // Whole cents over the price in millionths: no floating point in the result.
  const cents = BigInt(Math.round(usd * 100));
  const price = BigInt(Math.round(token.usdPrice * 1e6));
  return (cents * 10n ** BigInt(token.decimals + 4)) / price;
};

/** What `units` of the token are worth in USD, rounded down to the cent. */
export const giftWorthUsd = (
  units: bigint,
  token: Pick<GiftToken, 'decimals' | 'usdPrice'>,
): number => {
  const price = BigInt(Math.round(token.usdPrice * 1e6));
  return Number((units * price) / 10n ** BigInt(token.decimals + 4)) / 100;
};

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
