import { Fragment } from 'react';
import { Pressable, Text as InlineText, View } from 'react-native';
import { Image } from 'expo-image';
import { type Href, router } from 'expo-router';

import AssetRow from '@/components/Assets/AssetRow';
import PortfolioIcon from '@/components/Assets/PortfolioIcon';
import { pendingWithdrawalsUsd, withdrawingSubtitle } from '@/components/Assets/WithdrawingRow';
import { isYieldShare, yieldHoldings } from '@/components/Earn/earnPortfolio';
import YieldIcon from '@/components/Earn/YieldIcon';
import {
  formatYieldAmount,
  formatYieldUsd,
  openYieldProduct,
  yieldProductName,
} from '@/components/Earn/yieldProducts';
import Skeleton from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { path } from '@/constants/path';
import { usePortfolio } from '@/hooks/usePortfolio';
import { sumKnownValues } from '@/lib/portfolio';
import { VaultType } from '@/lib/types';

import { lockedFuseDescription } from './HomeAssetsCard';

import type { HomeSnapshotAsset } from '@/lib/homeSnapshot';

const assetsChevron = require('@/assets/images/portfolio/home-assets-chevron.svg');
const assetsLock = require('@/assets/images/portfolio/home-assets-lock.svg');
const borrowedIcon = require('@/assets/images/portfolio/home-assets-borrowed.svg');

const apyLabel = (apy: number | undefined) =>
  apy !== undefined && Number.isFinite(apy) && apy > 0 ? (
    <Text className="text-[14px] font-normal text-[#94F27F]">{apy.toFixed(1)}% APY</Text>
  ) : undefined;

const Divider = () => <View className="h-px bg-[#2A2A2A]" />;

type Portfolio = ReturnType<typeof usePortfolio>;

export const buildHomeAssetsSummary = (portfolio: Portfolio): HomeSnapshotAsset[] => {
  const cashAndShares = [...portfolio.stableAssets, ...portfolio.cryptoAssets];
  const cash = cashAndShares.filter(asset => !isYieldShare(asset));
  const holdings = yieldHoldings(portfolio.earnAssets, cashAndShares).filter(
    holding => (holding.valueUsd ?? 0) > 0,
  );
  const earnSymbols = holdings
    .map(holding => (holding.type === VaultType.USDC ? 'USD' : holding.type.toUpperCase()))
    .slice(0, 3)
    .join(', ');
  const earnApy = Math.max(0, ...holdings.map(holding => holding.apy ?? 0));
  const { eurYield, pendingWithdrawals, lockedFuse, lockedTotal, nextUnlockAt, debt } = portfolio;
  const assets: HomeSnapshotAsset[] = [];

  if (holdings.length > 0) {
    assets.push({
      key: 'earn-summary',
      title: 'Earn',
      value: holdings.length ? sumKnownValues(holdings.map(asset => asset.valueUsd)).total : 0,
      apy: earnApy,
      subtitle: earnSymbols,
      icon: { type: 'kind', kind: 'usd' },
      href: path.EARN,
    });
  }
  if (eurYield && eurYield.valueEur > 0) {
    assets.push({
      key: 'earn:EUR',
      title: yieldProductName(VaultType.EUR),
      apy: eurYield.apy,
      amountLines: {
        primary: formatYieldAmount(eurYield.valueEur, VaultType.EUR),
        secondary:
          eurYield.valueUsdEstimate === undefined
            ? undefined
            : `≈ ${formatYieldUsd(eurYield.valueUsdEstimate)}`,
      },
      icon: { type: 'yield', vaultType: VaultType.EUR },
      href: openYieldProduct(VaultType.EUR),
    });
  }
  if ((lockedFuse ?? 0) > 0) {
    assets.push({
      key: 'locked',
      title: 'Locked FUSE',
      value: lockedTotal,
      subtitle: lockedFuseDescription(lockedFuse, nextUnlockAt),
      icon: { type: 'yield', vaultType: VaultType.FUSE, badge: 'lock' },
      href: path.REWARDS,
    });
  }
  if (cash.length > 0) {
    const { total, complete } = sumKnownValues(cash.map(asset => asset.valueUsd));
    const symbols = [...new Set(cash.map(asset => asset.symbol))].slice(0, 3).join(', ');
    assets.push({
      key: 'cash-summary',
      title: 'Cash',
      value: total,
      subtitle: complete ? symbols : `Prices incomplete · ${symbols}`,
      icon: { type: 'kind', kind: 'usdc' },
      href: path.ASSETS,
    });
  }
  if (pendingWithdrawals.length > 0) {
    assets.push({
      key: 'withdrawing',
      title: 'Withdrawing',
      value: pendingWithdrawalsUsd(pendingWithdrawals),
      subtitle: withdrawingSubtitle(pendingWithdrawals),
      icon: {
        type: 'kind',
        kind: pendingWithdrawals.every(item => item.vault === 'ETH') ? 'eth' : 'usdc',
      },
      href:
        pendingWithdrawals.length === 1
          ? (`/activity/${pendingWithdrawals[0].clientTxId}` as Href)
          : path.ACTIVITY,
    });
  }
  if (portfolio.hasCardBalance) {
    assets.push({
      key: 'card',
      title: 'Card balance',
      value: portfolio.cardBalance,
      subtitle: 'Available on your card',
      icon: { type: 'kind', kind: 'card' },
      href: path.CARD_INFO,
    });
  }
  if (debt !== undefined && debt > 0) {
    assets.push({
      key: 'borrowed',
      title: 'Borrowed',
      value: -debt,
      icon: { type: 'kind', kind: 'usd' },
      href: path.CARD_CREDIT,
    });
  }
  return assets;
};

const assetIcon = ({ key, icon }: HomeSnapshotAsset) => {
  if (key === 'borrowed') {
    return (
      <View className="size-10 items-center justify-center rounded-full bg-[#333]">
        <Image accessible={false} source={borrowedIcon} style={{ width: 20, height: 20 }} />
      </View>
    );
  }
  if (key === 'locked') {
    return (
      <View className="size-10">
        <PortfolioIcon kind="fuse" />
        <View className="absolute left-[25px] top-[25px] size-[18px] items-center justify-center rounded-full bg-[#111]">
          <Image accessible={false} source={assetsLock} style={{ width: 10, height: 10 }} />
        </View>
      </View>
    );
  }
  if (icon.type === 'kind') return <PortfolioIcon kind={icon.kind} />;
  if (icon.type === 'token') return <PortfolioIcon symbol={icon.symbol} logoUrl={icon.logoUrl} />;
  return <YieldIcon vaultType={icon.vaultType} badge={icon.badge} />;
};

const AssetSummaryRow = ({
  asset,
  borrowApy,
  onBorrowPress,
}: {
  asset: HomeSnapshotAsset;
  borrowApy?: string;
  onBorrowPress?: () => void;
}) => {
  const { key, title, value, apy, subtitle, amountLines, href } = asset;
  const isBorrowed = key === 'borrowed';
  const summarySubtitle = isBorrowed ? (
    onBorrowPress ? (
      borrowApy ? (
        `${borrowApy} APY · tap to repay`
      ) : (
        'Tap to repay'
      )
    ) : (
      'Credit details unavailable'
    )
  ) : key === 'earn-summary' && apy !== undefined && Number.isFinite(apy) && apy > 0 ? (
    <>
      <InlineText style={{ color: '#94F27F' }}>Up to {apy.toFixed(1)}% APY</InlineText>
      {subtitle ? ` · ${subtitle}` : ''}
    </>
  ) : (
    (subtitle ?? apyLabel(apy))
  );

  return (
    <>
      <Divider />
      <AssetRow
        summary
        title={title}
        value={value}
        icon={assetIcon(asset)}
        subtitle={summarySubtitle}
        onPress={isBorrowed ? onBorrowPress : () => router.push(href)}
        trailing={
          amountLines && (
            <View className="shrink-0 items-end gap-[3px]">
              <Text className="text-[16px] font-semibold text-white">{amountLines.primary}</Text>
              {amountLines.secondary !== undefined && (
                <Text className="text-[14px] font-normal text-white/50">
                  {amountLines.secondary}
                </Text>
              )}
            </View>
          )
        }
      />
    </>
  );
};

/** Home portfolio summary. The header opens the full holdings breakdown. */
export default function HomeAssetsSummaryCard({
  portfolio,
  lastKnown,
  borrowApy,
  onBorrowPress,
}: {
  portfolio: Portfolio;
  lastKnown?: HomeSnapshotAsset[] | null;
  borrowApy?: string;
  onBorrowPress?: () => void;
}) {
  const openAssets = () => router.push(path.ASSETS);
  const showingSnapshot =
    (portfolio.isLoading || portfolio.netBalance === undefined) && !!lastKnown?.length;
  const assets = showingSnapshot
    ? lastKnown
    : portfolio.isLoading
      ? []
      : buildHomeAssetsSummary(portfolio);
  const repay =
    !showingSnapshot && !portfolio.isLoading && portfolio.creditDetailsAvailable
      ? onBorrowPress
      : undefined;

  if (!portfolio.isLoading && !assets.length) return null;

  return (
    <View className="mt-5 gap-[14px] px-4">
      <View className="overflow-hidden rounded-twice bg-card">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="View all assets"
          onPress={openAssets}
          className="flex-row items-center justify-between px-4 pb-[14px] pt-4 active:bg-white/5"
        >
          <Text
            className="text-[16px] font-medium leading-[23px] text-white web:[font-synthesis:none]"
            style={{ fontFamily: 'MonaSans_500Medium' }}
          >
            Assets
          </Text>
          <Image accessible={false} source={assetsChevron} style={{ width: 20, height: 20 }} />
        </Pressable>
        {portfolio.isLoading && !assets.length ? (
          <View
            accessibilityLabel="Loading assets"
            accessibilityRole="progressbar"
            accessibilityState={{ busy: true }}
          >
            {[0, 1, 2].map(index => (
              <Fragment key={index}>
                <Divider />
                <View className="min-h-[74px] flex-row items-center gap-3 px-4 py-[14px]">
                  <Skeleton className="h-10 w-10 rounded-full" />
                  <View className="min-w-0 flex-1 gap-[3px]">
                    <Skeleton className="h-4 w-24 max-w-full" />
                    <Skeleton className="h-3 w-32 max-w-full" />
                  </View>
                  <Skeleton className="h-4 w-[72px]" />
                </View>
              </Fragment>
            ))}
          </View>
        ) : (
          <View accessibilityState={showingSnapshot ? { busy: true } : undefined}>
            {assets.map(asset => (
              <AssetSummaryRow
                key={asset.key}
                asset={asset}
                borrowApy={borrowApy}
                onBorrowPress={repay}
              />
            ))}
          </View>
        )}
      </View>
    </View>
  );
}
