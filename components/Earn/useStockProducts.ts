import { formatUnits } from 'viem';
import { base } from 'viem/chains';

import {
  getStockVaultByStockAddress,
  isStockVaultType,
  type StockVault,
} from '@/constants/stockVaults';
import { useMaxAPYs } from '@/hooks/useAnalytics';
import { usePortfolio } from '@/hooks/usePortfolio';
import { isVaultOffered, useStockVaultsAccess } from '@/hooks/useStockVaultsAccess';
import { useWalletTokens } from '@/hooks/useWalletTokens';

import { resolveVaultApy, yieldHoldings } from './earnPortfolio';
import { type EarnProduct } from './EarnView';

/** Stock tokens (AAPLc) sitting in the wallet, outside any vault. */
export type HeldStockToken = { stock: StockVault; amount: number };

/**
 * What the Stocks page lists: each stock yield (soAAPL…) as an Earn product — offered
 * ones, and any the user holds — and the bare stock tokens in the wallet, apart.
 */
export const useStockProducts = () => {
  const portfolio = usePortfolio();
  const rates = useMaxAPYs();
  const { isEnabled } = useStockVaultsAccess();
  const { tokens } = useWalletTokens();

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

  const stockTokens: HeldStockToken[] = [];
  for (const token of tokens ?? []) {
    if (token.chainId !== base.id) continue;
    const stock = getStockVaultByStockAddress(token.contractAddress);
    if (!stock) continue;
    const amount = Number(formatUnits(BigInt(token.balance), token.contractDecimals));
    if (amount > 0) stockTokens.push({ stock, amount });
  }

  return { products, stockTokens, isLoading: portfolio.isLoading };
};
