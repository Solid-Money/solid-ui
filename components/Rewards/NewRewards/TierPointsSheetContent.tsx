import { View } from 'react-native';
import { Image } from 'expo-image';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useRewardsConfig } from '@/hooks/useRewards';
import { type AssetPath, getAsset } from '@/lib/assets';
import { holdPointsCopy, movePointsCopy } from '@/lib/rewardsPoints';
import { getTierDisplayName } from '@/lib/tierNames';
import { cn, formatNumber } from '@/lib/utils';

import PointsDrawerStarAnimation from './PointsDrawerStarAnimation';
import { getPointsProgressPercent, PointsProgress } from './TierUpgradeCard';

import type { TierPointsSummary } from './TierPointsSheet.types';

interface TierPointsSheetContentProps {
  animationSession: number;
  onClose: () => void;
  summary?: TierPointsSummary;
  /**
   * Bottom-sheet presentation: adds the top padding that clears the sheet's drag
   * handle. False inside a modal, which brings its own padding.
   */
  isSheet?: boolean;
}

interface PointsMethod {
  title: string;
  description: string;
  icon: {
    asset: AssetPath;
    height: number;
    width: number;
  };
}

const POINTS_METHODS: PointsMethod[] = [
  {
    title: 'Hold money, earn points',
    description: holdPointsCopy(),
    icon: {
      asset: 'images/rewards-tiers/points-save.svg',
      width: 19.4179,
      height: 22.5652,
    },
  },
  {
    title: 'Move money, earn points',
    description: movePointsCopy(),
    icon: {
      asset: 'images/rewards-tiers/points-swap.svg',
      width: 27.4014,
      height: 26.776,
    },
  },
];

const PointsMethodRow = ({ method }: { method: PointsMethod }) => {
  return (
    <View className="flex-row items-start gap-4 overflow-hidden">
      <View className="h-[49px] w-[50px] shrink-0 items-center justify-center rounded-full bg-white/10">
        <Image
          source={getAsset(method.icon.asset)}
          alt=""
          contentFit="fill"
          style={{ width: method.icon.width, height: method.icon.height }}
        />
      </View>
      <View className="flex-1 gap-[6px] overflow-hidden">
        <Text
          className="text-white"
          style={{
            fontFamily: 'MonaSans_600SemiBold',
            fontSize: 16,
            lineHeight: 19,
          }}
        >
          {method.title}
        </Text>
        <Text
          className="text-white/70"
          style={{
            fontFamily: 'MonaSans_500Medium',
            fontSize: 14,
            lineHeight: 19,
          }}
        >
          {method.description}
        </Text>
      </View>
    </View>
  );
};

const PointsBalance = ({ totalPoints, progress }: TierPointsSummary) => (
  <View className="mt-3 w-full max-w-[352px] items-center gap-1">
    <Text accessibilityRole="header" className="text-center text-base font-medium text-white/70">
      Your points
    </Text>
    <Text className="text-center text-[36px] font-semibold leading-[42px] text-white">
      {formatNumber(totalPoints, 2, 0)}
    </Text>
    {progress ? (
      <View className="mt-3 w-full gap-2 rounded-2xl bg-white/5 px-4 py-3">
        <Text className="text-sm font-medium text-white">
          {getTierDisplayName(progress.nextTier)} progress
        </Text>
        <View className="flex-row">
          <PointsProgress percent={getPointsProgressPercent(totalPoints, progress.targetPoints)} />
        </View>
        <Text className="text-sm text-white/70">
          {formatNumber(totalPoints, 2, 0)} of {formatNumber(progress.targetPoints, 2, 0)} points
        </Text>
      </View>
    ) : null}
  </View>
);

const TierPointsSheetContent = ({
  animationSession,
  onClose,
  isSheet = true,
  summary,
}: TierPointsSheetContentProps) => {
  // The rates as the backend sets them; the shipped ones until it answers.
  const { data: config } = useRewardsConfig();
  return (
    <View
      className={cn(
        'items-center',
        isSheet && 'px-[34px]',
        isSheet && (summary ? 'pt-8' : 'pt-[46px]'),
      )}
    >
      <PointsDrawerStarAnimation key={animationSession} />

      {summary ? (
        <>
          <PointsBalance {...summary} />
          <Text
            accessibilityRole="header"
            className="mt-6 text-center text-lg font-semibold text-white"
          >
            How do you earn points?
          </Text>
        </>
      ) : (
        <>
          <Text
            className="mt-[31px] w-[219px] text-center text-white"
            style={{
              fontFamily: 'MonaSans_600SemiBold',
              fontSize: 30,
              lineHeight: 26,
            }}
          >
            How do you{'\n'}earn points?
          </Text>
          <Text
            className="mt-[9px] w-[284px] text-center text-white/70"
            style={{
              fontFamily: 'MonaSans_400Regular',
              fontSize: 16,
              lineHeight: 18,
            }}
          >
            Every dollar you hold and every dollar you move with Solid earns you points
          </Text>
        </>
      )}

      <View
        className={cn(
          'w-full max-w-[352px] overflow-hidden rounded-[23px] bg-[#2B2B2B] px-5 py-6',
          summary ? 'mt-3' : 'mt-[80px] h-[261px]',
        )}
      >
        <PointsMethodRow
          method={{ ...POINTS_METHODS[0], description: holdPointsCopy(config?.points) }}
        />
        <View className="my-5 h-px bg-white/[0.08]" />
        <PointsMethodRow
          method={{ ...POINTS_METHODS[1], description: movePointsCopy(config?.points) }}
        />
      </View>

      <Button
        variant="brand"
        accessibilityRole="button"
        accessibilityLabel="Close points information"
        onPress={onClose}
        className={cn(
          'w-full max-w-[352px] transition-all active:scale-95 active:opacity-80',
          summary ? 'mb-4 mt-6' : 'mt-[73px]',
        )}
      >
        <Text
          className="text-center text-black"
          style={{
            fontFamily: 'MonaSans_600SemiBold',
            fontSize: 16,
            lineHeight: 20,
          }}
        >
          Close
        </Text>
      </Button>
    </View>
  );
};

export default TierPointsSheetContent;
