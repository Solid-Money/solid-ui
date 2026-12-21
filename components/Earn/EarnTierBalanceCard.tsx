import { useEffect, useId, useRef, useState } from 'react';
import { type LayoutRectangle, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Image } from 'expo-image';
import { router } from 'expo-router';

import { showsCardFxPricing } from '@/components/Rewards/NewRewards/tierCardFx';
import { Text } from '@/components/ui/text';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { useCardProvider } from '@/hooks/useCardProvider';
import { useCardStatus } from '@/hooks/useCardStatus';
import { useTierBenefits } from '@/hooks/useRewards';
import { useAddToEarn, useTierBalance } from '@/hooks/useTierBalance';
import { track } from '@/lib/analytics';
import { trackNudgeCopy } from '@/lib/tierBalance';
import { getTierDisplayName } from '@/lib/tierNames';
import { formatPriceUsd } from '@/lib/tierUpgrade';
import {
  type TierBalanceRouteDto,
  type TierBalanceTier,
  type TierBalanceTrackDto,
} from '@/lib/types';
import { cn } from '@/lib/utils';

import EarnTierBalanceSheet, { earnTierBenefits, EarnTierStar } from './EarnTierBalanceSheet';

const chevron = require('@/assets/images/rewards-tiers/earn-chevron-right.svg');

// Wait for the tier sheet to exit before opening the deposit portal.
const DEPOSIT_HANDOFF_MS = 250;

function BannerSurface() {
  const id = useId();
  const [bounds, setBounds] = useState<LayoutRectangle>();
  const fill = `${id}-fill`;
  const stroke = `${id}-stroke`;
  let surface = null;

  if (bounds?.width && bounds.height) {
    const { width, height } = bounds;
    // Project Figma's normalized gradient into card coordinates on both renderers.
    const gradientX = -0.5 / width;
    const gradientY = 0.5 / height;
    const lengthSquared = gradientX ** 2 + gradientY ** 2;
    const gradient = {
      gradientUnits: 'userSpaceOnUse' as const,
      x1: width,
      y1: 0,
      x2: width + gradientX / lengthSquared,
      y2: gradientY / lengthSquared,
    };

    surface = (
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={fill} {...gradient}>
            <Stop offset={0} stopColor="#444" />
            <Stop offset={0.5} stopColor="#1C1C1C" />
            <Stop offset={1} stopColor="#1C1C1C" />
          </LinearGradient>
          <LinearGradient id={stroke} {...gradient}>
            <Stop offset={0} stopColor="white" stopOpacity={0.2} />
            <Stop offset={0.5} stopColor="white" stopOpacity={0.08} />
            <Stop offset={1} stopColor="white" stopOpacity={0.04} />
          </LinearGradient>
        </Defs>
        <Rect
          x={0.5}
          y={0.5}
          width={width - 1}
          height={height - 1}
          rx={19.5}
          fill={`url(#${fill})`}
          stroke={`url(#${stroke})`}
          strokeWidth={1}
        />
      </Svg>
    );
  }

  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      onLayout={event => setBounds(event.nativeEvent.layout)}
    >
      {surface}
    </View>
  );
}

export const EarnTierBalanceBanner = ({
  className,
  tier,
  title,
  subtitle,
  open,
  onPress,
}: {
  className?: string;
  tier: TierBalanceTier;
  title: string;
  subtitle: string;
  open: boolean;
  onPress: () => void;
}) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={`${title}. ${subtitle}`}
    accessibilityState={{ expanded: open }}
    className={cn(
      'min-h-[71px] w-full flex-row items-center gap-3 overflow-hidden rounded-twice bg-card px-[15px] py-[13px] active:opacity-80',
      className,
    )}
    onPress={onPress}
  >
    <BannerSurface />

    <EarnTierStar tier={tier} size={44} />
    <View className="min-w-0 flex-1 gap-0.5">
      <Text className="text-[16px] font-semibold leading-[23px] text-white web:[font-synthesis:none]">
        {title}
      </Text>
      <Text className="text-[14px] font-normal leading-5 text-white/[0.65]">{subtitle}</Text>
    </View>
    <Image
      accessible={false}
      source={chevron}
      style={{ width: 16, height: 16 }}
      contentFit="contain"
    />
  </Pressable>
);

const EarnTierBalanceOffer = ({
  balance,
  relevant,
  className,
}: {
  balance: TierBalanceRouteDto;
  relevant: TierBalanceTrackDto;
  className?: string;
}) => {
  const [open, setOpen] = useState(false);
  const { data: tierBenefits } = useTierBenefits();
  const { provider } = useCardProvider();
  const { isSuccess: cardStatusSettled } = useCardStatus();
  const addToEarn = useAddToEarn('earn');
  const handoff = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(handoff.current), []);

  const benefits = earnTierBenefits(
    tierBenefits?.find(item => item.tier === relevant.tier),
    showsCardFxPricing({ provider, cardStatusSettled }),
  );
  const { title, body } = trackNudgeCopy(relevant, balance);
  const tierName = getTierDisplayName(relevant.tier);
  const isUnlockOffer = relevant.status === 'none';
  const subtitle = [benefits.cashback && `${benefits.cashback} cashback`, benefits.fxSummary]
    .filter(Boolean)
    .join(' · ');

  return (
    <>
      <EarnTierBalanceBanner
        className={className}
        tier={relevant.tier}
        title={
          isUnlockOffer
            ? `Hold ${formatPriceUsd(relevant.thresholdUsd)} to unlock ${tierName}`
            : title
        }
        subtitle={isUnlockOffer && subtitle ? subtitle : body}
        open={open}
        onPress={() => {
          clearTimeout(handoff.current);
          setOpen(true);
        }}
      />
      <EarnTierBalanceSheet
        open={open}
        balance={balance}
        track={relevant}
        benefits={benefits}
        onOpenChange={setOpen}
        onDeposit={() => {
          setOpen(false);
          clearTimeout(handoff.current);
          handoff.current = setTimeout(() => addToEarn(relevant), DEPOSIT_HANDOFF_MS);
        }}
        onSeeOtherWays={() => {
          setOpen(false);
          router.push({ pathname: '/rewards/benefits', params: { tier: relevant.tier } });
        }}
      />
    </>
  );
};

/** The balance route is only shown for accounts with a tier to unlock or maintain. */
const EarnTierBalanceCard = ({ className }: { className?: string }) => {
  const { balance, relevant } = useTierBalance();

  const viewed = useRef<string | null>(null);
  useEffect(() => {
    if (!relevant) return;
    const key = `${relevant.tier}:${relevant.status}`;
    if (viewed.current === key) return;
    viewed.current = key;
    track(TRACKING_EVENTS.TIER_BALANCE_OPTION_VIEWED, {
      route: 'balance',
      tier: relevant.tier,
      status: relevant.status,
      surface: 'earn',
    });
  }, [relevant]);

  if (!balance || !relevant) return null;

  return (
    <EarnTierBalanceOffer
      key={relevant.tier}
      balance={balance}
      relevant={relevant}
      className={className}
    />
  );
};

export default EarnTierBalanceCard;
