import { getStockVaultByTicker, type StockTicker } from '@/constants/stockVaults';

/**
 * The icon key a card row gives a stock (`stock-AAPL`, the Coinbase token AAPLc) or its Stock
 * Yield share (`stockYield-AAPL`, soAAPL). Drawn by `StockTickerIcon`: the company logo for the
 * stock, the ticker for the share, as `getTokenIcon` draws them everywhere else.
 */
export type StockAssetIcon = `stock-${StockTicker}` | `stockYield-${StockTicker}`;

export const stockAssetIcon = (ticker: StockTicker, share: boolean): StockAssetIcon =>
  share ? `stockYield-${ticker}` : `stock-${ticker}`;

export const isStockAssetIcon = (icon: string): icon is StockAssetIcon =>
  stockOfIcon(icon) !== undefined;

/** The ticker a stock icon draws, and whether it is the stock (logo) rather than its share. */
export const stockOfIcon = (
  icon: string,
): { ticker: StockTicker; isStock: boolean } | undefined => {
  const [kind, ticker] = icon.split('-');
  if (kind !== 'stock' && kind !== 'stockYield') return undefined;
  const vault = getStockVaultByTicker(ticker);
  return vault ? { ticker: vault.ticker, isStock: kind === 'stock' } : undefined;
};
