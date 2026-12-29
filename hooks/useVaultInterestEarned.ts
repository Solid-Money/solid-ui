import { Address } from 'viem';
import { fuse, mainnet } from 'viem/chains';

import { isStockVaultType } from '@/constants/stockVaults';
import { VAULTS } from '@/constants/vaults';
import { useAPYs } from '@/hooks/useAnalytics';
import { useBtcPriceUsd } from '@/hooks/useBtcPriceUsd';
import { useNativePriceUsd } from '@/hooks/useNativePriceUsd';
import { useSavingsSummary } from '@/hooks/useSavingsSummary';
import { useSavingsYield } from '@/hooks/useSavingsYield';
import useUser from '@/hooks/useUser';
import { useVaultBalance } from '@/hooks/useVault';
import { useVaultExchangeRate } from '@/hooks/useVaultExchangeRate';
import { SavingMode, VaultType } from '@/lib/types';
import { getVaultCurrency } from '@/lib/vaultCurrency';

/**
 * Interest one vault has earned for the user since their first deposit.
 *
 * The backend summary's figure, which counts every share that moved in or out on any chain;
 * FUSE, ETH and BTC are priced live. While no complete summary has arrived it is loading,
 * never a guess: a deposit the backend could not read would look like interest.
 *
 * `interest` is in the vault's own currency — euros for soEURC, which is never converted —
 * and `interestUsd` is the USD figure, always 0 for soEURC so no dollar total picks it up.
 */
export const useVaultInterestEarned = (vaultType: VaultType) => {
  const { user } = useUser();
  const vault = VAULTS.find(item => item.type === vaultType) ?? VAULTS[0];
  const currency = getVaultCurrency(vault.type);
  const { data: balance, isLoading: isBalanceLoading } = useVaultBalance(
    user?.safeAddress as Address,
    vault,
  );
  const { data: exchangeRate } = useVaultExchangeRate(vault.name);
  const { data: apys, isLoading: isApyLoading } = useAPYs(vault.type);
  const { data: savingsSummary } = useSavingsSummary(vault.name, !isStockVaultType(vault.type));

  const fusePriceUsd = useNativePriceUsd(fuse.id, 'fusePriceUsd', vault.type === VaultType.FUSE);
  const ethPriceUsd = useNativePriceUsd(mainnet.id, 'ethPriceUsd', vault.type === VaultType.ETH);
  // Price of one unit of the vault's asset in the vault's currency: 1 for soUSD (USD) and
  // soEURC (EUR, which stays EUR), the live USD price for FUSE / ETH.
  const btcPriceUsd = useBtcPriceUsd(vault.type === VaultType.BTC);
  const price =
    vault.type === VaultType.FUSE
      ? fusePriceUsd
      : vault.type === VaultType.ETH
        ? ethPriceUsd
        : vault.type === VaultType.BTC
          ? btcPriceUsd
          : 1;
  const vaultApy =
    apys?.allTime != null && Number.isFinite(Number(apys.allTime)) ? Number(apys.allTime) : 0;

  // `keepPreviousData` can hand this hook the previous vault's summary while this one
  // loads — or for good, if this vault's request fails (soEURC against a backend that
  // predates `?vault=EUR`). Only this vault's own summary may stand for its interest.
  const vaultSummary =
    savingsSummary?.vault?.toUpperCase() === vault.name.toUpperCase() ? savingsSummary : undefined;

  const interestInVaultCurrency = useSavingsYield({
    balance: balance ?? 0,
    apy: vaultApy,
    lastTimestamp: 0,
    mode: SavingMode.CURRENT,
    decimals: vault.decimals,
    exchangeRate,
    summary: vaultSummary,
    vault: vault.name,
  });

  // An empty vault has earned nothing and needs no price to say so.
  const hasBalance = (balance ?? 0) > 0;
  const isNativePriceLoading = hasBalance && price <= 0;
  const isLoading =
    isBalanceLoading || (hasBalance && (isApyLoading || isNativePriceLoading || !vaultSummary));
  const interest = hasBalance ? Math.max(interestInVaultCurrency * price, 0) : 0;

  // A stock vault has no deposit history or summary to work interest out from yet, and
  // its asset is not priced here: it reports none rather than a figure in the wrong unit.
  if (isStockVaultType(vault.type)) {
    return { interest: 0, currency, interestUsd: 0, exchangeRate, isLoading: false };
  }

  return {
    interest,
    currency,
    interestUsd: currency === 'USD' ? interest : 0,
    /** Native units per share (1.0830 USD per soUSD, ETH per soETH, FUSE per soFUSE). */
    exchangeRate,
    isLoading,
  };
};
