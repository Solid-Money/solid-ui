import { STOCK_LOGOS } from '@/constants/stockLogos';
import { type AssetPath, getAsset } from '@/lib/assets';

import type { CashbackAssetKey } from '@/lib/types/cashback-asset';

/**
 * Each cashback asset's coin (T-505), from the token and stock icons the app
 * already bundles. Stock logos are square: the picker clips every coin to a
 * circle.
 */
export const CASHBACK_ASSET_ICONS: Record<CashbackAssetKey, AssetPath> = {
  FUSE: 'images/fuse-4x.png',
  USD: 'images/spend-mode-token-usdc.svg',
  EUR: 'images/eurc.png',
  BTC: 'images/btc.png',
  ANT: STOCK_LOGOS.ANT,
  SPCX: STOCK_LOGOS.SPCX,
  AAPL: STOCK_LOGOS.AAPL,
  NVDA: STOCK_LOGOS.NVDA,
};

/** An asset's coin image source, or null for a key the app has no artwork for. */
export const cashbackAssetIcon = (key: string) =>
  key in CASHBACK_ASSET_ICONS ? getAsset(CASHBACK_ASSET_ICONS[key as CashbackAssetKey]) : null;
