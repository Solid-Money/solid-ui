import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';

import { BALANCE_VALUE_STYLE, BalanceAmount } from '@/components/BalanceHeadline';
import {
  TAB_SUMMARY_BADGE,
  TAB_SUMMARY_BADGE_LABEL,
  TAB_SUMMARY_LABEL,
  TabSummaryHeadline,
} from '@/components/TabSummary';
import { Text } from '@/components/ui/text';
import { formatRewardUsd } from '@/lib/cashbackAsset';
import { getTierDisplayName } from '@/lib/tierNames';
import { RewardsTier, TierTrial } from '@/lib/types';
import { cn, formatNumber } from '@/lib/utils';

import TierTrialPill from './TierTrialPill';

const tierChevron = require('@/assets/images/rewards-tiers/tier-headline-chevron.svg');
const TOTAL_REWARDS_LABEL = 'Total rewards';

interface TierHeadlineProps {
  tier: RewardsTier;
  points: number;
  trial?: TierTrial | null;
  /** Opens the tier membership sheet. */
  onPressTier?: () => void;
  onPressPoints?: () => void;
  claim?: { totalUsd: number; onPress: () => void };
}

const TierHeadline = ({
  tier,
  points,
  trial,
  onPressTier,
  onPressPoints,
  claim,
}: TierHeadlineProps) => {
  const tierName = getTierDisplayName(tier);
  const formattedPoints = formatNumber(points, 2, 0);
  const activeTrial = trial?.status === 'active' ? trial : undefined;
  const headingButton = claim
    ? {
        onPress: claim.onPress,
        accessibilityLabel: `${TOTAL_REWARDS_LABEL}, ${formatRewardUsd(claim.totalUsd)}`,
        accessibilityHint: 'Opens the rewards breakdown',
      }
    : onPressTier && {
        onPress: onPressTier,
        accessibilityLabel: `Your tier, ${tierName}`,
        accessibilityHint: 'Opens tier membership',
      };
  const badgeClassName = cn(
    TAB_SUMMARY_BADGE,
    'justify-center bg-[#1c1c1c]',
    claim && 'min-h-[35px] gap-[5px] px-4',
  );
  const badgeLabelClassName = claim ? 'text-base' : TAB_SUMMARY_BADGE_LABEL;
  const PointsBadge = onPressPoints ? Pressable : View;

  return (
    <TabSummaryHeadline
      headingButton={headingButton}
      label={
        claim ? (
          <Text className={TAB_SUMMARY_LABEL}>{TOTAL_REWARDS_LABEL}</Text>
        ) : (
          <View className="flex-row items-center gap-1">
            <Text className={TAB_SUMMARY_LABEL}>Your tier</Text>
            <View className="size-4 items-center justify-center">
              <Image source={tierChevron} alt="" style={[styles.chevron, styles.tierOffset]} />
            </View>
          </View>
        )
      }
      value={
        claim ? (
          <BalanceAmount balance={claim.totalUsd} fitToWidth />
        ) : (
          <Text
            className="max-w-full font-semibold"
            style={BALANCE_VALUE_STYLE}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {tierName}
          </Text>
        )
      }
      badge={
        <View
          className={cn(
            'max-w-full flex-row items-stretch justify-center gap-2',
            claim && 'flex-wrap',
          )}
        >
          {claim && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${tierName} membership`}
              onPress={onPressTier}
              className={cn(badgeClassName, 'active:opacity-70')}
            >
              <Text className={cn(badgeLabelClassName, 'font-semibold text-white')}>
                {tierName}
              </Text>
              <View className="size-4 items-center justify-center">
                <Image source={tierChevron} alt="" style={styles.chevron} />
              </View>
            </Pressable>
          )}
          {activeTrial && <TierTrialPill trial={activeTrial} variant="paired" />}
          <PointsBadge
            accessibilityRole={onPressPoints ? 'button' : undefined}
            accessibilityLabel={onPressPoints ? `${formattedPoints} points` : undefined}
            accessibilityHint={onPressPoints ? 'Opens your points details' : undefined}
            hitSlop={onPressPoints ? 5 : undefined}
            onPress={onPressPoints}
            className={cn(
              badgeClassName,
              claim ? 'max-w-full' : 'flex-wrap content-center',
              activeTrial && 'min-w-0 shrink px-2',
              onPressPoints && 'active:opacity-70 web:cursor-pointer',
            )}
          >
            {claim ? (
              <Text
                className="min-w-0 shrink text-base text-white/70"
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                <Text className="font-semibold text-white">{formattedPoints}</Text>
                {' Points'}
              </Text>
            ) : (
              <>
                <Text className={cn(badgeLabelClassName, 'font-semibold text-white')}>
                  {formattedPoints}
                </Text>
                <Text className={cn(badgeLabelClassName, 'text-white/70')}>Points</Text>
              </>
            )}
            {onPressPoints && (
              <View className="size-4 items-center justify-center">
                <Image source={tierChevron} alt="" style={styles.chevron} />
              </View>
            )}
          </PointsBadge>
        </View>
      }
    />
  );
};

const styles = StyleSheet.create({
  chevron: { width: 5.16667, height: 9.16667 },
  tierOffset: { transform: [{ translateY: 2 }] },
});

export default TierHeadline;
