import { ActivityIndicator, View } from 'react-native';

import { pointsLabel, topSavingsRate } from '@/components/Rewards/NewRewards/pointsProgram';
import { Text } from '@/components/ui/text';
import { useDimension } from '@/hooks/useDimension';
import { usePointsProgram, useRewardsConfig } from '@/hooks/useRewards';
import { type PointsProgramView } from '@/lib/types';
import { formatNumber } from '@/lib/utils';

import RewardBenefit from './RewardBenefit';

// Amount deposited counts toward Save points across every supported vault.
const SAVE_DEPOSIT_TOOLTIP = 'Amount deposited is calculated across the USDC, FUSE and ETH vaults';

// Card balance points accrue on the balance sitting on the card, separately
// from (and on top of) the points earned when that balance is spent.
const CARD_BALANCE_TOOLTIP =
  'Points accrue every hour on the balance available on your card, on top of the points you earn when you spend it';

// In a points season balances earn once a day, on the day's lowest balance.
const SEASON_SAVE_TOOLTIP =
  'Each vault has its own rate. Points count your lowest balance of the day';
const SEASON_CARD_BALANCE_TOOLTIP =
  'Points accrue every day on your lowest card balance, on top of the points you earn when you spend it';

interface EarningMethod {
  icon: string;
  title: string;
  description: string;
  tooltip?: string;
  tooltipAnalyticsContext?: string;
}

/** A live points season's rates, per $1 of activity and per $1 held per day. */
const seasonEarningMethods = ({ rates, referral }: PointsProgramView): EarningMethod[] => {
  const savingsRate = topSavingsRate(rates.balances);
  const cardBalanceRate = rates.balances.idleCardBalance;
  return [
    ...(savingsRate > 0
      ? [
          {
            icon: 'images/save-yellow.png',
            title: 'Save',
            description: `Up to ${pointsLabel(savingsRate)} a day for every $1 saved`,
            tooltip: SEASON_SAVE_TOOLTIP,
            tooltipAnalyticsContext: 'rewards_save_deposit_vaults',
          },
        ]
      : []),
    ...(rates.cardSpendPerUsd > 0
      ? [
          {
            icon: 'images/spend-yellow.png',
            title: 'Spend',
            description: `${pointsLabel(rates.cardSpendPerUsd)} per $1 spent`,
          },
        ]
      : []),
    ...(cardBalanceRate > 0
      ? [
          {
            icon: 'images/dollar-yellow.png',
            title: 'Card balance',
            description: `${pointsLabel(cardBalanceRate)} a day for every $1 on your card`,
            tooltip: SEASON_CARD_BALANCE_TOOLTIP,
            tooltipAnalyticsContext: 'rewards_card_balance_holding',
          },
        ]
      : []),
    ...(referral.recurringEnabled && referral.recurringShare > 0
      ? [
          {
            icon: 'images/invite-yellow.png',
            title: 'Invite friends',
            description: `Earn ${formatNumber(referral.recurringShare * 100, 2, 0)}% of their points`,
          },
        ]
      : []),
    ...(rates.swapPerUsd > 0
      ? [
          {
            icon: 'images/swap-yellow.png',
            title: 'Swap',
            description: `${pointsLabel(rates.swapPerUsd)} per $1 swapped`,
          },
        ]
      : []),
  ];
};

const EarnPointsSection = () => {
  const { data: config, isLoading } = useRewardsConfig();
  const { data: program, isLoading: isProgramLoading } = usePointsProgram();
  const { isScreenMedium } = useDimension();

  // Format earning methods based on config
  const getEarningMethods = (): EarningMethod[] => {
    if (program?.live) return seasonEarningMethods(program);

    if (!config) {
      // Fallback values while loading
      return [
        {
          icon: 'images/save-yellow.png',
          title: 'Save',
          description: 'Earn points for deposits',
          tooltip: SAVE_DEPOSIT_TOOLTIP,
          tooltipAnalyticsContext: 'rewards_save_deposit_vaults',
        },
        {
          icon: 'images/spend-yellow.png',
          title: 'Spend',
          description: 'Earn points for spending',
        },
        {
          icon: 'images/dollar-yellow.png',
          title: 'Card balance',
          description: 'Earn points for the balance on your card',
          tooltip: CARD_BALANCE_TOOLTIP,
          tooltipAnalyticsContext: 'rewards_card_balance_holding',
        },
        {
          icon: 'images/invite-yellow.png',
          title: 'Invite friends',
          description: 'Earn referral rewards',
        },
        { icon: 'images/swap-yellow.png', title: 'Swap', description: 'Earn points for swaps' },
      ];
    }

    const { points, referral } = config;
    // Season 1 rates: the points program's when the backend has it, the
    // rewards config's otherwise (the same values).
    const legacy = program?.legacy;

    // Format holding funds description
    const holdingDesc = `${legacy?.holdingPerUsdPerHour ?? points.holdingFundsMultiplier} point/hour for every $1 deposited`;

    // Format card spend description (points per dollar for every $1 spent)
    const spendPoints = legacy?.cardSpendPerUsd ?? points.cardSpendPointsPerDollar;
    const spendDesc = `${spendPoints.toLocaleString()} points per $1 spent`;

    // Format card balance description, quoted per hour to match Save above.
    const cardBalancePoints =
      legacy?.cardBalancePerUsdPerHour ?? points.cardBalancePointsPerDollarPerHour;
    const cardBalanceDesc = `${(cardBalancePoints ?? 0).toLocaleString()} point/hour for every $1 on your card`;

    // Format referral description
    const referralPercent = referral.recurringPercentage * 100;
    const referralDesc = `Earn ${referralPercent}% of their daily points`;

    // Format swap description (points per dollar for typical swap)
    const swapPoints = legacy?.swapPerUsd ?? points.swapPointsPerDollar;
    const swapDesc = `${swapPoints.toLocaleString()} points per $1 swapped`;

    return [
      {
        icon: 'images/save-yellow.png',
        title: 'Save',
        description: holdingDesc,
        tooltip: SAVE_DEPOSIT_TOOLTIP,
        tooltipAnalyticsContext: 'rewards_save_deposit_vaults',
      },
      { icon: 'images/spend-yellow.png', title: 'Spend', description: spendDesc },
      // Only advertise card balance points while the backend is accruing them;
      // the rate is behind a config switch for a staged rollout.
      ...(points.cardBalanceEnabled === false || !cardBalancePoints
        ? []
        : [
            {
              icon: 'images/dollar-yellow.png',
              title: 'Card balance',
              description: cardBalanceDesc,
              tooltip: CARD_BALANCE_TOOLTIP,
              tooltipAnalyticsContext: 'rewards_card_balance_holding',
            },
          ]),
      { icon: 'images/invite-yellow.png', title: 'Invite friends', description: referralDesc },
      { icon: 'images/swap-yellow.png', title: 'Swap', description: swapDesc },
    ];
  };

  const earningMethods = getEarningMethods();

  return (
    <View className="gap-6 rounded-twice bg-card p-6 md:gap-10 md:p-10">
      <View className="gap-2">
        <Text className="text-2xl font-semibold text-rewards">How do you earn points?</Text>
        <Text className="text-base opacity-70">
          Earn points for every action you take with Solid and unlock rewards
        </Text>
      </View>
      {isLoading || isProgramLoading ? (
        <View className="items-center justify-center py-8">
          <ActivityIndicator />
        </View>
      ) : (
        <View className="flex-row flex-wrap gap-6">
          {earningMethods.map((method, index) => (
            <View key={index} style={{ width: isScreenMedium ? '48%' : '100%' }}>
              <RewardBenefit
                icon={method.icon}
                title={method.title}
                description={method.description}
                tooltip={method.tooltip}
                tooltipAnalyticsContext={method.tooltipAnalyticsContext}
              />
            </View>
          ))}
        </View>
      )}
    </View>
  );
};

export default EarnPointsSection;
