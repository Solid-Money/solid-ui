import { ReactNode } from 'react';
import { Pressable, PressableProps, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { formatBalanceUSD } from '@/lib/utils';

export const HIDDEN_AMOUNT = '••••';
export const assetAmountLabel = (amount: number | undefined, hidden = false) =>
  hidden
    ? HIDDEN_AMOUNT
    : amount === undefined
      ? '—'
      : `${amount < 0 ? '−' : ''}${formatBalanceUSD(Math.abs(amount))}`;

export default function AssetRow({
  title,
  subtitle,
  icon,
  value,
  isEarning = false,
  apy,
  hidden = false,
  detail,
  trailing,
  summary = false,
  onPress,
  accessibilityLabel = `View ${title}`,
  accessibilityState,
}: {
  title: string;
  subtitle?: ReactNode;
  icon: ReactNode;
  value: number | undefined;
  isEarning?: boolean;
  apy?: number;
  hidden?: boolean;
  detail?: string;
  /** Replaces the amount column, e.g. the new user's "Start" on Earn. */
  trailing?: ReactNode;
  /** The condensed row on the Home Assets card. */
  summary?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityState?: PressableProps['accessibilityState'];
}) {
  const titleClassName = `text-[16px] font-semibold text-white${summary ? ' web:[font-synthesis:none]' : ''}`;
  const rowClassName = 'flex-row items-center gap-[12px] px-[16px] py-[14px]';
  const content = (
    <>
      {icon}
      <View className="min-w-0 flex-1 gap-[3px]">
        <View className="flex-row flex-wrap items-center gap-x-[6px] gap-y-[2px]">
          <Text
            className={titleClassName}
            numberOfLines={1}
            style={summary ? styles.summaryTitle : undefined}
          >
            {title}
          </Text>
          {isEarning && (
            <Text className="text-[12px] font-medium text-[#94F27F]">
              {apy !== undefined && Number.isFinite(apy) && apy >= 0
                ? `${apy.toFixed(1)}% APY`
                : 'APY —'}
            </Text>
          )}
        </View>
        {subtitle && (
          <Text
            className="text-[14px] font-normal text-white/60"
            numberOfLines={summary ? 1 : undefined}
            style={summary ? styles.summarySubtitle : undefined}
          >
            {subtitle}
          </Text>
        )}
      </View>
      {trailing ?? (
        <View className="shrink-0 items-end gap-[3px]">
          <Text className={titleClassName} style={summary ? styles.summaryTitle : undefined}>
            {assetAmountLabel(value, hidden)}
          </Text>
          {detail && <Text className="text-[13px] font-normal text-[#94F27F]">{detail}</Text>}
        </View>
      )}
    </>
  );
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={accessibilityState}
      onPress={onPress}
      className={`${rowClassName} active:bg-white/5`}
    >
      {content}
    </Pressable>
  ) : (
    <View className={rowClassName}>{content}</View>
  );
}

const styles = StyleSheet.create({
  summaryTitle: { fontFamily: 'MonaSans_600SemiBold', lineHeight: 23 },
  summarySubtitle: { fontFamily: 'MonaSans_400Regular', lineHeight: 20 },
});
