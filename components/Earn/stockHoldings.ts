import { formatUnits, parseUnits } from 'viem';

import { type StockVault } from '@/constants/stockVaults';

import { type EarnProduct } from './EarnView';
import { type HeldStockToken } from './useStockProducts';

/** Dollars are valued in fixed point at this many decimals, and become a number once, at the end. */
const USD_DECIMALS = 8;

/** An amount read as a number (the yield's redemption, a price) in raw units; 0n when unreadable. */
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
 * undefined for none. Amounts and dollars are added in fixed point (the token's decimals,
 * and USD_DECIMALS); only the results become numbers, for display. Yield shares whose
 * redemption isn't read yet count one stock token each, the least a share redeems for
 * (the rate starts at one and only grows).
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
  const priceRaw =
    priceUsd !== undefined && Number.isFinite(priceUsd) && priceUsd > 0
      ? toRaw(priceUsd, USD_DECIMALS)
      : 0n;
  // Units times price, in USD_DECIMALS: undefined without a price.
  const at = (raw: bigint) =>
    priceRaw > 0n ? (raw * priceRaw) / 10n ** BigInt(decimals) : undefined;
  const walletValue = walletRaw > 0n ? at(walletRaw) : 0n;
  // The yield's own valuation first; else what it redeems for, at the stock's price. Held
  // shares valued at 0 are a value not read (the portfolio sums only what it knows), never $0.
  const ownValue = yieldHeld ? product.valueUsd : undefined;
  const yieldValue = !yieldHeld
    ? 0n
    : ownValue !== undefined && ownValue > 0
      ? toRaw(ownValue, USD_DECIMALS)
      : at(yieldRaw);
  return {
    units: Number(formatUnits(walletRaw + yieldRaw, decimals)),
    valueUsd:
      walletValue === undefined || yieldValue === undefined
        ? undefined
        : Number(formatUnits(walletValue + yieldValue, USD_DECIMALS)),
  };
};
