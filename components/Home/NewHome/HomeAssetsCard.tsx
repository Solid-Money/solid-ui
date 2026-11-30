import { Fragment } from 'react';
import { Pressable, Text as InlineText, View } from 'react-native';
import { Image } from 'expo-image';
import { type Href, router } from 'expo-router';
import { ChevronDown, ChevronRight, ChevronUp } from 'lucide-react-native';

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
import { formatNumber } from '@/lib/utils';

import type { HomeSnapshotAsset } from '@/lib/homeSnapshot';

const assetsChevron = require('@/assets/images/portfolio/home-assets-chevron.svg');
const assetsLock = require('@/assets/images/portfolio/home-assets-lock.svg');
const borrowedIcon = require('@/assets/images/portfolio/home-assets-borrowed.svg');

export const lockedFuseDescription = (amount: number | undefined, unlockAt?: string | null) => {
  const date = unlockAt ? new Date(unlockAt) : undefined;
  const unlockLabel =
    date && Number.isFinite(date.getTime())
      ? ` · unlocks ${date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })}`
      : '';
  return `${amount === undefined ? '—' : formatNumber(amount, 0)} FUSE${unlockLabel}`;
};

const apyLabel = (apy: number | undefined) =>
  apy !== undefined && Number.isFinite(apy) && apy > 0 ? (
    <Text className="text-[14px] font-normal text-[#94F27F]">{apy.toFixed(1)}% APY</Text>
  ) : undefined;

/** EUR Yield's amount column (Figma 29123:9541): euros, with the dollar estimate beneath. */
export const EurYieldAmount = ({
  eurYield,
}: {
  eurYield: NonNullable<ReturnType<typeof usePortfolio>['eurYield']>;
}) => (
  <View className="shrink-0 items-end gap-[3px]">
    <Text className="text-[16px] font-semibold text-white">
      {formatYieldAmount(eurYield.valueEur, VaultType.EUR)}
    </Text>
    {eurYield.valueUsdEstimate !== undefined && (
      <Text className="text-[14px] font-normal text-white/50">
        ≈ {formatYieldUsd(eurYield.valueUsdEstimate)}
      </Text>
    )}
  </View>
);

/** "Show more ›": the footer row for Recent activity. */
export const ShowMoreRow = ({
  onPress,
  accessibilityLabel,
  label = 'Show more',
  direction = 'right',
  expanded,
}: {
  onPress: () => void;
  accessibilityLabel: string;
  label?: string;
  /** `right` goes to another screen; `down` / `up` opens or closes the list in place. */
  direction?: 'right' | 'down' | 'up';
  expanded?: boolean;
}) => {
  const Icon = direction === 'down' ? ChevronDown : direction === 'up' ? ChevronUp : ChevronRight;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={expanded === undefined ? undefined : { expanded }}
      onPress={onPress}
      className="flex-row items-center justify-center gap-1 py-[14px] active:bg-white/5"
    >
      <Text className="text-[14px] leading-5 text-white/70">{label}</Text>
      <Icon size={14} strokeWidth={1.75} color="rgba(255,255,255,0.7)" />
    </Pressable>
  );
};

const Divider = () => <View className="h-px bg-[#2A2A2A]" />;

type Portfolio = ReturnType<typeof usePortfolio>;

export const buildHomeAssets = (
  portfolio: Portfolio,
  usdYieldOnItsWay = 0,
): HomeSnapshotAsset[] => {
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

  if (holdings.length > 0 || usdYieldOnItsWay > 0) {
    assets.push({
      key: 'earn-summary',
      title: 'Earn',
      value: holdings.length ? sumKnownValues(holdings.map(asset => asset.valueUsd)).total : 0,
      apy: usdYieldOnItsWay > 0 ? undefined : earnApy,
      subtitle:
        usdYieldOnItsWay > 0 ? `+${formatYieldUsd(usdYieldOnItsWay)} on its way` : earnSymbols,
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
    assets.push({
      key: 'cash-summary',
      title: 'Cash',
      value: sumKnownValues(cash.map(asset => asset.valueUsd)).total,
      subtitle: [...new Set(cash.map(asset => asset.symbol))].slice(0, 3).join(', '),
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
export default function HomeAssetsCard({
  portfolio,
  lastKnown,
  usdYieldOnItsWay = 0,
  borrowApy,
  onBorrowPress,
}: {
  portfolio: Portfolio;
  lastKnown?: HomeSnapshotAsset[] | null;
  usdYieldOnItsWay?: number;
  borrowApy?: string;
  onBorrowPress?: () => void;
}) {
  const openAssets = () => router.push(path.ASSETS);
  const assets = portfolio.isLoading
    ? (lastKnown ?? [])
    : buildHomeAssets(portfolio, usdYieldOnItsWay);
  const repay =
    !portfolio.isLoading && portfolio.creditDetailsAvailable ? onBorrowPress : undefined;

  if (!portfolio.isLoading && !assets.length && !portfolio.isError) return null;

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
          <View accessibilityState={portfolio.isLoading ? { busy: true } : undefined}>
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
      {!portfolio.isLoading && portfolio.isError && (
        <Pressable accessibilityRole="button" onPress={openAssets}>
          <Text className="text-[13px] text-white/50">
            {portfolio.unpricedCashCount > 0
              ? 'Some balances are unavailable or have no price. Open Assets for details.'
              : 'Some balances are unavailable. Open Assets to retry.'}
          </Text>
        </Pressable>
      )}
    </View>
  );
}
