import { type StockTicker } from '@/constants/stockVaults';
import { type AssetPath, getAsset } from '@/lib/assets';

/**
 * Each stock's company logo, bundled with the app (from CoinGecko's Coinbase
 * Tokenized Stock listings) so no logo is loaded from an outside host.
 */
export const STOCK_LOGOS: Record<StockTicker, AssetPath> = {
  AAPL: 'images/stocks/aaplc.png',
  NVDA: 'images/stocks/nvdac.png',
  AMZN: 'images/stocks/amznc.png',
  MSFT: 'images/stocks/msftc.png',
  META: 'images/stocks/metac.png',
  TSLA: 'images/stocks/tslac.png',
  GOOGL: 'images/stocks/googlc.png',
  SPCX: 'images/stocks/spcxc.png',
  ANT: 'images/stocks/antc.png',
};

/** A ticker's bundled logo, or undefined for a ticker without one. */
export const stockLogo = (ticker: string) =>
  ticker in STOCK_LOGOS ? getAsset(STOCK_LOGOS[ticker as StockTicker]) : undefined;
