import { formatUnits } from 'viem';

import { type EarnProduct } from './EarnView';
import { type HeldStockToken } from './useStockProducts';

/**
 * What the user holds of a stock, wallet and yield together, in stock units and dollars:
 * undefined for none. Yield shares whose redemption isn't read yet count one stock token
 * each, the least a share redeems for (the rate starts at one and only grows).
 */
export const stockPosition = (
  token: HeldStockToken | undefined,
  product: EarnProduct | undefined,
  priceUsd: number | undefined,
): { units: number; valueUsd: number | undefined } | undefined => {
  const inWallet =
    token && token.balance > 0n ? Number(formatUnits(token.balance, token.decimals)) : 0;
  const yieldHeld =
    product !== undefined && (product.shareAmount > 0 || (product.valueUsd ?? 0) > 0);
  if (inWallet <= 0 && !yieldHeld) return undefined;
  const inYield = yieldHeld ? (product.underlyingAmount ?? product.shareAmount) : 0;
  const price =
    priceUsd !== undefined && Number.isFinite(priceUsd) && priceUsd > 0 ? priceUsd : undefined;
  const at = (units: number) => (price === undefined ? undefined : units * price);
  const walletValue = inWallet > 0 ? at(inWallet) : 0;
  // The yield's own valuation first; else what it redeems for, at the stock's price.
  const yieldValue = yieldHeld ? (product.valueUsd ?? at(inYield)) : 0;
  return {
    units: inWallet + inYield,
    valueUsd:
      walletValue === undefined || yieldValue === undefined ? undefined : walletValue + yieldValue,
  };
};
