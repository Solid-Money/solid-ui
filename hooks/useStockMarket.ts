import { useQuery } from '@tanstack/react-query';
import { minutesToMilliseconds, secondsToMilliseconds } from 'date-fns';

import { fetchStockChart, fetchStockMarkets, type StockChartRange } from '@/lib/api';

export const STOCK_MARKETS_QUERY_KEY = 'stockMarkets';

/**
 * Every stock token's market data, by ticker (`AAPL`): price, the last 24 hours'
 * change and volume. One backend call for all eight, served from its shared CoinGecko
 * cache (fresh every two minutes), so polling it costs CoinGecko nothing extra.
 */
export const useStockMarkets = () =>
  useQuery({
    queryKey: [STOCK_MARKETS_QUERY_KEY],
    queryFn: fetchStockMarkets,
    staleTime: secondsToMilliseconds(60),
    refetchInterval: secondsToMilliseconds(60),
    retry: 1,
  });

/** How long each range's points are kept before they are asked for again. */
const CHART_STALE_MS: Record<StockChartRange, number> = {
  '1D': minutesToMilliseconds(5),
  '1W': minutesToMilliseconds(15),
  '1M': minutesToMilliseconds(30),
  '3M': minutesToMilliseconds(60),
  '1Y': minutesToMilliseconds(6 * 60),
  ALL: minutesToMilliseconds(12 * 60),
};

/** A stock token's USD price over `range`, oldest point first. */
export const useStockChart = (ticker: string | undefined, range: StockChartRange) =>
  useQuery({
    queryKey: ['stockChart', ticker, range],
    queryFn: () => fetchStockChart(ticker!, range),
    enabled: !!ticker,
    staleTime: CHART_STALE_MS[range],
    // Switching ranges keeps the last line up while the next one loads.
    placeholderData: previous => previous,
    retry: 1,
  });
