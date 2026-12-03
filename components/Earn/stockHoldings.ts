import { formatUnits, parseUnits } from 'viem';

import { type StockVault } from '@/constants/stockVaults';

import { type EarnProduct } from './EarnView';
import { type HeldStockToken } from './useStockProducts';

/** A token amount read as a number (the yield's redemption) in raw units; 0n when unreadable. */
const toRaw = (amount: number, decimals: number): bigint => {
  if (!Number.isFinite(amount) || amount <= 0) return 0n;
  try {
    return parseUnits(amount.toFixed(decimals), decimals);
  } catch {
    return 0n;
  }
};

/**
 * What the user holds of a stock, wallet and yield together, in stock units and dollars:
 * undefined for none. The two are added in raw units, at the token's decimals; only the
 * result is a number, for display. Yield shares whose redemption isn't read yet count one
 * stock token each, the least a share redeems for (the rate starts at one and only grows).
 */
export const stockPosition = (
  stock: StockVault,
  token: HeldStockToken | undefined,
  product: EarnProduct | undefined,
  priceUsd: number | undefined,
): { units: number; valueUsd: number | undefined } | undefined => {
  const decimals = token?.decimals ?? stock.stockToken.decimals;
  const walletRaw = token && token.balance > 0n ? token.balance : 0n;
  const yieldHeld =
    product !== undefined && (product.shareAmount > 0 || (product.valueUsd ?? 0) > 0);
  if (walletRaw === 0n && !yieldHeld) return undefined;
  const yieldRaw = yieldHeld
    ? toRaw(product.underlyingAmount ?? product.shareAmount, decimals)
    : 0n;
  const price =
    priceUsd !== undefined && Number.isFinite(priceUsd) && priceUsd > 0 ? priceUsd : undefined;
  const at = (raw: bigint) =>
    price === undefined ? undefined : Number(formatUnits(raw, decimals)) * price;
  const walletValue = walletRaw > 0n ? at(walletRaw) : 0;
  // The yield's own valuation first; else what it redeems for, at the stock's price.
  const yieldValue = yieldHeld ? (product.valueUsd ?? at(yieldRaw)) : 0;
  return {
    units: Number(formatUnits(walletRaw + yieldRaw, decimals)),
    valueUsd:
      walletValue === undefined || yieldValue === undefined ? undefined : walletValue + yieldValue,
  };
};
