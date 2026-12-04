import { useMemo } from 'react';
import { Address } from 'viem';
import { fuse, mainnet } from 'viem/chains';

import { byStockVaultType } from '@/constants/stockVaults';
import { VAULTS } from '@/constants/vaults';
import { useBtcPriceQuery } from '@/hooks/useBtcPriceUsd';
import { useNativePriceQuery } from '@/hooks/useNativePriceUsd';
import { useStockVaultHoldings } from '@/hooks/useStockVaultHoldings';
import useUser from '@/hooks/useUser';
import { useVaultBalance } from '@/hooks/useVault';
import { useVaultExchangeRate } from '@/hooks/useVaultExchangeRate';
import { savingsUsdValue, SavingsValueGap, savingsValueGap } from '@/lib/portfolio';
import { VaultType } from '@/lib/types';

import type { UsdVaultType } from '@/lib/vaultCurrency';

// Looked up by type, never by position: VAULTS gains entries per build (soEURC is
// listed on QA/preview only), so an index would silently point at another vault.
const liveVault = (type: VaultType) =>
  VAULTS.find(vault => vault.type === type && !vault.isComingSoon);
const usdcVault = liveVault(VaultType.USDC) ?? VAULTS[0];
const fuseVault = liveVault(VaultType.FUSE);
const ethVault = liveVault(VaultType.ETH);
const eurVault = liveVault(VaultType.EUR);
// Listed only in a build with both soBTC deployments.
const btcVault = liveVault(VaultType.BTC);

/**
 * Total redeemable savings in USD across the USD-valued vaults: soUSD + soFUSE +
 * soETH + the stock vaults. USDC uses its soUSD→USD rate directly; FUSE and ETH
 * multiply their soToken→native rate by the native token's USD price, and each stock
 * vault its share→stock rate by the stock's USD price (see `useStockVaultHoldings`).
 *
 * soEURC is not in this hook's USD figures — it is held and shown in EUR. It is
 * reported on its own, in EUR, as `eurValue`, with its own loading and error flags;
 * `usePortfolio` adds its dollar value to the portfolio totals (see `lib/vaultCurrency.ts`).
 */
type SavingsValuesByVault = Record<UsdVaultType, number>;
export type ExactSavingsValuesByVault = Record<UsdVaultType, number | undefined>;
/** Why a vault in {@link ExactSavingsValuesByVault} is undefined; absent when it has a value. */
export type ExactSavingsGapsByVault = Partial<Record<UsdVaultType, SavingsValueGap>>;

export const useTotalSavingsUSD = (): {
  data: number | undefined;
  valuesByVault: SavingsValuesByVault | undefined;
  exactValuesByVault: ExactSavingsValuesByVault | undefined;
  /** For diagnostics only: which part of each unvalued vault is missing. */
  exactGapsByVault: ExactSavingsGapsByVault | undefined;
  /** soEURC redeemable value in EUR; 0 when this build lists no EUR vault. */
  eurValue: number | undefined;
  /** soEURC shares held; 0 when this build lists no EUR vault. */
  eurShares: number | undefined;
  /** EURC per soEURC share, when read; values shares held outside the wallet (credit escrow). */
  eurRate: number | undefined;
  isEurLoading: boolean;
  isEurError: boolean;
  /**
   * The soEURC rate read on its own, whatever the wallet holds: soEURC escrowed as credit
   * collateral needs it too, and `isEurLoading`/`isEurError` only cover it for wallet shares.
   */
  isEurRateLoading: boolean;
  isEurRateError: boolean;
  isLoading: boolean;
  isError: boolean;
} => {
  const { user } = useUser();
  const address = user?.safeAddress as Address;

  const {
    data: balanceUsdc,
    isLoading: isLoadingBalanceUsdc,
    isError: isErrorBalanceUsdc,
  } = useVaultBalance(address, usdcVault);
  const {
    data: balanceFuse,
    isLoading: isLoadingBalanceFuse,
    isError: isErrorBalanceFuse,
  } = useVaultBalance(address, fuseVault ?? usdcVault);
  const {
    data: balanceEth,
    isLoading: isLoadingBalanceEth,
    isError: isErrorBalanceEth,
  } = useVaultBalance(address, ethVault ?? usdcVault);
  const {
    data: balanceEur,
    isLoading: isLoadingBalanceEur,
    isError: isErrorBalanceEur,
  } = useVaultBalance(address, eurVault ?? usdcVault);
  const {
    data: balanceBtc,
    isLoading: isLoadingBalanceBtc,
    isError: isErrorBalanceBtc,
  } = useVaultBalance(address, btcVault ?? usdcVault);

  const {
    data: stockHoldings,
    isLoading: isLoadingStocks,
    isError: isErrorStocks,
  } = useStockVaultHoldings();

  const {
    data: exchangeRateUsdc,
    isLoading: isLoadingRateUsdc,
    isError: isErrorRateUsdc,
  } = useVaultExchangeRate(usdcVault.name);
  const {
    data: exchangeRateFuse,
    isLoading: isLoadingRateFuse,
    isError: isErrorRateFuse,
  } = useVaultExchangeRate(fuseVault?.name ?? usdcVault.name);
  const {
    data: exchangeRateEth,
    isLoading: isLoadingRateEth,
    isError: isErrorRateEth,
  } = useVaultExchangeRate(ethVault?.name ?? usdcVault.name);
  const {
    data: exchangeRateEur,
    isLoading: isLoadingRateEur,
    isError: isErrorRateEur,
  } = useVaultExchangeRate(eurVault?.name ?? usdcVault.name);

  const hasFuseBalance = !!fuseVault && (balanceFuse ?? 0) > 0;
  const hasEthBalance = !!ethVault && (balanceEth ?? 0) > 0;
  const hasEurBalance = !!eurVault && (balanceEur ?? 0) > 0;
  const hasBtcBalance = !!btcVault && (balanceBtc ?? 0) > 0;

  const {
    data: exchangeRateBtc,
    isLoading: isLoadingRateBtc,
    isError: isErrorRateBtc,
  } = useVaultExchangeRate(btcVault?.name ?? usdcVault.name, hasBtcBalance);
  const {
    data: btcPriceUsd,
    isLoading: isLoadingBtcPrice,
    isError: isErrorBtcPrice,
  } = useBtcPriceQuery(hasBtcBalance);

  const {
    data: fusePriceUsd,
    isLoading: isLoadingFusePrice,
    isError: isErrorFusePrice,
  } = useNativePriceQuery(fuse.id, 'fusePriceUsd', hasFuseBalance);
  const {
    data: ethPriceUsd,
    isLoading: isLoadingEthPrice,
    isError: isErrorEthPrice,
  } = useNativePriceQuery(mainnet.id, 'ethPriceUsd', hasEthBalance);

  const isLoading =
    isLoadingBalanceUsdc ||
    isLoadingBalanceFuse ||
    isLoadingBalanceEth ||
    (!!btcVault && isLoadingBalanceBtc) ||
    isLoadingStocks ||
    isLoadingRateUsdc ||
    (hasFuseBalance && (isLoadingRateFuse || isLoadingFusePrice)) ||
    (hasEthBalance && (isLoadingRateEth || isLoadingEthPrice)) ||
    (hasBtcBalance && (isLoadingRateBtc || isLoadingBtcPrice));

  // Lenient, as before: Savings, Earn and the savings card treat `undefined` as "still loading",
  // so a missing price must not hold them on a skeleton. A missing rate reads as 1:1 and a
  // missing native price as 0, exactly as these screens behaved before the Assets work.
  const valuesByVault = useMemo<SavingsValuesByVault | undefined>(() => {
    if (isLoading) return undefined;
    const fusePrice = hasFuseBalance ? Number(fusePriceUsd) || 0 : 0;
    const ethPrice = hasEthBalance ? Number(ethPriceUsd) || 0 : 0;
    const btcPrice = hasBtcBalance ? Number(btcPriceUsd) || 0 : 0;
    return {
      [VaultType.USDC]: (balanceUsdc ?? 0) * (exchangeRateUsdc ?? 1),
      [VaultType.FUSE]: hasFuseBalance
        ? (balanceFuse ?? 0) * (exchangeRateFuse ?? 1) * fusePrice
        : 0,
      [VaultType.ETH]: hasEthBalance ? (balanceEth ?? 0) * (exchangeRateEth ?? 1) * ethPrice : 0,
      [VaultType.BTC]: hasBtcBalance ? (balanceBtc ?? 0) * (exchangeRateBtc ?? 1) * btcPrice : 0,
      // A stock is never valued 1:1 or at a guessed price: unpriced reads as 0 here.
      ...byStockVaultType(stock => stockHoldings?.[stock.type]?.valueUsd ?? 0),
    };
  }, [
    isLoading,
    hasFuseBalance,
    hasEthBalance,
    hasBtcBalance,
    balanceUsdc,
    balanceFuse,
    balanceEth,
    balanceBtc,
    exchangeRateUsdc,
    exchangeRateFuse,
    exchangeRateEth,
    exchangeRateBtc,
    fusePriceUsd,
    ethPriceUsd,
    btcPriceUsd,
    stockHoldings,
  ]);

  // Strict, per vault, for the Assets overview: a vault whose balance, rate or price is
  // unavailable is `undefined` on its own, never zero, and never blanks the other vaults.
  const exactValuesByVault = useMemo<ExactSavingsValuesByVault | undefined>(() => {
    if (isLoading) return undefined;
    return {
      [VaultType.USDC]: isErrorBalanceUsdc
        ? undefined
        : savingsUsdValue(balanceUsdc, exchangeRateUsdc),
      [VaultType.FUSE]: isErrorBalanceFuse
        ? undefined
        : savingsUsdValue(balanceFuse, exchangeRateFuse, Number(fusePriceUsd)),
      [VaultType.ETH]: isErrorBalanceEth
        ? undefined
        : savingsUsdValue(balanceEth, exchangeRateEth, Number(ethPriceUsd)),
      // A build without soBTC holds none of it: 0, not unknown.
      [VaultType.BTC]: !btcVault
        ? 0
        : isErrorBalanceBtc
          ? undefined
          : savingsUsdValue(balanceBtc, exchangeRateBtc, Number(btcPriceUsd)),
      ...byStockVaultType(stock =>
        isErrorStocks ? undefined : stockHoldings?.[stock.type]?.valueUsd,
      ),
    };
  }, [
    isLoading,
    isErrorBalanceUsdc,
    isErrorBalanceFuse,
    isErrorBalanceEth,
    isErrorBalanceBtc,
    isErrorStocks,
    balanceUsdc,
    balanceFuse,
    balanceEth,
    balanceBtc,
    exchangeRateUsdc,
    exchangeRateFuse,
    exchangeRateEth,
    exchangeRateBtc,
    fusePriceUsd,
    ethPriceUsd,
    btcPriceUsd,
    stockHoldings,
  ]);

  const exactGapsByVault = useMemo<ExactSavingsGapsByVault | undefined>(() => {
    if (isLoading) return undefined;
    const gaps: ExactSavingsGapsByVault = {
      [VaultType.USDC]: isErrorBalanceUsdc
        ? 'balance'
        : savingsValueGap(balanceUsdc, exchangeRateUsdc),
      [VaultType.FUSE]: isErrorBalanceFuse
        ? 'balance'
        : savingsValueGap(balanceFuse, exchangeRateFuse, Number(fusePriceUsd)),
      [VaultType.ETH]: isErrorBalanceEth
        ? 'balance'
        : savingsValueGap(balanceEth, exchangeRateEth, Number(ethPriceUsd)),
      [VaultType.BTC]: !btcVault
        ? undefined
        : isErrorBalanceBtc
          ? 'balance'
          : savingsValueGap(balanceBtc, exchangeRateBtc, Number(btcPriceUsd)),
    };
    return Object.fromEntries(
      Object.entries(gaps).filter(([, gap]) => gap !== undefined),
    ) as ExactSavingsGapsByVault;
  }, [
    isLoading,
    isErrorBalanceUsdc,
    isErrorBalanceFuse,
    isErrorBalanceEth,
    isErrorBalanceBtc,
    balanceUsdc,
    balanceFuse,
    balanceEth,
    balanceBtc,
    exchangeRateUsdc,
    exchangeRateFuse,
    exchangeRateEth,
    exchangeRateBtc,
    fusePriceUsd,
    ethPriceUsd,
    btcPriceUsd,
  ]);

  // soEURC in EUR: shares × the soEURC→EURC rate, EURC read at par with the euro.
  // Same leniency as `valuesByVault` — a missing rate reads as 1:1.
  const isEurLoading = !!eurVault && (isLoadingBalanceEur || (hasEurBalance && isLoadingRateEur));
  const eurValue = !eurVault
    ? 0
    : isEurLoading
      ? undefined
      : (balanceEur ?? 0) * (exchangeRateEur ?? 1);

  // USD vaults only: soEURC is never summed into a dollar figure.
  const data = valuesByVault
    ? Object.values(valuesByVault).reduce((total, value) => total + value, 0)
    : undefined;

  return {
    data,
    valuesByVault,
    exactValuesByVault,
    exactGapsByVault,
    eurValue,
    eurShares: !eurVault ? 0 : isLoadingBalanceEur ? undefined : (balanceEur ?? 0),
    eurRate:
      eurVault &&
      exchangeRateEur !== undefined &&
      Number.isFinite(exchangeRateEur) &&
      exchangeRateEur > 0
        ? exchangeRateEur
        : undefined,
    isEurLoading,
    isEurError: !!eurVault && (isErrorBalanceEur || (hasEurBalance && isErrorRateEur)),
    isEurRateLoading: !!eurVault && isLoadingRateEur,
    isEurRateError: !!eurVault && isErrorRateEur,
    isLoading,
    isError:
      isErrorBalanceUsdc ||
      isErrorBalanceFuse ||
      isErrorBalanceEth ||
      isErrorStocks ||
      ((balanceUsdc ?? 0) > 0 && isErrorRateUsdc) ||
      (hasFuseBalance && (isErrorRateFuse || isErrorFusePrice)) ||
      (hasEthBalance && (isErrorRateEth || isErrorEthPrice)) ||
      (!!btcVault && isErrorBalanceBtc) ||
      (hasBtcBalance && (isErrorRateBtc || isErrorBtcPrice)) ||
      (!!exactValuesByVault && Object.values(exactValuesByVault).some(v => v === undefined)),
  };
};
