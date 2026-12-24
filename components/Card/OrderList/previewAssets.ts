import { STOCK_VAULTS, type StockTicker } from '@/constants/stockVaults';

import type { SpendAssetKey, StockSpendAssetKey } from '@/lib/utils/spendOrder';

/** Each stock's brand colour; its Stock Yield share is drawn paler, as BTC and ETH Yield are. */
const STOCK_COLOR: Record<StockTicker, string> = {
  AAPL: '#A2AAAD',
  NVDA: '#76B900',
  AMZN: '#FF9900',
  MSFT: '#00A4EF',
  META: '#0866FF',
  TSLA: '#E82127',
  GOOGL: '#4285F4',
  SPCX: '#8E9AAF',
  ANT: '#D97757',
};

/** `hex` halfway to white. */
const paler = (hex: string): string =>
  `#${[1, 3, 5]
    .map(at => Math.round((parseInt(hex.slice(at, at + 2), 16) + 255) / 2))
    .map(channel => channel.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`;

/** Every stock key's entry, built per stock: `stock` for the token, `share` for its yield. */
const byStockKey = <T>(
  stock: (ticker: StockTicker, displayName: string) => T,
  share: (ticker: StockTicker) => T,
): Record<StockSpendAssetKey, T> =>
  Object.fromEntries(
    STOCK_VAULTS.flatMap(({ ticker, displayName }) => [
      [ticker, stock(ticker, displayName)],
      [`${ticker}_YIELD`, share(ticker)],
    ]),
  ) as Record<StockSpendAssetKey, T>;

/**
 * How each asset reads in an order screen's preview: its name in the breakdown and its colour in
 * the bar. Shared by the Spend order and Collateral order previews, whose keys are the same
 * (collateral keys are a subset of the spend keys).
 */
export const PREVIEW_ASSET_LABEL: Record<SpendAssetKey, string> = {
  USDC: 'USDC',
  USDT: 'USDT',
  USD_YIELD: 'USD Yield',
  EURC: 'EURC',
  EUR_YIELD: 'EUR Yield',
  BTC: 'Bitcoin',
  BTC_YIELD: 'BTC Yield',
  WBTC: 'Wrapped Bitcoin',
  ETH: 'Ethereum',
  ETH_YIELD: 'ETH Yield',
  SOL: 'Solana',
  AAVE: 'Aave',
  ZEC: 'Zcash',
  ...byStockKey(
    (_ticker, displayName) => displayName,
    ticker => `${ticker} Yield`,
  ),
};

/** Figma 30971:15324: USDC, USDT and USD Yield are drawn; the rest follow their own brand colours. */
export const PREVIEW_ASSET_COLOR: Record<SpendAssetKey, string> = {
  USDC: '#2775CA',
  USDT: '#26A17B',
  USD_YIELD: '#94F27F',
  EURC: '#2775CA',
  EUR_YIELD: '#7FB2F2',
  BTC: '#F7931A',
  // Not drawn in Figma: Bitcoin's orange, paler for the yield share as EUR and ETH Yield are, and
  // deeper for the wrapped coin, so the three read apart in one bar.
  BTC_YIELD: '#FBC77A',
  WBTC: '#C4701A',
  ETH: '#8A92B2',
  ETH_YIELD: '#C3C9E0',
  SOL: '#9945FF',
  AAVE: '#B6509E',
  ZEC: '#F4B728',
  ...byStockKey(
    ticker => STOCK_COLOR[ticker],
    ticker => paler(STOCK_COLOR[ticker]),
  ),
};

/** Solid's yield shares: they keep earning while they back the card. */
export const PREVIEW_YIELD_KEYS: readonly SpendAssetKey[] = [
  'USD_YIELD',
  'EUR_YIELD',
  'ETH_YIELD',
  'BTC_YIELD',
  ...STOCK_VAULTS.map(({ ticker }): StockSpendAssetKey => `${ticker}_YIELD`),
];

/** The asset's name, or the key itself for one this build does not know. */
export const previewAssetLabel = (asset: string): string =>
  PREVIEW_ASSET_LABEL[asset as SpendAssetKey] ?? asset;

/** The asset's colour, or white for one this build does not know. */
export const previewAssetColor = (asset: string): string =>
  PREVIEW_ASSET_COLOR[asset as SpendAssetKey] ?? '#FFFFFF';

export const isPreviewYieldKey = (asset: string): boolean =>
  PREVIEW_YIELD_KEYS.includes(asset as SpendAssetKey);
