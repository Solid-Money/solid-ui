import { Fragment, type ReactElement } from 'react';
import { View } from 'react-native';
import { Image } from 'expo-image';
import { Check } from 'lucide-react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { usePointsProgram, useRewardsConfig } from '@/hooks/useRewards';
import { type AssetPath, getAsset } from '@/lib/assets';
import { getTierDisplayName } from '@/lib/tierNames';
import { type PointsProgramView } from '@/lib/types';
import { cn, formatNumber } from '@/lib/utils';

import PointsDrawerStarAnimation from './PointsDrawerStarAnimation';
import {
  legacyHoldDescription,
  legacyMoveDescription,
  legacyRatesFromConfig,
  type PointsRateLine,
  type PointsRateSection,
  seasonRateSections,
  seasonStatusLabel,
} from './pointsProgram';
import { ReferralsIcon } from './tierBenefitIcons';
import { getPointsProgressPercent, PointsProgress } from './TierUpgradeCard';

import type { TierPointsSummary } from './TierPointsSheet.types';

const BRAND = '#94F27F';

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
  icon: ReactElement;
}

const PointsMethodIcon = ({
  asset,
  width,
  height,
}: {
  asset: AssetPath;
  width: number;
  height: number;
}) => (
  <View className="h-[49px] w-[50px] shrink-0 items-center justify-center rounded-full bg-white/10">
    <Image source={getAsset(asset)} alt="" contentFit="fill" style={{ width, height }} />
  </View>
);

const SAVE_ICON = (
  <PointsMethodIcon asset="images/rewards-tiers/points-save.svg" width={19.4179} height={22.5652} />
);
const SWAP_ICON = (
  <PointsMethodIcon asset="images/rewards-tiers/points-swap.svg" width={27.4014} height={26.776} />
);

const SECTION_ICONS: Record<PointsRateSection['key'], ReactElement> = {
  activity: SWAP_ICON,
  balances: SAVE_ICON,
  multipliers: (
    <PointsMethodIcon
      asset="images/rewards-tiers/upgrade-card-star.svg"
      width={24.7275}
      height={23.5172}
    />
  ),
  referral: <ReferralsIcon />,
  bonuses: <PointsMethodIcon asset="images/rewards-points-star.svg" width={22.3} height={21.2} />,
};

const PointsMethodRow = ({ method }: { method: PointsMethod }) => {
  return (
    <View className="flex-row items-start gap-4 overflow-hidden">
      {method.icon}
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

/** One rate: what earns on the left, how much on the right. */
const PointsRateRow = ({ line }: { line: PointsRateLine }) => (
  <View
    accessible
    accessibilityLabel={[line.label, line.value, line.note].filter(Boolean).join(', ')}
    className="flex-row items-center justify-between gap-3"
  >
    <View className="flex-1 gap-0.5">
      <Text
        className="text-white/70"
        style={{ fontFamily: 'MonaSans_500Medium', fontSize: 14, lineHeight: 19 }}
      >
        {line.label}
      </Text>
      {line.note ? (
        <Text
          className={line.highlight || line.done ? 'text-brand' : 'text-white/50'}
          style={{ fontFamily: 'MonaSans_500Medium', fontSize: 12, lineHeight: 16 }}
        >
          {line.note}
        </Text>
      ) : null}
    </View>
    <View className="shrink-0 flex-row items-center gap-1.5">
      {line.done ? <Check size={16} color={BRAND} strokeWidth={2.5} /> : null}
      <Text
        className={line.highlight ? 'text-brand' : 'text-white'}
        style={{ fontFamily: 'MonaSans_600SemiBold', fontSize: 16, lineHeight: 19 }}
      >
        {line.value}
      </Text>
    </View>
  </View>
);

/** A live season's rates, one card per kind of earning. */
const SeasonRates = ({ program }: { program: PointsProgramView }) => (
  <>
    {seasonRateSections(program).map(section => (
      <View
        key={section.key}
        className="w-full max-w-[352px] gap-4 overflow-hidden rounded-[23px] bg-[#2B2B2B] px-5 py-6"
      >
        <PointsMethodRow
          method={{
            title: section.title,
            description: section.caption,
            icon: SECTION_ICONS[section.key],
          }}
        />
        <View className="h-px bg-white/[0.08]" />
        {section.lines.map(line => (
          <PointsRateRow key={line.key} line={line} />
        ))}
      </View>
    ))}
  </>
);

/** Season 1: what holding and moving money earn, from the backend's rates. */
const LegacyRates = ({
  program,
  className,
}: {
  program?: PointsProgramView;
  className?: string;
}) => {
  // Without the points program (an older backend) the same Season 1 rates come
  // from the rewards config.
  const { data: config } = useRewardsConfig();
  const rates = program?.legacy ?? legacyRatesFromConfig(config);
  const methods = [
    {
      title: 'Hold money, earn points',
      description: legacyHoldDescription(rates),
      icon: SAVE_ICON,
    },
    {
      title: 'Move money, earn points',
      description: legacyMoveDescription(rates),
      icon: SWAP_ICON,
    },
  ].filter((method): method is PointsMethod => Boolean(method.description));

  if (methods.length === 0) return null;
  return (
    <View
      className={cn(
        'w-full max-w-[352px] overflow-hidden rounded-[23px] bg-[#2B2B2B] px-5 py-6',
        className,
      )}
    >
      {methods.map((method, index) => (
        <Fragment key={method.title}>
          {index > 0 ? <View className="my-5 h-px bg-white/[0.08]" /> : null}
          <PointsMethodRow method={method} />
        </Fragment>
      ))}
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

/** The user's points in the season that is running. */
const SeasonPoints = ({ name, points }: { name: string; points: number }) => (
  <View className="w-full max-w-[352px] flex-row items-center justify-between gap-3 rounded-2xl bg-white/5 px-4 py-3">
    <Text className="flex-1 text-sm font-medium text-white">Your {name} points</Text>
    <Text className="text-base font-semibold text-white">{formatNumber(points, 2, 0)}</Text>
  </View>
);

const TierPointsSheetContent = ({
  animationSession,
  onClose,
  isSheet = true,
  summary,
}: TierPointsSheetContentProps) => {
  // No program (an older backend, or it failed): Season 1's two rows, as before.
  const { data: program } = usePointsProgram();
  const isLive = Boolean(program?.live && program.season);
  const seasonLabel = seasonStatusLabel(program);
  // A live season lists many more rates, so the layout grows with them rather
  // than keeping the fixed spacing of the two-row design.
  const isCompact = Boolean(summary) || isLive;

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

      {seasonLabel ? (
        <Text className="mt-2 max-w-[352px] text-center text-sm text-white/70">{seasonLabel}</Text>
      ) : null}

      {isLive && program?.season ? (
        <View className="mt-3 w-full items-center gap-3">
          <SeasonPoints name={program.season.name} points={program.seasonPoints} />
          <SeasonRates program={program} />
        </View>
      ) : (
        <LegacyRates program={program} className={isCompact ? 'mt-3' : 'mt-[80px] min-h-[261px]'} />
      )}

      <Button
        variant="brand"
        accessibilityRole="button"
        accessibilityLabel="Close points information"
        onPress={onClose}
        className={cn(
          'w-full max-w-[352px] transition-all active:scale-95 active:opacity-80',
          isCompact ? 'mb-4 mt-6' : 'mt-[73px]',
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
