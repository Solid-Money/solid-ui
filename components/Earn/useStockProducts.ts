import { formatUnits, parseUnits } from 'viem';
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
export type HeldStockToken = {
  stock: StockVault;
  /** Raw balance, in the token's own decimals. */
  balance: bigint;
  decimals: number;
};

/** Decimals a USD price is carried at for {@link stockTokenValueUsd}. */
const PRICE_DECIMALS = 8;

/** A held stock token's balance for display: `0.5`. */
export const stockTokenAmount = ({ balance, decimals }: HeldStockToken) =>
  Number(formatUnits(balance, decimals));

/**
 * A held stock token's USD value, worked out in fixed point (balance × price at 8
 * decimals) and only then turned into a number for display. Undefined with no price.
 */
export const stockTokenValueUsd = (
  { balance, decimals }: HeldStockToken,
  priceUsd: number | undefined,
) => {
  if (priceUsd === undefined || !Number.isFinite(priceUsd) || priceUsd <= 0) return undefined;
  const price = parseUnits(priceUsd.toFixed(PRICE_DECIMALS), PRICE_DECIMALS);
  return Number(formatUnits(balance * price, decimals + PRICE_DECIMALS));
};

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
    const balance = BigInt(token.balance);
    if (balance > 0n) stockTokens.push({ stock, balance, decimals: token.contractDecimals });
  }

  return { products, stockTokens, isLoading: portfolio.isLoading };
};
