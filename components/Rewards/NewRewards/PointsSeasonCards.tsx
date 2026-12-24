import { View } from 'react-native';
import { Image } from 'expo-image';
import { Trophy } from 'lucide-react-native';

import { Text } from '@/components/ui/text';
import { getAsset } from '@/lib/assets';
import { formatNumber } from '@/lib/utils';

import { IconBadge } from './tierBenefitIcons';
import { BenefitCard } from './TierBenefitsGrid';

interface PointsSeasonCardsProps {
  /** The user's rank on the leaderboard, when known. */
  leaderboardPosition?: number;
  onHowToEarn: () => void;
  onLeaderboard: () => void;
}

/** Points on the Rewards screen: how to earn them, and the leaderboard. */
const PointsSeasonCards = ({
  leaderboardPosition,
  onHowToEarn,
  onLeaderboard,
}: PointsSeasonCardsProps) => {
  const rank = leaderboardPosition && leaderboardPosition > 0 ? leaderboardPosition : undefined;

  return (
    <View className="gap-[15px] px-4">
      <Text className="text-base text-white/50">Points</Text>
      <View className="flex-row gap-[15px]">
        <View className="flex-1">
          <BenefitCard
            title="How to earn"
            description="Ways to earn points"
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
