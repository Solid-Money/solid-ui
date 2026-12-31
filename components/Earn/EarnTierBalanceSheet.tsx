import { View } from 'react-native';
import { Image } from 'expo-image';

import CardBottomSheet from '@/components/Card/NewCardDetails/SpendMode/CardBottomSheet';
import {
  categoryCashbackPresentation,
  formatCashbackRate,
} from '@/components/Rewards/NewRewards/categoryCashback';
import { cardFxPerk } from '@/components/Rewards/NewRewards/tierCardFx';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { daysLabel, trackNeedsTopUp, trackNudgeCopy, trackProgress } from '@/lib/tierBalance';
import { getTierDisplayName } from '@/lib/tierNames';
import { formatPriceUsd, formatUsd } from '@/lib/tierUpgrade';
import {
  RewardsTier,
  type TierBalanceRouteDto,
  type TierBalanceTier,
  type TierBalanceTrackDto,
  type TierBenefits,
} from '@/lib/types';

const artwork = {
  [RewardsTier.PRIME]: require('@/assets/images/rewards-tiers/hero-prime.png'),
  [RewardsTier.ULTRA]: require('@/assets/images/rewards-tiers/hero-ultra.png'),
};

export const EarnTierStar = ({ tier, size }: { tier: TierBalanceTier; size: number }) => (
  <Image
    accessible={false}
    source={artwork[tier]}
    style={{ width: size, height: size }}
    contentFit="contain"
  />
);

export const earnTierBenefits = (benefits: TierBenefits | undefined, showCardFx: boolean) => {
  const cashback = benefits?.cardCashback?.title?.trim() || undefined;
  const fee = showCardFx ? benefits?.fees?.cardFx : undefined;
  const fx = cardFxPerk(fee);
  const categories =
    benefits &&
    categoryCashbackPresentation(
      benefits.tier,
      benefits.subscriptionDiscountRate ?? 0,
      benefits.subscriptionCategoryRates,
    );
  const liveCategories = benefits?.subscriptionCategoryRates ?? categories?.categories;
  const subscriptionRates =
    liveCategories
      ?.filter(item => ['ai', 'streaming', 'music', 'gaming'].includes(item.key))
      .map(item => item.rate) ?? [];
  const subscription = Math.max(0, ...subscriptionRates);
  const rides = liveCategories?.find(item => item.key === 'rides')?.rate ?? 0;

  return {
    cashback,
    fxSummary: fx && fx.title.replace(/^Half/, 'half'),
    rows: [
      { label: 'Cashback on card spend', value: cashback },
      {
        label: 'Subscriptions',
        value:
          subscription > 0
            ? `${subscriptionRates.some(rate => rate !== subscription) ? 'Up to ' : ''}${formatCashbackRate(subscription)}`
            : undefined,
      },
      { label: 'Rides', value: rides > 0 ? formatCashbackRate(rides) : undefined },
      {
        label: 'Card FX fee',
        value: fx?.title === 'Half the FX fee' ? 'Half covered' : fee?.value,
      },
    ].filter(row => Boolean(row.value)),
  };
};

export default function EarnTierBalanceSheet({
  open,
  onOpenChange,
  onDeposit,
  onSeeOtherWays,
  balance,
  track,
  benefits,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeposit: () => void;
  onSeeOtherWays: () => void;
  balance: TierBalanceRouteDto;
  track: TierBalanceTrackDto;
  benefits: ReturnType<typeof earnTierBenefits>;
}) {
  const tierName = getTierDisplayName(track.tier);
  const { title: currentTitle, body: statusBody } = trackNudgeCopy(track, balance);
  const isUnlockOffer = track.status === 'none';
  const building = track.status === 'building';
  const title = isUnlockOffer ? `Unlock ${tierName}` : currentTitle;
  const threshold = formatPriceUsd(track.thresholdUsd);
  const holdDuration = daysLabel(balance.lookbackDays);
  const description = isUnlockOffer
    ? `Keep ${threshold} or more in Earn for ${holdDuration} and ${tierName} is yours, for as long as you hold it.`
    : statusBody;
  const progress = trackProgress(track, balance);
  const progressNote =
    isUnlockOffer && balance.currentUsd !== null
      ? track.shortfallUsd > 0
        ? `${formatUsd(track.shortfallUsd)} to go, then hold for ${holdDuration}`
        : `Hold your balance for ${holdDuration}`
      : undefined;

  return (
    <CardBottomSheet
      isOpen={open}
      onOpenChange={onOpenChange}
      contentKey="earn-tier-balance"
      designTop={18}
      designBottom={0}
      fullBleed={{
        backgroundColor: '#1C1C1C',
        radius: 40,
        title,
      }}
      scrollable
    >
      {({ topPadding }) => (
        <View className="gap-4 px-[34px]" style={{ paddingTop: topPadding }}>
          <View className="h-[5px] w-[73px] self-center rounded-full bg-white/20" />
          <View className="items-center">
            <EarnTierStar tier={track.tier} size={104} />
          </View>
          <Text
            accessibilityRole="header"
            className="text-center text-[30px] font-semibold leading-9 text-white web:[font-synthesis:none]"
          >
            {title}
          </Text>
          <Text className="text-center text-[16px] font-normal leading-[22px] text-white/70">
            {description}
          </Text>
          <View className="gap-3.5 rounded-twice bg-[#2B2B2B] p-5">
            <View className="flex-row flex-wrap justify-between gap-1">
              <Text className="text-[14px] leading-[18px] text-white/50">
                {building ? 'Days held' : 'In Earn now'}
              </Text>
              <Text className="text-[14px] leading-[18px] text-white/50">
                Goal {building ? holdDuration : threshold}
              </Text>
            </View>
            <Text className="text-[26px] font-semibold leading-8 text-white web:[font-synthesis:none]">
              {building ? progress.value : formatUsd(balance.currentUsd) || '—'}
            </Text>
            <View
              accessibilityRole="progressbar"
              accessibilityValue={{ min: 0, max: 100, now: Math.round(progress.percent) }}
              className="h-3 overflow-hidden rounded-md bg-white/[0.12]"
            >
              <View
                className="h-full rounded-md bg-brand"
                style={{ width: `${progress.percent}%`, minWidth: progress.percent > 0 ? 10 : 0 }}
              />
            </View>
            {!!progressNote && (
              <Text className="text-[14px] leading-[18px] text-white/70">{progressNote}</Text>
            )}
          </View>
          {benefits.rows.length > 0 && (
            <View className="rounded-twice bg-[#2B2B2B] px-5 py-1.5">
              {benefits.rows.map(({ label, value }, index) => (
                <View
                  key={label}
                  className={`flex-row items-center justify-between gap-3 py-2.5 ${index > 0 ? 'border-t border-white/[0.08]' : ''}`}
                >
                  <Text className="min-w-0 flex-1 text-[16px] leading-5 text-white/70">
                    {label}
                  </Text>
                  <Text className="text-right text-[16px] font-medium leading-5 text-white">
                    {value}
                  </Text>
                </View>
              ))}
            </View>
          )}
          <Text className="text-center text-[14px] leading-[18px] text-white/50">
            {`Yield boost isn't included when you unlock ${tierName} this way. `}
            <Text
              accessibilityRole="link"
              onPress={onSeeOtherWays}
              className="text-[14px] leading-[18px] text-white/50 underline"
            >
              See other ways to get {tierName}
            </Text>
          </Text>
          {trackNeedsTopUp(track) && (
            <Button variant="brand" onPress={onDeposit}>
              <Text>Deposit to Earn</Text>
            </Button>
          )}
          <Button
            variant="outline"
            className="native:h-[49px] h-[49px] rounded-full border-0 bg-white/[0.08]"
            onPress={() => onOpenChange(false)}
          >
            <Text className="text-[16px] font-semibold text-white">Close</Text>
          </Button>
        </View>
      )}
    </CardBottomSheet>
  );
}
