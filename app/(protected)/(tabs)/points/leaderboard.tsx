import { View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Image } from 'expo-image';
import { FlashList } from '@shopify/flash-list';
import { useInfiniteQuery } from '@tanstack/react-query';

import PageLayout from '@/components/PageLayout';
import { formatSeasonDate } from '@/components/Rewards/NewRewards/pointsProgram';
import { BackButton } from '@/components/ui/back-button';
import Skeleton from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { path } from '@/constants/path';
import { useDimension } from '@/hooks/useDimension';
import { usePoints } from '@/hooks/usePoints';
import useUser from '@/hooks/useUser';
import { fetchLeaderboardUsers } from '@/lib/api';
import { getAsset } from '@/lib/assets';
import { LeaderboardResponse, LeaderboardUser } from '@/lib/types';
import { cn, eclipseAddress, formatNumber } from '@/lib/utils';

type PositionStar = {
  name: string;
  icon: any;
};

type PositionStars = {
  [key: number]: PositionStar;
};

type RowProps = {
  leaderboardUser: LeaderboardUser;
  position: number;
  isStar?: boolean;
  skipAnimation?: boolean;
};

const PAGE_SIZE = 30;

const positionStars: PositionStars = {
  1: {
    name: 'Gold',
    icon: getAsset('images/star-gold.png'),
  },
  2: {
    name: 'Silver',
    icon: getAsset('images/star-silver.png'),
  },
  3: {
    name: 'Bronze',
    icon: getAsset('images/star-bronze.png'),
  },
};

const Row = ({ leaderboardUser, position, isStar, skipAnimation }: RowProps) => {
  const { isScreenMedium } = useDimension();

  return (
    <Animated.View
      entering={
        skipAnimation ? undefined : FadeInDown.duration(150).delay((position % PAGE_SIZE) * 100)
      }
    >
      <View className="flex-row items-center gap-2.5 rounded-twice bg-card px-4 py-5 text-lg font-medium md:pr-10">
        <View className="relative flex items-center justify-center md:w-20">
          {isStar && (
            <Image
              source={positionStars[position].icon}
              style={{ width: isScreenMedium ? 36 : 28, height: isScreenMedium ? 36 : 28 }}
              contentFit="contain"
            />
          )}
          <View
            className={cn(
              isStar
                ? 'absolute top-[53%] -translate-y-1/2'
                : 'mx-auto rounded-twice bg-white/10 px-2',
            )}
          >
            <Text className="text-lg font-semibold">{formatNumber(position, 0, 0)}</Text>
          </View>
        </View>
        <View className="grow md:w-8/12">
          <Text className="text-base">{eclipseAddress(leaderboardUser.walletAddress, 6, 4)}</Text>
        </View>
        <Text className="text-lg font-bold text-rewards">
          {formatNumber(leaderboardUser.points || 0, 0, 0)}
        </Text>
      </View>
    </Animated.View>
  );
};

const Leaderboard = () => {
  const { user } = useUser();
  const { points } = usePoints();
  const { isScreenMedium } = useDimension();

  const {
    data: leaderboardData,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ['leaderboard'],
    queryFn: ({ pageParam }) =>
      fetchLeaderboardUsers({
        pageSize: PAGE_SIZE.toString(),
        page: pageParam.toString(),
      }),
    getNextPageParam: (lastPage: LeaderboardResponse, allPages) =>
      lastPage.users.length === PAGE_SIZE ? allPages.length + 1 : undefined,
    initialPageParam: 1,
  });

  // Set while the board ranks only the points earned since the current rates
  // started: its `points` are those points then.
  const season = leaderboardData?.pages[0]?.season ?? null;
  const rankedSince = formatSeasonDate(season?.startAt);
  const allUsers = leaderboardData?.pages.flatMap(page => page.users) ?? [];
  // Filter out the current user since they're already shown in "Your Ranking" section
  const leaderboardUsers = allUsers.filter(u => u.id !== user?.userId);

  if (!user) {
    return null;
  }

  // The board's own figure when the user is on a loaded page, so their row
  // matches it; otherwise the same kind of points the board ranks.
  const ownEntry = allUsers.find(u => u.id === user.userId);
  const constructedUser: LeaderboardUser = {
    id: user.userId,
    walletAddress: user.walletAddress || user.safeAddress,
    points:
      ownEntry?.points ??
      ((season ? points.seasonPoints : points.userRewardsSummary.totalPoints) || 0),
    leaderboardPosition: points.leaderboardPosition || 0,
  };

  const renderItem = ({ item }: { item: LeaderboardUser }) => (
    <View className="mx-auto w-full max-w-7xl px-4">
      <Row
        leaderboardUser={item}
        position={item.leaderboardPosition}
        isStar={item.leaderboardPosition <= 3}
      />
    </View>
  );

  const renderLoading = () => {
    return (
      <View className="mx-auto mt-2.5 w-full max-w-7xl px-4">
        <Skeleton className="h-16 w-full rounded-xl bg-card md:rounded-twice" />
      </View>
    );
  };

  const renderHeader = () => (
    <View className="mx-auto w-full max-w-7xl gap-8 px-4 md:gap-16">
      <View className="flex-row items-center gap-4">
        <BackButton variant="header" fallbackHref={path.REWARDS as string} />
        <View className="flex-1 gap-1">
          <Text className="text-xl font-semibold text-white md:text-3xl">Points Leaderboard</Text>
          {rankedSince ? (
            <Text className="text-base text-white/70">
              Ranked by points earned since {rankedSince}
            </Text>
          ) : null}
        </View>
      </View>
      <View className="gap-10">
        <View className="gap-4">
          <Text className="text-lg font-semibold">Your Ranking</Text>
          <Row
            leaderboardUser={constructedUser}
            position={points.leaderboardPosition || 1}
            isStar={
              (points.leaderboardPosition || 0) <= 3 && (points.leaderboardPosition || 0) >= 1
            }
            skipAnimation
          />
        </View>
        <View className="mb-4">
          <Text className="text-lg font-semibold">
            {season ? 'Top users' : 'Top users of all-time'}
          </Text>
        </View>
      </View>
    </View>
  );

  return (
    <PageLayout desktopOnly scrollable={false}>
      <FlashList
        data={leaderboardUsers}
        ListEmptyComponent={renderLoading}
        renderItem={renderItem}
        keyExtractor={item => item.id}
        onEndReached={() => {
          if (hasNextPage && !isFetchingNextPage) {
            fetchNextPage();
          }
        }}
        ItemSeparatorComponent={() => <View className="h-2.5" />}
        ListHeaderComponent={renderHeader}
        ListFooterComponent={() => (isFetchingNextPage ? renderLoading() : null)}
        contentContainerStyle={{ paddingVertical: isScreenMedium ? 48 : 32 }}
      />
    </PageLayout>
  );
};

export default Leaderboard;
