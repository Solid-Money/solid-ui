import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';

import { BALANCE_VALUE_STYLE } from '@/components/BalanceHeadline';
import {
  TAB_SUMMARY_BADGE,
  TAB_SUMMARY_BADGE_LABEL,
  TAB_SUMMARY_LABEL,
  TabSummaryHeadline,
} from '@/components/TabSummary';
import { Text } from '@/components/ui/text';
import { getTierDisplayName } from '@/lib/tierNames';
import { RewardsTier, TierTrial } from '@/lib/types';
import { cn, formatNumber } from '@/lib/utils';

import TierTrialPill from './TierTrialPill';

const tierChevron = require('@/assets/images/rewards-tiers/tier-headline-chevron.svg');

interface TierHeadlineProps {
  tier: RewardsTier;
  points: number;
  trial?: TierTrial | null;
  /** Opens the tier membership sheet. */
  onPressTier?: () => void;
}

const TierHeadline = ({ tier, points, trial, onPressTier }: TierHeadlineProps) => {
  const tierName = getTierDisplayName(tier);
  const activeTrial = trial?.status === 'active' ? trial : undefined;

  return (
    <TabSummaryHeadline
      headingButton={
        onPressTier && {
          onPress: onPressTier,
          accessibilityLabel: `Your tier, ${tierName}`,
          accessibilityHint: 'Opens tier membership',
        }
      }
      label={
        <View className="flex-row items-center gap-1">
          <Text className={TAB_SUMMARY_LABEL}>Your tier</Text>
          <View className="size-4 items-center justify-center">
            <Image source={tierChevron} alt="" style={styles.chevron} />
          </View>
        </View>
      }
      value={
        <Text
          className="w-full text-center font-semibold"
          style={BALANCE_VALUE_STYLE}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {tierName}
        </Text>
      }
      badge={
        <View className="max-w-full flex-row flex-wrap items-stretch justify-center gap-2">
          {activeTrial && <TierTrialPill trial={activeTrial} variant="paired" />}
          <View
            className={cn(
              TAB_SUMMARY_BADGE,
              'flex-wrap content-center justify-center bg-[#1c1c1c]',
              activeTrial && 'min-w-0 shrink px-2',
            )}
          >
            <Text className={cn(TAB_SUMMARY_BADGE_LABEL, 'font-semibold text-white')}>
              {formatNumber(points, 2, 0)}
            </Text>
            <Text className={cn(TAB_SUMMARY_BADGE_LABEL, 'font-normal text-white/70')}>Points</Text>
          </View>
        </View>
      }
    />
  );
};

const styles = StyleSheet.create({
  chevron: { width: 5.16667, height: 9.16667, transform: [{ translateY: 2 }] },
});

export default TierHeadline;
