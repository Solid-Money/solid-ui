import { type ComponentProps, Fragment } from 'react';
import { Pressable, Text as InlineText, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { ChevronDown, ChevronRight, ChevronUp } from 'lucide-react-native';

import AssetRow from '@/components/Assets/AssetRow';
import PortfolioIcon from '@/components/Assets/PortfolioIcon';
import WithdrawingRow from '@/components/Assets/WithdrawingRow';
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

const SummaryRow = (props: ComponentProps<typeof AssetRow>) => (
  <>
    <Divider />
    <AssetRow {...props} summary />
  </>
);

type HomeAssetsCardProps = {
  portfolio: ReturnType<typeof usePortfolio>;
  /** Dollars deposited into USD Yield that haven't reached it yet. */
  usdYieldOnItsWay?: number;
  borrowApy?: string;
  onBorrowPress?: () => void;
};

/** Home portfolio summary. The header opens the full holdings breakdown. */
export default function HomeAssetsCard({
  portfolio,
  usdYieldOnItsWay = 0,
  borrowApy,
  onBorrowPress,
}: HomeAssetsCardProps) {
  const openAssets = () => router.push(path.ASSETS);
  const cashAndShares = [...portfolio.stableAssets, ...portfolio.cryptoAssets];
  const cash = cashAndShares.filter(asset => !isYieldShare(asset));
  const cashTotal = sumKnownValues(cash.map(asset => asset.valueUsd)).total;
  const cashSymbols = [...new Set(cash.map(asset => asset.symbol))].slice(0, 3).join(', ');
  // Shares the savings reads miss are still Yield holdings and must be counted only here.
  const holdings = yieldHoldings(portfolio.earnAssets, cashAndShares).filter(
    holding => (holding.valueUsd ?? 0) > 0,
  );
  const earnTotal = holdings.length
    ? sumKnownValues(holdings.map(holding => holding.valueUsd)).total
    : 0;
  const earnApy = Math.max(0, ...holdings.map(holding => holding.apy ?? 0));
  const earnSymbols = holdings
    .map(holding => (holding.type === VaultType.USDC ? 'USD' : holding.type.toUpperCase()))
    .slice(0, 3)
    .join(', ');
  const showEarn = holdings.length > 0 || usdYieldOnItsWay > 0;
  // EUR Yield has its own currency and is displayed apart from the USD total.
  const eurYield =
    portfolio.eurYield && portfolio.eurYield.valueEur > 0 ? portfolio.eurYield : null;
  const hasLock = (portfolio.lockedFuse ?? 0) > 0;
  const hasWithdrawal = portfolio.pendingWithdrawals.length > 0;
  const debt = portfolio.debt ?? 0;
  const repay = portfolio.creditDetailsAvailable ? onBorrowPress : undefined;
  const hasRows =
    showEarn ||
    eurYield ||
    hasLock ||
    cash.length > 0 ||
    hasWithdrawal ||
    portfolio.hasCardBalance ||
    debt > 0;

  if (!portfolio.isLoading && !hasRows && !portfolio.isError) return null;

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
        {portfolio.isLoading ? (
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
          <>
            {showEarn && (
              <SummaryRow
                title="Earn"
                value={earnTotal}
                icon={<PortfolioIcon kind="usd" />}
                subtitle={
                  usdYieldOnItsWay > 0 ? (
                    `+${formatYieldUsd(usdYieldOnItsWay)} on its way`
                  ) : earnApy > 0 && Number.isFinite(earnApy) ? (
                    <>
                      <InlineText style={{ color: '#94F27F' }}>
                        Up to {earnApy.toFixed(1)}% APY
                      </InlineText>
                      {earnSymbols ? ` · ${earnSymbols}` : ''}
                    </>
                  ) : (
                    earnSymbols
                  )
                }
                onPress={() => router.push(path.EARN)}
              />
            )}
            {eurYield && (
              <SummaryRow
                title={yieldProductName(VaultType.EUR)}
                value={undefined}
                icon={<YieldIcon vaultType={VaultType.EUR} />}
                subtitle={apyLabel(eurYield.apy)}
                trailing={<EurYieldAmount eurYield={eurYield} />}
                onPress={() => router.push(openYieldProduct(VaultType.EUR))}
              />
            )}
            {hasLock && (
              <SummaryRow
                title="Locked FUSE"
                value={portfolio.lockedTotal}
                icon={
                  <View className="size-10">
                    <PortfolioIcon kind="fuse" />
                    <View className="absolute left-[25px] top-[25px] size-[18px] items-center justify-center rounded-full bg-[#111]">
                      <Image
                        accessible={false}
                        source={assetsLock}
                        style={{ width: 10, height: 10 }}
                      />
                    </View>
                  </View>
                }
                subtitle={lockedFuseDescription(portfolio.lockedFuse, portfolio.nextUnlockAt)}
                onPress={() => router.push(path.REWARDS)}
              />
            )}
            {cash.length > 0 && (
              <SummaryRow
                title="Cash"
                value={cashTotal}
                icon={
                  <View className="size-10">
                    <PortfolioIcon kind="usdc" />
                  </View>
                }
                subtitle={cashSymbols}
                onPress={openAssets}
              />
            )}
            {hasWithdrawal && (
              <>
                <Divider />
                <WithdrawingRow withdrawals={portfolio.pendingWithdrawals} />
              </>
            )}
            {portfolio.hasCardBalance && (
              <SummaryRow
                title="Card balance"
                value={portfolio.cardBalance}
                icon={<PortfolioIcon kind="card" />}
                subtitle="Available on your card"
                onPress={() => router.push(path.CARD_INFO)}
              />
            )}
            {debt > 0 && (
              <SummaryRow
                title="Borrowed"
                value={-debt}
                icon={
                  <View className="size-10 items-center justify-center rounded-full bg-[#333]">
                    <Image
                      accessible={false}
                      source={borrowedIcon}
                      style={{ width: 20, height: 20 }}
                    />
                  </View>
                }
                subtitle={
                  !repay
                    ? 'Credit details unavailable'
                    : borrowApy
                      ? `${borrowApy} APY · tap to repay`
                      : 'Tap to repay'
                }
                onPress={repay}
              />
            )}
          </>
        )}
      </View>
      {portfolio.isError && (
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
