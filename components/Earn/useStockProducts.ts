import { formatUnits, parseUnits } from 'viem';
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
 * What the Stocks page lists, apart: each stock token (AAPLc) with what the wallet holds
 * of it, and each stock yield (soAAPL…) as an Earn product. Both cover the stocks offered
 * to the user and any they hold.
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
  const stockTokens: HeldStockToken[] = STOCK_VAULTS.filter(
    stock => isVaultOffered(stock.type, isEnabled) || held.has(stock.type),
  ).map(
    stock => held.get(stock.type) ?? { stock, balance: 0n, decimals: stock.stockToken.decimals },
  );

  return { products, stockTokens, isLoading: portfolio.isLoading };
};
