import { useQuery } from '@tanstack/react-query';
import { secondsToMilliseconds } from 'date-fns';

import { STOCK_VAULTS } from '@/constants/stockVaults';
import { useStockMarkets } from '@/hooks/useStockMarket';
import { fetchStockTokenPrices } from '@/lib/stockVaults';
import { type StockVaultType } from '@/lib/types';

export type StockQuote = {
  /** USD per stock token (AAPLc), which tracks the stock. */
  priceUsd: number;
  /** Change over the last 24 hours, in percent. Undefined while it can't be read. */
  changePercent?: number;
  /** The same change in dollars per share. */
  changeUsd?: number;
};

export const STOCK_PRICES_QUERY_KEY = 'stockPrices';

/**
 * Every stock's live quote, keyed by vault type: CoinGecko's market data (price and the
 * day's change) from the backend, and the stock token's Alchemy price, the one its
 * holdings are valued at, while that is missing. A stock with no price is left out,
 * never shown at $0.
 */
export const useStockPrices = () => {
  const markets = useStockMarkets();
  const alchemy = useQuery({
    queryKey: [STOCK_PRICES_QUERY_KEY],
    queryFn: () => fetchStockTokenPrices(STOCK_VAULTS),
    staleTime: secondsToMilliseconds(30),
    refetchInterval: secondsToMilliseconds(60),
  });

  const quotes: Partial<Record<StockVaultType, StockQuote>> = {};
  let hasCoinGeckoQuote = false;
  for (const stock of STOCK_VAULTS) {
    const market = markets.data?.[stock.ticker];
    const priceUsd = market?.priceUsd ?? alchemy.data?.[stock.type];
    if (!priceUsd) continue;
    if (market) hasCoinGeckoQuote = true;
    quotes[stock.type] = {
      priceUsd,
      changePercent: market?.change24hPercent ?? undefined,
      changeUsd: market?.change24hUsd ?? undefined,
    };
  }

  return {
    data: markets.data || alchemy.data ? quotes : undefined,
    /** Whether any quote is CoinGecko's, so the screen listing them owes its attribution. */
    hasCoinGeckoQuote,
    isLoading: markets.isLoading && alchemy.isLoading,
  };
};
