import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';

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
  const pointsTextStyle = activeTrial ? [styles.label, styles.pairedLabel] : styles.label;

  return (
    <View className="items-center pt-2">
      <Pressable
        accessibilityRole={onPressTier ? 'button' : undefined}
        accessibilityLabel={onPressTier ? `Your tier, ${tierName}` : undefined}
        accessibilityHint={onPressTier ? 'Opens tier membership' : undefined}
        onPress={onPressTier}
        disabled={!onPressTier}
        hitSlop={{ top: 8, bottom: 0, left: 8, right: 8 }}
        className="items-center transition-opacity active:opacity-70"
      >
        <View className="flex-row items-center gap-1">
          <Text className="text-white/70" style={styles.label}>
            Your tier
          </Text>
          <View className="size-4 items-center justify-center">
            <Image source={tierChevron} alt="" style={styles.chevron} />
          </View>
        </View>
        <Text className="font-semibold text-white" style={styles.tier}>
          {tierName}
        </Text>
      </Pressable>
      <View
        className={cn(
          'mt-[6px] flex-row items-stretch justify-center',
          activeTrial && 'max-w-full gap-2 px-4',
        )}
      >
        {activeTrial && <TierTrialPill trial={activeTrial} variant="paired" />}
        <View
          className={cn(
            'min-h-[35px] flex-row flex-wrap content-center items-center justify-center gap-x-[5px] rounded-full bg-[#1c1c1c] py-[6px]',
            activeTrial ? 'min-w-0 shrink px-2' : 'px-4',
          )}
        >
          <Text className="font-semibold text-white" style={[pointsTextStyle, styles.points]}>
            {formatNumber(points, 2, 0)}
          </Text>
          <Text className="text-white/70" style={pointsTextStyle}>
            Points
          </Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  label: { fontFamily: 'MonaSans_400Regular', fontSize: 16, lineHeight: 23 },
  pairedLabel: { fontSize: 14, lineHeight: 20 },
  chevron: { width: 5.16667, height: 9.16667 },
  tier: { fontFamily: 'MonaSans_600SemiBold', fontSize: 45, lineHeight: 63 },
  points: { fontFamily: 'MonaSans_600SemiBold' },
});

export default TierHeadline;
