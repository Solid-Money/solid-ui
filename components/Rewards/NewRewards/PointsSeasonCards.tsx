import { View } from 'react-native';
import { Image } from 'expo-image';
import { Trophy } from 'lucide-react-native';

import { Text } from '@/components/ui/text';
import { getAsset } from '@/lib/assets';
import { type PointsProgramView } from '@/lib/types';
import { formatNumber } from '@/lib/utils';

import { formatSeasonDate } from './pointsProgram';
import { IconBadge } from './tierBenefitIcons';
import { BenefitCard } from './TierBenefitsGrid';

interface PointsSeasonCardsProps {
  /** Absent on a backend without points seasons: plain "Points" then. */
  program?: PointsProgramView;
  /** The user's rank on the leaderboard, when known. */
  leaderboardPosition?: number;
  onHowToEarn: () => void;
  onLeaderboard: () => void;
}

/**
 * Points on the Rewards screen: how to earn them, and the leaderboard. Titled
 * with the season while one is running, or with its start date while it is
 * announced.
 */
const PointsSeasonCards = ({
  program,
  leaderboardPosition,
  onHowToEarn,
  onLeaderboard,
}: PointsSeasonCardsProps) => {
  const season = program?.season;
  const isLive = Boolean(program?.live && season);
  const startDate = formatSeasonDate(season?.startAt);
  const title =
    season && isLive
      ? season.name
      : season && program?.scheduled && startDate
        ? `${season.name} starts on ${startDate}`
        : 'Points';
  const rank = leaderboardPosition && leaderboardPosition > 0 ? leaderboardPosition : undefined;

  return (
    <View className="gap-[15px] px-4">
      <Text className="text-base text-white/50">{title}</Text>
      <View className="flex-row gap-[15px]">
        <View className="flex-1">
          <BenefitCard
            title="How to earn"
            description={
              isLive && program
                ? `${formatNumber(program.seasonPoints, 2, 0)} points this season`
                : 'Ways to earn points'
            }
            icon={
              <IconBadge>
                <Image
                  source={getAsset('images/rewards-tiers/upgrade-card-star.svg')}
                  alt=""
                  contentFit="contain"
                  style={{ width: 24.7275, height: 23.5172 }}
                />
              </IconBadge>
            }
            onPress={onHowToEarn}
          />
        </View>
        <View className="flex-1">
          <BenefitCard
            title="Leaderboard"
            description={rank ? `You're #${formatNumber(rank, 0, 0)}` : 'See the top earners'}
            icon={
              <IconBadge>
                <Trophy color="white" size={22} strokeWidth={1.5} />
              </IconBadge>
            }
            onPress={onLeaderboard}
          />
        </View>
      </View>
    </View>
  );
};

export default PointsSeasonCards;
