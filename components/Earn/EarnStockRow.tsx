import { Pressable, View } from 'react-native';

import {
  formatSignedPercent,
  formatSignedUsd,
  formatStockUsd,
} from '@/components/Stocks/StockPage/format';
import Skeleton from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

import { ApyTag } from './EarnChips';
import { type StockListing } from './stockHoldings';
import YieldIcon from './YieldIcon';
import { formatYieldUsd } from './yieldProducts';

const UP = 'text-[#94F27F]';
const DOWN = 'text-[#FF7B72]';

const Change = ({
  label,
  isDown,
  numberOfLines = 1,
}: {
  label: string;
  isDown: boolean;
  numberOfLines?: number;
}) => (
  <Text
    className={cn('text-right text-[13px] leading-[17px]', isDown ? DOWN : UP)}
    numberOfLines={numberOfLines}
  >
    {label}
  </Text>
);

export const StockChange = ({ percent }: { percent: number }) => (
  <Change label={`${formatSignedPercent(percent)} today`} isDown={percent < 0} />
);

/** The same holding or quote row on Earn and All stocks. */
export default function EarnStockRow({
  listing: { stock, product, quote, position, unrealizedReturn },
  isLoading: isLoadingQuote,
  onPress,
}: {
  listing: StockListing;
  isLoading?: boolean;
  onPress: () => void;
}) {
  const valueUsd = position ? position.valueUsd : quote?.priceUsd;
  const value = position ? formatYieldUsd(valueUsd) : formatStockUsd(valueUsd);
  const isLoading = isLoadingQuote && valueUsd === undefined;
  const returnLabel = unrealizedReturn
    ? `${formatSignedUsd(unrealizedReturn.gainUsd)} (${formatSignedPercent(unrealizedReturn.gainPercent, 1)})`
    : undefined;
  const dayChange = quote?.changePercent;
  const hasDayChange = dayChange !== undefined && Number.isFinite(dayChange);
  const details: string[] = [stock.ticker];
  if (valueUsd !== undefined) details.push(`${position ? 'Position value' : 'Price'} ${value}`);
  if (returnLabel) details.push(`Unrealized return ${returnLabel} on what you bought`);
  if (!position && hasDayChange) details.push(`${formatSignedPercent(dayChange)} today`);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${stock.displayName}`}
      accessibilityHint={details.join('. ')}
      onPress={onPress}
      className="flex-row items-center gap-3 px-4 py-[14px] active:bg-white/5"
    >
      <YieldIcon vaultType={stock.type} />
      <View className="min-w-0 flex-1 items-start gap-1">
        <View className="w-full flex-row flex-wrap items-center gap-x-[6px] gap-y-0.5">
          <Text
            className="max-w-full text-[16px] font-semibold leading-5 text-white"
            numberOfLines={1}
          >
            {stock.displayName}
          </Text>
          {product && <ApyTag apy={product.apy} isLoading={product.isApyLoading} />}
        </View>
        <Text className="text-[13px] leading-[17px] text-white/50">{stock.ticker}</Text>
      </View>
      {isLoading ? (
        <Skeleton className="h-5 w-20 rounded-md bg-white/10" />
      ) : (
        <View className="max-w-[48%] shrink-0 items-end gap-1">
          <Text className="text-right text-[16px] font-semibold leading-5 text-white">{value}</Text>
          {unrealizedReturn && (
            <Change
              label={`${returnLabel} all\u00a0time`}
              isDown={unrealizedReturn.gainUsd < 0}
              numberOfLines={2}
            />
          )}
          {!position && hasDayChange && <StockChange percent={dayChange} />}
        </View>
      )}
    </Pressable>
  );
}
