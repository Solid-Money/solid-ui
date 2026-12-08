import { type ComponentProps, type ReactNode } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';

import Skeleton from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

export const TAB_SUMMARY_LABEL = 'text-[16px] font-medium leading-6 text-muted-foreground';
export const TAB_SUMMARY_BADGE = 'min-h-8 flex-row items-center gap-1.5 rounded-full px-3';
export const TAB_SUMMARY_BADGE_LABEL = 'text-[14px] font-medium leading-5';
export const TAB_SUMMARY_ACTION_ROW = 'flex-row items-center gap-3 px-4';
export const TAB_SUMMARY_ACTION_HEIGHT = 'h-14';
// The balance line box adds about 4 px below its digits. A visible badge keeps
// the usual 24 px between the badge row and the actions.
export const TAB_SUMMARY_BALANCE_GAP = 'gap-[36px]';
export const TAB_SUMMARY_BALANCE_BADGE_MARGIN = '-mb-3';

export const useCompactTabSummaryActions = () => {
  const { width } = useWindowDimensions();
  // Fit the three Wallet actions on small screens and match their labels across tabs.
  return width > 0 && width < 400;
};

export const TabSummaryActionButton = ({
  label,
  primary = false,
  icon,
  trailing,
  className,
  ...props
}: ComponentProps<typeof Pressable> & {
  label: string;
  primary?: boolean;
  icon?: ReactNode;
  trailing?: ReactNode;
}) => {
  const compact = useCompactTabSummaryActions();
  const { fontScale } = useWindowDimensions();

  return (
    <Pressable
      accessibilityRole="button"
      {...props}
      className={cn(
        TAB_SUMMARY_ACTION_HEIGHT,
        'flex-row items-center justify-center rounded-full transition-all active:scale-95 active:opacity-80',
        compact ? 'gap-1.5 px-1.5' : 'gap-2 px-4',
        primary ? 'bg-white' : 'bg-[#1C1C1C]',
        className,
      )}
    >
      {icon}
      <Text
        key={fontScale}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.85}
        maxFontSizeMultiplier={1.2}
        className={cn(
          'native:min-w-0 native:shrink font-semibold',
          compact ? 'text-[14px] leading-5' : 'text-[16px] leading-6',
          primary ? 'text-black' : 'text-white',
        )}
      >
        {label}
      </Text>
      {trailing}
    </Pressable>
  );
};

export const TabSummary = ({
  headline,
  actions,
  className,
}: {
  headline: ReactNode;
  actions: ReactNode;
  className?: string;
}) => (
  <View className={cn('gap-6', className)}>
    {headline}
    {actions}
  </View>
);

export const TabSummaryBadgeRow = ({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) => {
  const { fontScale } = useWindowDimensions();

  return (
    <View
      className={cn('w-full items-center justify-center', className)}
      style={{ minHeight: Math.max(32, 20 * fontScale) }}
    >
      {children}
    </View>
  );
};

export const TabSummaryHeadline = ({
  label,
  value,
  badge,
  badgeRow = <TabSummaryBadgeRow>{badge}</TabSummaryBadgeRow>,
  headingButton,
}: {
  label: ReactNode;
  value: ReactNode;
  badge?: ReactNode;
  /** Overrides the reserved badge row. Pass null to omit it. */
  badgeRow?: ReactNode;
  headingButton?: {
    onPress: () => void;
    accessibilityLabel: string;
    accessibilityHint: string;
  };
}) => {
  const { fontScale } = useWindowDimensions();
  const Heading = headingButton ? Pressable : View;

  return (
    // iOS can reuse the previous text measurements when Dynamic Type changes in place.
    <View key={fontScale} className="items-center gap-3 px-4 pt-2">
      <Heading
        className={cn(
          'w-full items-center gap-0',
          headingButton && 'transition-opacity active:opacity-70',
        )}
        accessibilityRole={headingButton ? 'button' : undefined}
        {...headingButton}
      >
        <View className="w-full items-center justify-center" style={{ minHeight: 24 * fontScale }}>
          {label}
        </View>
        {/* Rolling digits need room to animate without changing the layout. */}
        <View className="min-h-[54px] w-full items-center justify-center">{value}</View>
      </Heading>
      {badgeRow}
    </View>
  );
};

export const TabSummaryActionSkeleton = ({ count }: { count: number }) => (
  <View className={TAB_SUMMARY_ACTION_ROW}>
    {Array.from({ length: count }, (_, index) => (
      <Skeleton key={index} className={`${TAB_SUMMARY_ACTION_HEIGHT} flex-1 rounded-full`} />
    ))}
  </View>
);
