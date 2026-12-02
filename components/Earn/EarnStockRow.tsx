import { type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import Skeleton from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { type StockVault } from '@/constants/stockVaults';
import { cn } from '@/lib/utils';

import YieldIcon from './YieldIcon';

const UP = 'text-[#94F27F]';
const DOWN = 'text-[#FF7B72]';

/** `$271.40`, or `—` with no price. */
export const formatStockPrice = (price: number | undefined) =>
  price === undefined || !Number.isFinite(price) || price <= 0
    ? '—'
    : `$${price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** `+1.24% today` / `−0.86% today`, coloured by direction. */
export const StockChange = ({ percent }: { percent: number }) => (
  <Text className={cn('text-[13px] leading-[17px]', percent < 0 ? DOWN : UP)} numberOfLines={1}>
    {`${percent < 0 ? '−' : '+'}${Math.abs(percent).toFixed(2)}% today`}
  </Text>
);

/**
 * One stock in the Stocks lists (Figma "Stock row", 30349:14461): ticker badge, the
 * company, a line under it (the APY tag, or what is held), and a price or value with a
 * line under that. Used on the Earn tab and the Stocks page.
 */
export default function EarnStockRow({
  stock,
  title = stock.displayName,
  sub,
  value,
  valueSub,
  isLoading,
  onPress,
}: {
  stock: StockVault;
  /** The row's name: the company for its stock token (`Apple`), `AAPL Yield` for its yield. */
  title?: string;
  /** Under the name: the APY tag, or an amount held. */
  sub: ReactNode;
  /** The price or the position's value. */
  value: string;
  /** Under the value: the day's change, or an amount held. */
  valueSub?: ReactNode;
  isLoading?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${title}`}
      onPress={onPress}
      className="flex-row items-center gap-3 px-4 py-[14px] active:bg-white/5"
    >
      <YieldIcon vaultType={stock.type} />
      <View className="min-w-0 flex-1 items-start gap-[5px]">
        <Text className="text-[16px] font-semibold leading-5 text-white" numberOfLines={1}>
          {title}
        </Text>
        {sub}
      </View>
      {isLoading ? (
        <Skeleton className="h-5 w-20 rounded-md bg-white/10" />
      ) : (
        <View className="shrink-0 items-end gap-[5px]">
          <Text className="text-[16px] font-semibold leading-5 text-white">{value}</Text>
          {valueSub}
        </View>
      )}
    </Pressable>
  );
}

/** Grey text under a name or value: `0.5 AAPLc`. */
export const StockRowNote = ({ children }: { children: string }) => (
  <Text className="text-[13px] leading-[17px] text-white/50" numberOfLines={1}>
    {children}
  </Text>
);
