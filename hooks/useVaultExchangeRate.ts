import { useQuery, useQueryClient } from '@tanstack/react-query';
import { base, mainnet } from 'viem/chains';

import { getStockVaultByTicker } from '@/constants/stockVaults';
import {
  fetchExchangeRate,
  fetchExchangeRateSoEth,
  fetchExchangeRateSoEurc,
  fetchExchangeRatesoFuse,
  fetchExchangeRateStockVault,
} from '@/hooks/usePreviewDeposit';
import { readSoEthBaseDepositRate } from '@/lib/deposit/soEthBase';
import { readSoBtcRate, SOBTC_DECIMALS } from '@/lib/soBtc';
import { readSoFuseBaseDepositRate } from '@/lib/soFuseBase';

/**
 * The share → underlying rate for a vault, by vault name, in display units:
 * soUSD→USD for USDC, soFUSE→FUSE for FUSE, soETH→ETH for ETH (the Ethereum
 * accountant), ETH_BASE for soETH held on Base (the Base accountant, which its
 * queue pays out at), FUSE_BASE for soFUSE on Base (its Base accountant, which
 * the Base teller mints at and the Base queue pays out at), soEURC→EURC for EUR (shown in euros, never converted
 * to dollars), and a stock vault's share → its stock token for its ticker
 * (soAAPL→AAPLc for AAPL).
 *
 * An unknown name is an error rather than a 1:1 rate: a guessed 1 would value
 * another vault's shares at par without anyone noticing.
 */
export const useVaultExchangeRate = (tokenName: string, enabled = true) => {
  const queryClient = useQueryClient();

  return useQuery({
    queryKey: ['vaultExchangeRate', tokenName],
    queryFn: async () => {
      if (tokenName === 'USDC') {
        const rate = await fetchExchangeRate(queryClient);
        return Number(rate) / 10 ** 6; // soUSD → USD (6 decimals)
      }

      if (tokenName === 'FUSE') {
        const rate = await fetchExchangeRatesoFuse(queryClient);
        return Number(rate) / 10 ** 18; // soFUSE → FUSE (18 decimals), for display in FUSE
      }

      if (tokenName === 'FUSE_BASE') {
        const rate = await readSoFuseBaseDepositRate();
        return Number(rate) / 10 ** 18; // Base soFUSE → Base FUSE (18 decimals)
      }

      if (tokenName === 'ETH') {
        const rate = await fetchExchangeRateSoEth(queryClient);
        return Number(rate) / 10 ** 18; // soETH → ETH (18 decimals)
      }

      if (tokenName === 'ETH_BASE') {
        const rate = await readSoEthBaseDepositRate();
        return Number(rate) / 10 ** 18; // Base soETH → WETH (18 decimals)
      }

      if (tokenName === 'BTC') {
        // Both soBTC accountants (WBTC on each chain) carry the same rate; Base's is the one its
        // shares sit beside.
        const rate = await readSoBtcRate(base.id);
        return Number(rate) / 10 ** SOBTC_DECIMALS; // soBTC → BTC (8 decimals)
      }

      if (tokenName === 'BTC_ETHEREUM') {
        // What the Ethereum queue pays a withdrawal at.
        const rate = await readSoBtcRate(mainnet.id);
        return Number(rate) / 10 ** SOBTC_DECIMALS;
      }

      if (tokenName === 'EUR') {
        const rate = await fetchExchangeRateSoEurc(queryClient);
        return Number(rate) / 10 ** 6; // soEURC → EURC (6 decimals), shown in EUR
      }

      const stock = getStockVaultByTicker(tokenName);
      if (stock) {
        const rate = await fetchExchangeRateStockVault(queryClient, stock);
        return Number(rate) / 10 ** stock.shareDecimals; // soAAPL → AAPLc (8 decimals)
      }

      throw new Error(`No exchange rate source for vault "${tokenName}"`);
    },
    enabled,
    staleTime: 60_000,
    refetchInterval: 60_000,
  });
};
