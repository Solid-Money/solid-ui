import { useQuery } from '@tanstack/react-query';

import { NATIVE_COINGECKO_TOKENS, NATIVE_TOKENS } from '@/constants/tokens';
import { fetchCoinPricesById, fetchTokenPriceUsd } from '@/lib/api';
import { type PriceSource } from '@/lib/types';

/**
 * How often native-token prices refresh. The lookups behind them are cached for
 * a minute, in the app and by the backend's shared cache, so polling any faster
 * than that only re-reads the same cached number.
 */
export const NATIVE_PRICE_REFRESH_MS = 60_000;

/**
 * No price source answered for an asset.
 *
 * Thrown rather than returned as `undefined`: React Query refuses an `undefined` result as an
 * error of its own ("data is undefined") *without* retrying it, so one missed lookup used to leave
 * a vault unvalued until the next poll a minute later. A thrown error is retried (the client's
 * default `retry`), and a query that already has a price keeps showing it while it retries.
 */
export class PriceUnavailableError extends Error {
  constructor(readonly asset: string) {
    super(`No USD price for ${asset}`);
    this.name = 'PriceUnavailableError';
  }
}

/**
 * Native-token USD price fetcher for a chain (Alchemy first, then CoinGecko
 * through the backend's shared cache). Shared by useTotalSavingsUSD (FUSE + ETH
 * terms) and the per-vault savings card. Resolves to a positive price or throws.
 */
export const makeNativePriceFetcher = (chainId: number) => async (): Promise<string> =>
  (await fetchNativePrice(chainId)).price;

/** A price and, when it is CoinGecko's, the source to attribute it to. */
export type SourcedPrice = { price: string; source?: PriceSource };

/**
 * The same lookup as {@link makeNativePriceFetcher}, also saying when the price is
 * CoinGecko's, for the screens that must show CoinGecko's attribution next to it.
 */
export const fetchNativePrice = async (chainId: number): Promise<SourcedPrice> => {
  const symbol = NATIVE_TOKENS[chainId];
  try {
    const price = await fetchTokenPriceUsd(symbol);
    if (price != null && Number(price) > 0) return { price };
  } catch {
    // fall through to CoinGecko
  }

  const coinId = NATIVE_COINGECKO_TOKENS[chainId];
  if (coinId) {
    const usd = (await fetchCoinPricesById([coinId]))[coinId];
    if (usd != null && usd > 0) return { price: String(usd), source: 'coingecko' };
  }
  throw new PriceUnavailableError(symbol ?? `chain ${chainId}`);
};

/**
 * Query for a chain's native-token USD price. `queryKey` is shared by every
 * caller for the same chain ('fusePriceUsd' / 'ethPriceUsd'), so they all read
 * one cached request.
 */
export const useNativePriceQuery = (chainId: number, queryKey: string, enabled: boolean) =>
  useQuery({
    queryKey: [queryKey],
    queryFn: makeNativePriceFetcher(chainId),
    enabled,
    staleTime: NATIVE_PRICE_REFRESH_MS,
    refetchInterval: NATIVE_PRICE_REFRESH_MS,
  });

/** USD price of a chain's native token as a number (0 when disabled/unavailable). */
export const useNativePriceUsd = (chainId: number, queryKey: string, enabled: boolean): number => {
  const { data } = useNativePriceQuery(chainId, queryKey, enabled);
  return enabled ? Number(data) || 0 : 0;
};
