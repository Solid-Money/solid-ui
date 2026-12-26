import { Platform } from 'react-native';
import { Href } from 'expo-router';

import { path, stockPagePath } from '@/constants/path';
import { byStockVaultType, getStockVault, STOCK_VAULT_TYPES } from '@/constants/stockVaults';
import { VAULTS } from '@/constants/vaults';
import { isSoBtcConfigured } from '@/lib/soBtc';
import { Vault, VaultType } from '@/lib/types';
import { getVaultCurrencySymbol, type UsdVaultType } from '@/lib/vaultCurrency';

/**
 * Earn's USD-valued products in the order the app lists them: dollars first, then the
 * stock vaults. BTC Yield is listed only in a build with both soBTC deployments. EUR
 * Yield (soEURC) is held in euros and listed apart from every dollar total (see
 * EarnScreen for where its row goes).
 */
export const YIELD_PRODUCT_ORDER: readonly UsdVaultType[] = [
  VaultType.USDC,
  VaultType.ETH,
  ...(isSoBtcConfigured ? [VaultType.BTC as const] : []),
  VaultType.FUSE,
  ...STOCK_VAULT_TYPES,
];

export const yieldVault = (type: VaultType): Vault =>
  VAULTS.find(vault => vault.type === type) ?? VAULTS[0];

/** "USD Yield", "ETH Yield", "FUSE Yield", "EUR Yield", "AAPL Yield". The share token is never the product's name. */
export const yieldProductName = (type: VaultType) => yieldVault(type).vaultName ?? type;

/** What a user puts in, for a product they have not funded yet. */
export const YIELD_DEPOSIT_ASSETS: Record<VaultType, string> = {
  [VaultType.USDC]: 'USDC, USDT',
  [VaultType.ETH]: 'ETH',
  [VaultType.FUSE]: 'FUSE',
  [VaultType.EUR]: 'EURC',
  [VaultType.BTC]: 'WBTC',
  ...byStockVaultType(stock => stock.stockToken.symbol),
};

/** What the deposit is worth in, for the no-funds headline: "On your dollars." */
export const YIELD_ASSET_NOUN: Record<VaultType, string> = {
  [VaultType.USDC]: 'dollars',
  [VaultType.ETH]: 'ETH',
  [VaultType.FUSE]: 'FUSE',
  [VaultType.EUR]: 'euros',
  [VaultType.BTC]: 'bitcoin',
  ...byStockVaultType(stock => `${stock.ticker} shares`),
};

/** The dedicated yield page, where withdrawals and other yield actions live. */
export const yieldManagementPath = (type: VaultType): Href => ({
  pathname: '/savings',
  params: { vault: type },
});

/**
 * Where a product opens: its savings page, or for a stock vault the stock's own page,
 * which holds the stock token and its yield together (Figma 32604:1123).
 */
export const openYieldProduct = (type: VaultType): Href => {
  const stock = getStockVault(type);
  return stock ? stockPagePath(stock.ticker) : yieldManagementPath(type);
};

/** Keep Earn beneath BTC Yield on the iOS stack so the native swipe can pop it. */
export const earnYieldProductPath = (type: VaultType): Href =>
  Platform.OS === 'ios' && type === VaultType.BTC ? path.EARN_BTC_YIELD : openYieldProduct(type);

/** The share token's exchange rate, in what the product is worth in. */
export const formatShareRate = (type: VaultType, rate: number | undefined) => {
  if (rate === undefined || !Number.isFinite(rate) || rate <= 0) return undefined;
  const token = yieldVault(type).vaultToken;
  if (type === VaultType.USDC) return `1 ${token} = $${rate.toFixed(4)}`;
  // BTC shows eight places: four would hide a year's yield on a rate near 1.
  if (type === VaultType.BTC) return `1 ${token} = ${rate.toFixed(8)} BTC`;
  const underlying =
    getStockVault(type)?.stockToken.symbol ??
    (type === VaultType.ETH ? 'ETH' : type === VaultType.EUR ? 'EURC' : 'FUSE');
  return `1 ${token} = ${rate.toFixed(4)} ${underlying}`;
};

/**
 * A product's amount in its own currency, always to the cent ("$0.10", never "$0.1"),
 * "<$0.01" for dust, "—" when unknown — euros ("€0.10") for EUR Yield, dollars otherwise.
 * The shared balance formatter drops trailing zeros under a dollar, which reads wrong next to
 * interest figures that are routinely a few cents.
 */
export const formatYieldAmount = (value: number | undefined, type: VaultType) => {
  if (value === undefined || !Number.isFinite(value)) return '—';
  const symbol = getVaultCurrencySymbol(type);
  const abs = Math.abs(value);
  if (abs > 0 && abs < 0.01) return `${value < 0 ? '−' : ''}<${symbol}0.01`;
  return `${value < 0 ? '−' : ''}${symbol}${abs.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

/** {@link formatYieldAmount} in dollars, for every figure that is a USD one. */
export const formatYieldUsd = (value: number | undefined) =>
  formatYieldAmount(value, VaultType.USDC);
