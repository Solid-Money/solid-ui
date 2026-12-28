import { useState } from 'react';
import { Href, router } from 'expo-router';

import EarnTierBalanceCard from '@/components/Earn/EarnTierBalanceCard';
import EarnYieldBoostCard from '@/components/Earn/EarnYieldBoostCard';
import HeaderHelpButton from '@/components/Navbar/HeaderHelpButton';
import PageLayout from '@/components/PageLayout';
import SavingsHelpModal from '@/components/Savings/NewSavings/SavingsHelpModal';
import { StocksTurnOnProvider } from '@/components/Stocks/TurnOn/StocksTurnOnProvider';
import { path } from '@/constants/path';
import { isStockVaultType } from '@/constants/stockVaults';
import { useActivity } from '@/hooks/useActivity';
import { useAPYsByAsset, useMaxAPY, useMaxAPYs } from '@/hooks/useAnalytics';
import { useUiRefresh } from '@/hooks/useFeatureAccess';
import { usePortfolio } from '@/hooks/usePortfolio';
import { useStockPrices } from '@/hooks/useStockPrices';
import { isVaultOffered, useStockVaultsAccess } from '@/hooks/useStockVaultsAccess';
import { useTotalSavingsUSD } from '@/hooks/useTotalSavingsUSD';
import { useVaultInterestEarned } from '@/hooks/useVaultInterestEarned';
import { pastThirtyDaysApy } from '@/lib/displayApy';
import { sumKnownValues } from '@/lib/portfolio';
import { VaultType } from '@/lib/types';

import {
  interestOverPastDays,
  resolveVaultApy,
  weightedApy,
  type YieldHolding,
  yieldHoldings,
} from './earnPortfolio';
import EarnStocksSection from './EarnStocksSection';
import EarnView, { type EarnProduct } from './EarnView';
import { useStockTokens } from './useStockProducts';
import { useVaultDetailPrefetch } from './useVaultDetailPrefetch';
import { openYieldProduct } from './yieldProducts';

/** A stock vault has no deposit history to work its interest out from yet: none is shown. */
const NO_INTEREST = { interestUsd: 0, isLoading: false };

/**
 * The Earn tab: Figma 28551:5563 (funded) and 28551:5695 (nothing deposited). This
 * container reads the data; `EarnView` lays it out.
 */
export default function EarnScreen() {
  const uiRefresh = useUiRefresh();
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  useVaultDetailPrefetch();
  const portfolio = usePortfolio();
  // soEURC, in euros, for its own row; its dollar value (from the portfolio) counts in the total.
  const { eurValue, eurShares, isEurLoading } = useTotalSavingsUSD();
  const eurRate = useMaxAPY(VaultType.EUR);
  const rates = useMaxAPYs();
  const { data: apysByAsset } = useAPYsByAsset();
  const coreInterest = {
    [VaultType.USDC]: useVaultInterestEarned(VaultType.USDC),
    [VaultType.ETH]: useVaultInterestEarned(VaultType.ETH),
    [VaultType.FUSE]: useVaultInterestEarned(VaultType.FUSE),
    [VaultType.BTC]: useVaultInterestEarned(VaultType.BTC),
  };
  const interestOf = (type: YieldHolding['type']) =>
    isStockVaultType(type) ? NO_INTEREST : coreInterest[type];
  // The rate each product's last 30 days are read from: never a new vault's all-time rate.
  const pastApyOf = (type: YieldHolding['type']) =>
    pastThirtyDaysApy(apysByAsset?.[type] ?? undefined);
  const { isEnabled: isStockVaultsEnabled } = useStockVaultsAccess();
  const stockTokens = useStockTokens(isStockVaultsEnabled);
  const { data: stockQuotes, isLoading: isLoadingStockQuotes } = useStockPrices();
  const { activities } = useActivity();

  const isLoading = portfolio.isLoading;
  const areRatesLoading = rates[VaultType.USDC].isAPYsLoading;
  // The reported rate, or the product's indicative one while analytics has none.
  const apyOf = (type: YieldHolding['type']) => resolveVaultApy(type, rates[type].maxAPY);

  // Shares count wherever they are, a production share on a development build included.
  // A stock vault is listed for users it is offered to, and for anyone holding it.
  const holdings = yieldHoldings(portfolio.earnAssets, portfolio.cashAssets).filter(
    holding =>
      isVaultOffered(holding.type, isStockVaultsEnabled) ||
      holding.shareAmount > 0 ||
      (holding.valueUsd ?? 0) > 0,
  );
  // Locked FUSE is soFUSE in the tier lock, still earning FUSE Yield's rate, so it is part
  // of FUSE Yield and of the total (Figma: "10,000 FUSE locked" on the FUSE Yield row).
  const lockedFuse = (portfolio.lockedFuse ?? 0) > 0 ? portfolio.lockedFuse : undefined;
  const usdProducts: EarnProduct[] = holdings.map(holding => {
    const isLocked = holding.type === VaultType.FUSE && lockedFuse !== undefined;
    return {
      type: holding.type,
      valueUsd: isLocked
        ? sumKnownValues([holding.valueUsd, portfolio.lockedTotal]).total
        : holding.valueUsd,
      shareAmount: holding.shareAmount,
      underlyingAmount: holding.underlyingAmount,
      lockedFuse: isLocked ? lockedFuse : undefined,
      apy: apyOf(holding.type),
      isApyLoading: rates[holding.type].isAPYsLoading,
    };
  });

  // EUR Yield: its row reads in euros; its dollar value (at EURC's USD price, escrowed shares
  // included, like every other product) counts in the headline and the average rate.
  const eurProduct: EarnProduct = {
    type: VaultType.EUR,
    valueUsd: portfolio.eurYield?.valueUsdEstimate,
    valueEur: isEurLoading ? undefined : eurValue,
    shareAmount: eurShares ?? 0,
    apy: resolveVaultApy(VaultType.EUR, eurRate.maxAPY),
    isApyLoading: eurRate.isAPYsLoading,
  };

  // The headline and the rate chip are dollar figures over every product. The interest stats
  // below cover the USD-valued products only: soEURC's interest is not read.
  const valuedProducts = [...usdProducts, eurProduct];
  const total = isLoading
    ? undefined
    : sumKnownValues(valuedProducts.map(item => item.valueUsd)).total;
  const isFunded = (total ?? 0) > 0;
  const apyLabel = areRatesLoading
    ? undefined
    : isFunded
      ? `${weightedApy(valuedProducts.map(item => ({ valueUsd: item.valueUsd, apy: item.apy ?? 0 }))).toFixed(1)}% avg APY`
      : `Up to ${Math.max(...usdProducts.map(item => item.apy ?? 0)).toFixed(1)}% APY`;

  // EUR Yield is listed after the dollar products. The stock vaults count in the figures above
  // but are listed in their own Stocks section.
  const stockProducts = usdProducts.filter(product => isStockVaultType(product.type));
  const products: EarnProduct[] = [
    ...usdProducts.filter(product => !isStockVaultType(product.type)),
    eurProduct,
  ];

  // Interest is read per product; a product with nothing in it has nothing to wait for.
  const funded = holdings.filter(holding => (holding.valueUsd ?? 0) > 0);
  const totalEarned = funded.some(holding => interestOf(holding.type).isLoading)
    ? undefined
    : funded.reduce((sum, holding) => sum + interestOf(holding.type).interestUsd, 0);

  // Read from each product's 30-day APY (see interestOverPastDays), capped at what it has
  // earned since the first deposit, except for shares that calculation can't see. The lock
  // has no deposit history here, so it isn't capped.
  const past30 =
    areRatesLoading ||
    funded.some(holding => holding.unreadUsd === 0 && interestOf(holding.type).isLoading)
      ? undefined
      : funded.reduce(
          (sum, holding) =>
            sum +
            interestOverPastDays(
              holding.valueUsd ?? 0,
              pastApyOf(holding.type),
              30,
              holding.unreadUsd > 0 ? undefined : interestOf(holding.type).interestUsd,
            ),
          0,
        ) +
        interestOverPastDays(
          lockedFuse === undefined ? 0 : (portfolio.lockedTotal ?? 0),
          pastApyOf(VaultType.FUSE),
        );

  return (
    <PageLayout
      mobileTitle={null}
      mobileHeaderRightAction="help"
      onMobileHeaderHelpPress={() => setIsHelpOpen(true)}
      desktopHeaderRightAction={
        <HeaderHelpButton accessibilityLabel="How Earn works" onPress={() => setIsHelpOpen(true)} />
      }
      additionalContent={
        <SavingsHelpModal isOpen={isHelpOpen} onClose={() => setIsHelpOpen(false)} />
      }
    >
      {/* Hosts Turn on Stocks for the stock entry points under Earn (see StocksTurnOnProvider). */}
      <StocksTurnOnProvider>
        <EarnView
          uiRefresh={uiRefresh}
          isLoading={isLoading}
          total={total}
          apyLabel={apyLabel}
          totalEarned={totalEarned}
          past30={past30}
          products={products}
          onOpenProduct={type => router.push(openYieldProduct(type) as Href)}
          stocks={
            stockProducts.length > 0 || stockTokens.length > 0 ? (
              <EarnStocksSection
                products={stockProducts}
                stockTokens={stockTokens}
                quotes={stockQuotes}
                activities={activities}
                isLoading={isLoading}
                isLoadingQuotes={isLoadingStockQuotes}
                onOpenProduct={type => router.push(openYieldProduct(type) as Href)}
                onSeeAll={() => router.push(path.EARN_STOCKS)}
              />
            ) : undefined
          }
          tierBanner={<EarnTierBalanceCard />}
          boost={<EarnYieldBoostCard embedded={uiRefresh} />}
        />
      </StocksTurnOnProvider>
    </PageLayout>
  );
}
