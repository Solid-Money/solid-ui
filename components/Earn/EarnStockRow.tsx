import { Pressable, View } from 'react-native';

import {
  formatShares,
  formatSignedPercent,
  formatSignedUsd,
  formatStockUsd,
} from '@/components/Stocks/StockPage/format';
import Skeleton from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { formatTokenAmount } from '@/lib/portfolio';
import { cn } from '@/lib/utils';

import { ApyTag } from './EarnChips';
import { type StockListing } from './stockHoldings';
import YieldIcon from './YieldIcon';
import { formatYieldUsd } from './yieldProducts';

const UP = 'text-[#94F27F]';
const DOWN = 'text-[#FF7B72]';

const DayChange = ({ label, isDown }: { label: string; isDown: boolean }) => (
  <Text className={cn('text-[13px] leading-[17px]', isDown ? DOWN : UP)} numberOfLines={1}>
    {label}
  </Text>
);

export const StockChange = ({ percent }: { percent: number }) => (
  <DayChange label={`${formatSignedPercent(percent)} today`} isDown={percent < 0} />
);

const shareCount = (units: number) =>
  units < 0.0001 ? formatTokenAmount(units) : formatShares(units);

/** The same holding or quote row on Earn and All stocks. */
export default function EarnStockRow({
  listing: { stock, product, quote, position },
  isLoading,
  onPress,
}: {
  listing: StockListing;
  isLoading?: boolean;
  onPress: () => void;
}) {
  const walletUnits = position?.walletUnits ?? 0;
  const units = position?.units ?? 0;
  const isEarning = !!product && units > 0 && walletUnits === 0;
  const holding =
    product && walletUnits > 0
      ? `${shareCount(walletUnits)} not earning`
      : units > 0
        ? `${shareCount(units)} ${units === 1 ? 'share' : 'shares'}`
        : undefined;
  const change = position
    ? units > 0 && quote?.changeUsd !== undefined
      ? quote.changeUsd * units
      : undefined
    : quote?.changePercent;
  const dayChange =
    change !== undefined && Number.isFinite(change)
      ? `${position ? formatSignedUsd(change) : formatSignedPercent(change)} today`
      : undefined;
  const value = position ? formatYieldUsd(position.valueUsd) : formatStockUsd(quote?.priceUsd);
  const positionHint = position
    ? [
        holding,
        !product && 'No yield',
        isEarning && 'All shares earning',
        !isLoading && position.valueUsd !== undefined && `Position value ${value}`,
        !isLoading && dayChange,
      ]
        .filter(Boolean)
        .join('. ')
    : undefined;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${stock.displayName}`}
      accessibilityHint={positionHint}
      onPress={onPress}
      className="flex-row items-center gap-3 px-4 py-[14px] active:bg-white/5"
    >
      <YieldIcon vaultType={stock.type} />
      <View className="min-w-0 flex-1 items-start gap-[5px]">
        <Text className="text-[16px] font-semibold leading-5 text-white" numberOfLines={1}>
          {stock.displayName}
        </Text>
        <View className="max-w-full flex-row flex-wrap items-center gap-x-[6px] gap-y-0.5">
          {product ? (
            <ApyTag
              apy={product.apy}
              isLoading={product.isApyLoading}
              emptyLabel="0.0% APY"
              isEarning={isEarning}
            />
          ) : (
            <View className="rounded-[6px] bg-white/[0.08] px-[6px] py-[1px]">
              <Text className="text-[12px] font-medium leading-[16px] text-white/60">No yield</Text>
            </View>
          )}
          {holding && <Text className="text-[13px] leading-[17px] text-white/50">{holding}</Text>}
        </View>
      </View>
      {isLoading ? (
        <Skeleton className="h-5 w-20 rounded-md bg-white/10" />
      ) : (
        <View className="shrink-0 items-end gap-[5px]">
          <Text className="text-[16px] font-semibold leading-5 text-white">{value}</Text>
          {dayChange && change !== undefined && <DayChange label={dayChange} isDown={change < 0} />}
        </View>
      )}
    </Pressable>
  );
}
