import { useQuery } from '@tanstack/react-query';

import {
  NATIVE_PRICE_REFRESH_MS,
  PriceUnavailableError,
  type SourcedPrice,
} from '@/hooks/useNativePriceUsd';
import { fetchCoinPricesById, fetchTokenPriceUsd } from '@/lib/api';

/**
 * The BTC price in USD, for soBTC's dollar figures: Alchemy by symbol first, then CoinGecko
 * through the backend's shared cache, as for the native-token prices. soBTC's WBTC (on Ethereum
 * and on Base) is valued at it 1:1. Resolves to a positive price or throws (see
 * {@link PriceUnavailableError}).
 */
export const fetchBtcPriceUsd = async (): Promise<string> => (await fetchBtcPrice()).price;

/** The same lookup, also saying when the price is CoinGecko's (see `fetchNativePrice`). */
export const fetchBtcPrice = async (): Promise<SourcedPrice> => {
  try {
    const price = await fetchTokenPriceUsd('BTC');
    if (price != null && Number(price) > 0) return { price };
  } catch {
    // fall through to CoinGecko
  }
  const usd = (await fetchCoinPricesById(['bitcoin'])).bitcoin;
  if (usd != null && usd > 0) return { price: String(usd), source: 'coingecko' };
  throw new PriceUnavailableError('BTC');
};

export const useBtcPriceQuery = (enabled = true) =>
  useQuery({
    queryKey: ['btcPriceUsd'],
    queryFn: fetchBtcPriceUsd,
    enabled,
    staleTime: NATIVE_PRICE_REFRESH_MS,
    refetchInterval: NATIVE_PRICE_REFRESH_MS,
  });

/** The BTC price as a number: 0 while disabled or unavailable. */
export const useBtcPriceUsd = (enabled = true): number => {
  const { data } = useBtcPriceQuery(enabled);
  return enabled ? Number(data) || 0 : 0;
};
