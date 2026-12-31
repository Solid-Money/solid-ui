import { type TokenBalance } from '@/lib/types';

type PricedToken = Pick<TokenBalance, 'quoteRate' | 'priceSource'>;

/**
 * Whether any of `tokens` is shown at a CoinGecko price, which is when the screen
 * listing them owes CoinGecko's attribution. Most tokens are priced by Alchemy and
 * owe none; a token with no price shows none to attribute.
 */
export const hasCoinGeckoPrice = (tokens: readonly (PricedToken | undefined)[]): boolean =>
  tokens.some(token => token?.priceSource === 'coingecko' && !!token.quoteRate);
