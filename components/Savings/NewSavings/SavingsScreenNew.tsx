import { useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Href, router, useLocalSearchParams } from 'expo-router';

import { interestOverPastDays } from '@/components/Earn/earnPortfolio';
import PageLayout from '@/components/PageLayout';
import { path } from '@/constants/path';
import { byStockVaultType, isStockVaultType } from '@/constants/stockVaults';
import { VaultKey } from '@/constants/withdraw';
import { useAPYs, useMaxAPY } from '@/hooks/useAnalytics';
import { usePortfolio } from '@/hooks/usePortfolio';
import { MONITORED_COMPONENTS, useRenderMonitor } from '@/hooks/useRenderMonitor';
import { useSavingsVaults } from '@/hooks/useSavingsVaults';
import { useStockVaultHoldings } from '@/hooks/useStockVaultHoldings';
import { isVaultOffered, useStockVaultsAccess } from '@/hooks/useStockVaultsAccess';
import { useTotalSavingsUSD } from '@/hooks/useTotalSavingsUSD';
import { useVaultInterestEarned } from '@/hooks/useVaultInterestEarned';
import { pastThirtyDaysApy } from '@/lib/displayApy';
import { coinAssetPath, sumKnownValues } from '@/lib/portfolio';
import { VaultType } from '@/lib/types';
import { isEurVault } from '@/lib/vaultCurrency';
import { getEarningTokenVault } from '@/lib/vaults';

import { isVaultType } from './vaultDeepLink';
import { hasSelectedVaultFunds, productBalanceUsd } from './vaultFunding';
import YieldHowItWorksSheet from './YieldHowItWorksSheet';
import YieldProductView from './YieldProductView';

const VAULT_KEY_BY_TYPE: Record<VaultType, VaultKey> = {
  [VaultType.USDC]: 'USD',
  [VaultType.FUSE]: 'FUSE',
  [VaultType.ETH]: 'ETH',
  [VaultType.EUR]: 'EUR',
  [VaultType.BTC]: 'BTC',
  ...byStockVaultType<VaultKey>(stock => stock.ticker),
};

/**
 * The product page reached from Home, Assets and Earn: USD Yield, ETH Yield or FUSE Yield
 * (Figma 28443:4811 funded, 28501:5004 no funds). The balance is the product's; the share
 * token it is held as (soUSD…) is shown in its own card and opens its coin page.
 */
export default function SavingsScreenNew({ vault }: { vault?: VaultType }) {
  useRenderMonitor({ componentName: MONITORED_COMPONENTS.SAVINGS_SCREEN });
  const insets = useSafeAreaInsets();

  const { vault: linkedVault } = useLocalSearchParams<{ vault?: string }>();
  const vaultParam = vault ?? linkedVault;
  const { isEnabled: isStockVaultsEnabled, isLoading: isAccessLoading } = useStockVaultsAccess();
  const { data: stockHoldings } = useStockVaultHoldings();
  const isStockParam = isStockVaultType(vaultParam);
  // This stock's own share balance: undefined until a read of it succeeds (still loading,
  // the whole read failed, or just this vault's balance did).
  const stockShares = isStockParam ? stockHoldings?.[vaultParam]?.shares : undefined;
  const holdsStockParam = (stockShares ?? 0) > 0;
  // A stock link waits for the answers that decide it, loading rather than showing USD Yield
  // and then switching: access, and without access, this stock's balance. Only a confirmed
  // zero falls back; an unknown balance keeps loading, and the 30 s poll retries.
  const isChoosingVault =
    isStockParam && (isAccessLoading || (!isStockVaultsEnabled && stockShares === undefined));
  // A deep link to a vault this user is not offered opens USD Yield instead, unless they
  // hold it: a position already held always has its page.
  const vaultType =
    isVaultType(vaultParam) &&
    (isChoosingVault || isVaultOffered(vaultParam, isStockVaultsEnabled) || holdsStockParam)
      ? vaultParam
      : VaultType.USDC;
  const [isHelpOpen, setIsHelpOpen] = useState(false);

  const portfolio = usePortfolio();
  const {
    valuesByVault,
    eurValue,
    isLoading: isSavingsLoading,
    isEurLoading,
  } = useTotalSavingsUSD();
  const { vaults: walletVaults, isLoading: isWalletVaultsLoading } = useSavingsVaults();
  const { maxAPY, isAPYsLoading } = useMaxAPY(vaultType);
  const { data: apys } = useAPYs(vaultType);
  const interest = useVaultInterestEarned(vaultType);
  const walletVault = walletVaults.find(item => item.key === VAULT_KEY_BY_TYPE[vaultType]);
  const asset = portfolio.earnAssets.find(item => item.vault.type === vaultType);
  // EUR Yield is held and shown in euros: the portfolio (a USD model) leaves it out, so
  // its balance and shares come from the soEURC reads instead. Every "Usd" figure handed
  // to the view below is in euros for it (see lib/vaultCurrency).
  const isEur = isEurVault(vaultType);
  const eurWalletShares = isEur
    ? (walletVault?.tokens ?? []).reduce(
        (sum, token) => sum + Number(token.balance) / 10 ** token.contractDecimals,
        0,
      )
    : 0;

  // Shares the savings reads don't cover — a production soUSD seen from a development
  // build — arrive as wallet tokens. They are still this product, as Home shows them.
  const unreadShares = portfolio.cashAssets.filter(
    item => getEarningTokenVault(item.tokens[0])?.vault.type === vaultType,
  );
  const unreadUsd = sumKnownValues(unreadShares.map(item => item.valueUsd)).total ?? 0;
  const unreadAmount = unreadShares.reduce((sum, item) => sum + item.balance, 0);

  // The product's balance counts its shares wherever they are: on any network, or backing
  // the card.
  // Each vault's direct read in its own currency: dollars, or euros for soEURC, which
  // useTotalSavingsUSD reports apart from its USD figures.
  const balancesByVault = valuesByVault && { ...valuesByVault, [VaultType.EUR]: eurValue ?? 0 };
  const balanceUsd = isEur
    ? Math.max(eurValue ?? 0, walletVault?.balance ?? 0, 0)
    : productBalanceUsd({
        portfolioUsd: asset?.valueUsd,
        unreadUsd,
        vaultReadUsd: balancesByVault?.[vaultType],
        walletUsd: walletVault?.balanceUSD,
      });
  const isLoading =
    isChoosingVault ||
    (isEur
      ? isEurLoading || isWalletVaultsLoading || eurValue === undefined
      : isSavingsLoading ||
        isWalletVaultsLoading ||
        valuesByVault === undefined ||
        portfolio.isLoading);
  const isFunded =
    balanceUsd > 0 ||
    hasSelectedVaultFunds(balancesByVault, vaultType, Boolean(walletVault?.tokens.length));

  // Shares are valued at the product's own price per share, so the two rows add up to it.
  const shareAmount = asset?.shareAmount ?? 0;
  const usdPerShare = shareAmount > 0 && asset?.valueUsd ? asset.valueUsd / shareAmount : undefined;
  const walletShareAmount = isEur ? eurWalletShares : (asset?.walletShareAmount ?? 0);
  const escrowedShares = asset?.escrowedShareAmount ?? 0;
  const walletToken =
    asset?.walletTokens[0] ??
    unreadShares[0]?.tokens[0] ??
    (isEur ? walletVault?.tokens[0] : undefined);
  // The fallback holdings can include collateral, so select a wallet holding for Send.
  const sendToken =
    vaultType === VaultType.USDC
      ? (asset?.walletTokens[0] ?? unreadShares.find(item => item.heldInWallet)?.tokens[0])
      : undefined;

  // Read from the 30-day APY (see interestOverPastDays). Capped at the interest earned since
  // the first deposit, except for shares that calculation can't see (a production soUSD on
  // a development build), where the cap would wrongly be zero.
  const past30Usd =
    isAPYsLoading || (interest.isLoading && unreadUsd === 0)
      ? undefined
      : interestOverPastDays(
          balanceUsd,
          pastThirtyDaysApy(apys),
          30,
          unreadUsd > 0 ? undefined : interest.interest,
        );

  return (
    <PageLayout
      showNavbar={false}
      edges={['right', 'left', 'bottom']}
      additionalContent={
        <>
          <YieldHowItWorksSheet
            vaultType={vaultType}
            isOpen={isHelpOpen}
            onClose={() => setIsHelpOpen(false)}
          />
        </>
      }
    >
      <YieldProductView
        vaultType={vaultType}
        topInset={insets.top + 16}
        isLoading={isLoading}
        isFunded={isFunded}
        balanceUsd={balanceUsd}
        apy={isAPYsLoading || !maxAPY ? undefined : maxAPY}
        isApyLoading={isAPYsLoading}
        interestUsd={interest.interest}
        isInterestLoading={interest.isLoading}
        past30Usd={past30Usd}
        walletShares={walletShareAmount + unreadAmount}
        walletUsd={
          isEur
            ? balanceUsd
            : usdPerShare === undefined && walletShareAmount > 0
              ? undefined
              : walletShareAmount * (usdPerShare ?? 0) + unreadUsd
        }
        escrowedShares={escrowedShares}
        escrowedUsd={usdPerShare === undefined ? undefined : escrowedShares * usdPerShare}
        debtUsd={portfolio.debt}
        exchangeRate={interest.exchangeRate}
        underlyingAmount={asset?.underlyingAmount}
        sendToken={sendToken}
        onOpenHelp={() => setIsHelpOpen(true)}
        onOpenWallet={
          walletToken ? () => router.push(coinAssetPath(walletToken) as Href) : undefined
        }
        onOpenCredit={
          portfolio.creditDetailsAvailable ? () => router.push(path.CARD_CREDIT) : undefined
        }
        // Only soUSD and soETH (on their Base queues) and soBTC (on its Ethereum queue) are read.
        pendingWithdrawals={
          vaultType === VaultType.USDC || vaultType === VaultType.ETH || vaultType === VaultType.BTC
            ? portfolio.pendingWithdrawals.filter(
                item => item.vault === VAULT_KEY_BY_TYPE[vaultType],
              )
            : undefined
        }
      />
    </PageLayout>
  );
}
