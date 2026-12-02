import { useQuery } from '@tanstack/react-query';
import { secondsToMilliseconds } from 'date-fns';

import { STOCK_VAULTS } from '@/constants/stockVaults';
import { fetchStockTokenPrices } from '@/lib/stockVaults';
import { type StockVaultType } from '@/lib/types';

export type StockQuote = {
  /** USD per stock token (AAPLc), which tracks the stock. */
  priceUsd: number;
  /**
   * Change since the previous close, in percent. Undefined until a source for the
   * previous close is wired in; the row then shows the price alone.
   */
  changePercent?: number;
};

export const STOCK_PRICES_QUERY_KEY = 'stockPrices';

/**
 * The live price of every stock the stock vaults take, keyed by vault type, for the
 * Stocks lists on Earn. A stock with no price is left out, never shown at $0.
 */
export const useStockPrices = () =>
  useQuery({
    queryKey: [STOCK_PRICES_QUERY_KEY],
    queryFn: async (): Promise<Partial<Record<StockVaultType, StockQuote>>> => {
      const prices = await fetchStockTokenPrices(STOCK_VAULTS);
      return Object.fromEntries(
        Object.entries(prices).map(([type, priceUsd]) => [type, { priceUsd }]),
      ) as Partial<Record<StockVaultType, StockQuote>>;
    },
    staleTime: secondsToMilliseconds(30),
    refetchInterval: secondsToMilliseconds(60),
  });
