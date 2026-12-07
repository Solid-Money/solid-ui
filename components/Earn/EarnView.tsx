import { Fragment, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';

import { BalanceAmount } from '@/components/BalanceHeadline';
import GreenStatsCard from '@/components/GreenStatsCard';
import SavingsFundedActions from '@/components/Savings/NewSavings/SavingsFundedActions';
import StartEarningButton from '@/components/Savings/NewSavings/StartEarningButton';
import {
  TAB_SUMMARY_BADGE,
  TAB_SUMMARY_BADGE_LABEL,
  TAB_SUMMARY_LABEL,
  TabSummary,
  TabSummaryActionSkeleton,
  TabSummaryHeadline,
} from '@/components/TabSummary';
import Skeleton from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { getStockVault, isStockVaultType } from '@/constants/stockVaults';
import { ACCESSIBILITY_TEXT_SCALE } from '@/lib/dynamicType';
import { formatTokenAmount } from '@/lib/portfolio';
import { VaultType } from '@/lib/types';
import { cn, formatNumber } from '@/lib/utils';
import { isEurVault } from '@/lib/vaultCurrency';

import { ApyTag, CheckDot, LockIcon } from './EarnChips';
import YieldIcon from './YieldIcon';
import { formatYieldAmount, formatYieldUsd, yieldProductName, yieldVault } from './yieldProducts';

/** One row under "Yields": a product, what it holds and its rate. */
export type EarnProduct = {
  type: VaultType;
  /** Undefined while it can't be valued — and always for EUR Yield, which has no USD value. */
  valueUsd: number | undefined;
  /** EUR Yield only: its value in euros. soEURC is never converted to dollars. */
  valueEur?: number;
  /** soUSD / soETH / soFUSE / soEURC held, for the line under the value. */
  shareAmount: number;
  /** A stock vault only: the stock tokens its shares redeem for, shown instead of the shares. */
  underlyingAmount?: number;
  /** FUSE locked for a tier: soFUSE in the lock, still earning FUSE Yield's rate. */
  lockedFuse?: number;
  apy: number | undefined;
  isApyLoading: boolean;
};

const Stat = ({
  value,
  label,
  positive,
  stacked,
}: {
  /** Undefined while it loads. */
  value: string | undefined;
  label: string;
  positive?: boolean;
  stacked: boolean;
}) => (
  <View className={cn('items-center gap-[3px] px-2', stacked ? 'py-3' : 'flex-1')}>
    {value === undefined ? (
      <Skeleton className="h-[22px] w-16 rounded-md bg-white/10" />
    ) : (
      <Text
        className={cn(
          'w-full text-center text-[17px] font-semibold leading-[22px]',
          positive ? 'text-[#94F27F]' : 'text-white',
        )}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value}
      </Text>
    )}
    <Text className="text-center text-[13px] leading-[17px] text-white/50">{label}</Text>
  </View>
);

const RefreshedStat = ({
  value,
  label,
  stacked,
}: {
  /** Undefined while it loads. */
  value: string | undefined;
  label: string;
  stacked: boolean;
}) => (
  <View
    className={cn('min-w-0 items-center justify-center gap-2.5 px-2 py-2', !stacked && 'flex-1')}
  >
    <Text
      className="max-w-full text-center text-[16px] font-normal leading-5 text-white/70"
      style={styles.statLabel}
    >
      {label}
    </Text>
    {value === undefined ? (
      <Skeleton className="h-8 w-20 max-w-full rounded-md bg-white/10" />
    ) : (
      <Text
        className="max-w-full text-center text-[26px] font-semibold leading-8 text-white web:[font-synthesis:none]"
        numberOfLines={1}
        adjustsFontSizeToFit
        style={styles.statValue}
      >
        {value}
      </Text>
    )}
  </View>
);

const styles = StyleSheet.create({
  statLabel: { fontFamily: 'MonaSans_400Regular' },
  statValue: { fontFamily: 'MonaSans_600SemiBold', fontWeight: 'normal' },
});

const ProductRow = ({
  product,
  isLoading,
  onPress,
  stacked,
}: {
  product: EarnProduct;
  isLoading: boolean;
  onPress: () => void;
  stacked: boolean;
}) => {
  const name = yieldProductName(product.type);
  const token = yieldVault(product.type).vaultToken;
  // Each product in its own currency: euros for EUR Yield, dollars for the rest.
  const isEur = isEurVault(product.type);
  const value = isEur ? product.valueEur : product.valueUsd;
  const locked = (product.lockedFuse ?? 0) > 0;
  // A stock position reads in the stock it is held in (AAPLc), not in its shares.
  const stock = getStockVault(product.type);
  // Stock shares are a position even when the stock has no price to value them at: the
  // row then shows an unknown value over the amount held, never the empty-row chevron.
  const hasStockShares = stock !== undefined && product.shareAmount > 0;
  const funded = !isLoading && ((value ?? 0) > 0 || hasStockShares);
  const holding =
    stock && product.underlyingAmount !== undefined
      ? `${formatTokenAmount(product.underlyingAmount)} ${stock.stockToken.symbol}`
      : `${formatTokenAmount(product.shareAmount)} ${token}`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${name}`}
      onPress={onPress}
      className={cn(
        'gap-3 px-4 py-[14px] active:bg-white/5',
        stacked ? 'items-start' : 'flex-row items-center',
      )}
    >
      <YieldIcon vaultType={product.type} />
      <View className={cn('min-w-0 items-start gap-[5px]', !stacked && 'flex-1')}>
        <Text
          className="text-[16px] font-semibold leading-5 text-white"
          numberOfLines={stacked ? undefined : 1}
        >
          {name}
        </Text>
        <ApyTag
          apy={product.apy}
          isLoading={product.isApyLoading}
          emptyLabel={isEur || stock ? '0.0% APY' : undefined}
        />
      </View>
      {isLoading ? (
        <Skeleton className="h-5 w-20 rounded-md bg-white/10" />
      ) : funded ? (
        <View className={cn('gap-[5px]', stacked ? 'w-full items-start' : 'shrink-0 items-end')}>
          <Text
            className={cn('text-[16px] font-semibold leading-5 text-white', stacked && 'w-full')}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {formatYieldAmount((value ?? 0) > 0 ? value : undefined, product.type)}
          </Text>
          <View className="flex-row items-center gap-1">
            {locked ? <LockIcon /> : null}
            <Text className="shrink text-[13px] leading-[17px] text-white/50">
              {locked ? `${formatNumber(product.lockedFuse ?? 0, 0)} FUSE locked` : holding}
            </Text>
          </View>
        </View>
      ) : (
        // Nothing in it yet: the row is a way in.
        <ChevronRight size={16} strokeWidth={1.6} color="rgba(255,255,255,0.35)" />
      )}
    </Pressable>
  );
};

export interface EarnViewProps {
  isLoading: boolean;
  /** Everything in Earn, locked FUSE included. Undefined while it loads. */
  total: number | undefined;
  /** "4.5% avg APY" once funded, "Up to 7.5% APY" before. Undefined while rates load. */
  apyLabel: string | undefined;
  /** Interest since the first deposit, all products. Undefined while it loads. */
  totalEarned: number | undefined;
  /** Interest added over the last 30 days. Undefined while it loads. */
  past30: number | undefined;
  products: EarnProduct[];
  onOpenProduct: (type: VaultType) => void;
  /** The Yield boost row, embedded in the summary on the refreshed Earn tab. */
  boost?: ReactNode;
  /** The "Hold in Earn" tier nudge. */
  tierBanner?: ReactNode;
  /**
   * The Stocks section under Yields (Figma 30349:14358). Stock products passed in
   * `products` are left out of Yields either way: they are listed there.
   */
  stocks?: ReactNode;
  uiRefresh?: boolean;
}

/**
 * The Earn tab (Figma 28551:5563 funded, 28551:5695 nothing deposited), laid out like a
 * savings account: what you hold and its rate, two actions, what it has earned, then one
 * row per product. Data comes in as props so the screen can be checked with any balance.
 */
export default function EarnView({
  isLoading,
  total,
  apyLabel,
  totalEarned,
  past30,
  products,
  onOpenProduct,
  boost,
  tierBanner,
  stocks,
  uiRefresh = false,
}: EarnViewProps) {
  const yields = products.filter(product => !isStockVaultType(product.type));
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale >= ACCESSIBILITY_TEXT_SCALE;
  const statDivider = stacked ? 'h-px w-full' : 'w-px';
  const isFunded = !isLoading && (total ?? 0) > 0;
  const showStartEarning = !isLoading && !isFunded;
  const totalEarnedLabel = !isFunded
    ? formatYieldUsd(0)
    : totalEarned === undefined
      ? undefined
      : formatYieldUsd(totalEarned);
  const past30Label = !isFunded
    ? formatYieldUsd(0)
    : past30 === undefined
      ? undefined
      : `${past30 > 0 ? '+' : ''}${formatYieldUsd(past30)}`;

  return (
    <>
      <TabSummary
        headline={
          <TabSummaryHeadline
            label={
              // Remount the iOS label when Dynamic Type changes so it is measured again.
              <Text
                key={Platform.OS === 'ios' ? fontScale : undefined}
                className={`${TAB_SUMMARY_LABEL} w-full text-center`}
              >
                Total in Earn
              </Text>
            }
            value={
              isLoading || total === undefined ? (
                <Skeleton className="h-[54px] w-[215px] rounded-xl bg-white/10" />
              ) : (
                <BalanceAmount balance={total} />
              )
            }
            badge={
              apyLabel === undefined ? (
                <Skeleton className="h-8 w-[120px] rounded-full bg-white/10" />
              ) : (
                <View className={`${TAB_SUMMARY_BADGE} bg-brand/15`}>
                  <CheckDot />
                  <Text className={`${TAB_SUMMARY_BADGE_LABEL} text-brand`}>{apyLabel}</Text>
                </View>
              )
            }
          />
        }
        actions={
          showStartEarning ? (
            <StartEarningButton vaultType={VaultType.USDC} variant="tab" source="earn_start" />
          ) : uiRefresh ? null : isLoading ? (
            <TabSummaryActionSkeleton count={2} />
          ) : (
            <SavingsFundedActions vaultType={VaultType.USDC} variant="tab" />
          )
        }
      />

      <View
        key={fontScale}
        className="mx-auto mt-6 w-full max-w-[419px] gap-6 px-4 pb-[140px] web:md:max-w-[40rem]"
      >
        {uiRefresh ? (
          <>
            <GreenStatsCard>
              <View className={cn('min-h-24', !stacked && 'flex-row')}>
                <RefreshedStat value={totalEarnedLabel} label="Total earned" stacked={stacked} />
                <View className={cn(statDivider, 'bg-white/10')} />
                <RefreshedStat value={past30Label} label="Last 30 days" stacked={stacked} />
              </View>
              {boost}
            </GreenStatsCard>
            {tierBanner}
          </>
        ) : (
          <View className="gap-3">
            <Text className="text-[16px] leading-5 text-white/50">Balances</Text>
            <View
              className={cn(
                'rounded-[20px] bg-[#1C1C1C] py-4',
                !stacked && 'flex-row items-center',
              )}
            >
              <Stat
                value={totalEarnedLabel}
                label="Total earned"
                positive={isFunded && (totalEarned ?? 0) > 0}
                stacked={stacked}
              />
              <View className={cn(statDivider, 'bg-[#2A2A2A]', !stacked && 'h-9')} />
              <Stat
                value={past30Label}
                label="Last 30 days"
                positive={isFunded && (past30 ?? 0) > 0}
                stacked={stacked}
              />
              <View className={cn(statDivider, 'bg-[#2A2A2A]', !stacked && 'h-9')} />
              <Stat value="Daily" label="Interest added" stacked={stacked} />
            </View>
          </View>
        )}

        <View className="gap-3">
          <Text className="text-[16px] leading-5 text-white/50">Yields</Text>
          <View className="overflow-hidden rounded-[20px] bg-[#1C1C1C]">
            {yields.map((product, index) => (
              <Fragment key={product.type}>
                {index > 0 && <View className="h-px bg-[#2A2A2A]" />}
                <ProductRow
                  product={product}
                  isLoading={isLoading}
                  stacked={stacked}
                  onPress={() => onOpenProduct(product.type)}
                />
              </Fragment>
            ))}
          </View>
        </View>

        {stocks}

        {!uiRefresh && (
          <>
            {tierBanner}
            {boost}
          </>
        )}

        <Text className="px-4 text-center text-[13px] leading-[18px] text-white/40">
          APY is after fees and changes with the market. It is not guaranteed.
          {stocks ? ' Stock prices can go up or down.' : ''}
        </Text>
      </View>
    </>
  );
}
