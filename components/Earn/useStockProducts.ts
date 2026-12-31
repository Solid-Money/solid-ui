import { base } from 'viem/chains';

import {
  getStockVaultByStockAddress,
  isStockVaultType,
  STOCK_VAULTS,
  type StockVault,
} from '@/constants/stockVaults';
import { useMaxAPYs } from '@/hooks/useAnalytics';
import { usePortfolio } from '@/hooks/usePortfolio';
import { isVaultOffered, useStockVaultsAccess } from '@/hooks/useStockVaultsAccess';
import { useWalletTokens } from '@/hooks/useWalletTokens';

import { resolveVaultApy, yieldHoldings } from './earnPortfolio';
import { type EarnProduct } from './EarnView';

/** A stock token (AAPLc) and how much of it sits in the wallet, outside any vault: 0n for none. */
export type HeldStockToken = {
  stock: StockVault;
  /** Raw balance, in the token's own decimals. */
  balance: bigint;
  decimals: number;
};

/** Stock tokens in the wallet, including holdings whose yield is unavailable. */
export const useStockTokens = (isEnabled: boolean): HeldStockToken[] => {
  const { tokens } = useWalletTokens();
  const held = new Map<StockVault['type'], HeldStockToken>();
  for (const token of tokens ?? []) {
    if (token.chainId !== base.id) continue;
    const stock = getStockVaultByStockAddress(token.contractAddress);
    if (!stock) continue;
    let balance = 0n;
    try {
      balance = BigInt(token.balance || '0');
    } catch {
      // A malformed balance reads as none.
    }
    if (balance > 0n) held.set(stock.type, { stock, balance, decimals: token.contractDecimals });
  }
  return STOCK_VAULTS.filter(
    stock => isVaultOffered(stock.type, isEnabled) || held.has(stock.type),
  ).map(
    stock => held.get(stock.type) ?? { stock, balance: 0n, decimals: stock.stockToken.decimals },
  );
};

/**
 * What the Stocks page lists, apart: each stock token (AAPLc) with what the wallet holds
 * of it, and each stock yield (soAAPL…) as an Earn product. Both cover the stocks offered
 * to the user and any they hold.
 */
export const useStockProducts = () => {
  const portfolio = usePortfolio();
  const rates = useMaxAPYs();
  const { isEnabled } = useStockVaultsAccess();
  const stockTokens = useStockTokens(isEnabled);

  const products: EarnProduct[] = yieldHoldings(portfolio.earnAssets, portfolio.cashAssets)
    .filter(
      holding =>
        isStockVaultType(holding.type) &&
        (isVaultOffered(holding.type, isEnabled) ||
          holding.shareAmount > 0 ||
          (holding.valueUsd ?? 0) > 0),
    )
    .map(holding => ({
      type: holding.type,
      valueUsd: holding.valueUsd,
      shareAmount: holding.shareAmount,
      underlyingAmount: holding.underlyingAmount,
      apy: resolveVaultApy(holding.type, rates[holding.type].maxAPY),
      isApyLoading: rates[holding.type].isAPYsLoading,
    }));

  return { products, stockTokens, isLoading: portfolio.isLoading };
};
