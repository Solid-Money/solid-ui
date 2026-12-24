import { Fragment } from 'react';
import { Pressable, View } from 'react-native';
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
import { VaultType } from '@/lib/types';

import {
  homeCashAssetSnapshot,
  homeYieldAssetSnapshot,
  lockedFuseDescription,
} from './HomeAssetsCard';

import type { HomeSnapshotAsset } from '@/lib/homeSnapshot';

const assetsChevron = require('@/assets/images/portfolio/home-assets-chevron.svg');
const assetsLock = require('@/assets/images/portfolio/home-assets-lock.svg');
const legacySummaryRows = new Set(['cash-summary', 'earn-summary', 'borrowed']);

const apyLabel = (apy: number | undefined) =>
  apy !== undefined && Number.isFinite(apy) && apy > 0 ? (
    <Text className="text-[14px] font-normal text-[#94F27F]">{apy.toFixed(1)}% APY</Text>
  ) : undefined;

const Divider = () => <View className="h-px bg-[#2A2A2A]" />;

type Portfolio = ReturnType<typeof usePortfolio>;

export const buildHomeAssetsSummary = (portfolio: Portfolio): HomeSnapshotAsset[] => {
  const cashAndShares = [...portfolio.stableAssets, ...portfolio.cryptoAssets];
  const cash = cashAndShares.filter(asset => !isYieldShare(asset));
  const { eurYield, pendingWithdrawals, lockedFuse, lockedTotal, nextUnlockAt } = portfolio;
  const assets = yieldHoldings(portfolio.earnAssets, cashAndShares)
    .filter(holding => holding.shareAmount > 0 || (holding.valueUsd ?? 0) > 0)
    .map(homeYieldAssetSnapshot);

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
  assets.push(...cash.map(homeCashAssetSnapshot));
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
  return assets;
};

const assetIcon = ({ key, icon }: HomeSnapshotAsset) => {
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

const AssetSummaryRow = ({ asset }: { asset: HomeSnapshotAsset }) => {
  const { title, value, apy, subtitle, amountLines, href } = asset;

  return (
    <>
      <Divider />
      <AssetRow
        summary
        title={title}
        value={value}
        icon={assetIcon(asset)}
        subtitle={subtitle ?? apyLabel(apy)}
        onPress={() => router.push(href)}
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
}: {
  portfolio: Portfolio;
  lastKnown?: HomeSnapshotAsset[] | null;
}) {
  const openAssets = () => router.push(path.ASSETS);
  const savedAssets = lastKnown?.filter(asset => !legacySummaryRows.has(asset.key)) ?? [];
  const showingSavedAssets =
    (portfolio.isLoading || portfolio.netBalance === undefined) && savedAssets.length > 0;
  const assets = showingSavedAssets
    ? savedAssets
    : portfolio.isLoading
      ? []
      : buildHomeAssetsSummary(portfolio);
  const loadingAssets = portfolio.isLoading && assets.length === 0;

  if (!loadingAssets && assets.length === 0) return null;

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
        {loadingAssets ? (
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
          <View accessibilityState={showingSavedAssets ? { busy: true } : undefined}>
            {assets.map(asset => (
              <AssetSummaryRow key={asset.key} asset={asset} />
            ))}
          </View>
        )}
      </View>
    </View>
  );
}
