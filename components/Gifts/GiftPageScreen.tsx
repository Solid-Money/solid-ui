import { useEffect } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { type Href, Redirect, router } from 'expo-router';

import {
  FloatingGift,
  GiftGlow,
  GiftScreen,
  Snowfall,
  useGiftFrame,
} from '@/components/Gifts/GiftScreen';
import { giftArt, giftTheme } from '@/components/Gifts/giftThemes';
import { BonusText, GiftButton, SolidLogo } from '@/components/Gifts/GiftUi';
import { GiftUnavailable } from '@/components/Gifts/GiftUnavailable';
import { Text } from '@/components/ui/text';
import { openGiftPath, path } from '@/constants/path';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { forgetSpentGift, usePublicGift, useReceivedLink } from '@/hooks/useGifts';
import { track } from '@/lib/analytics';
import { formatGiftMoneyShort, formatGiftValue } from '@/lib/gifts/format';
import { isAnyHTTPError } from '@/lib/utils';
import { useUserStore } from '@/store/useUserStore';

/** A gift's number from a route param; null when it isn't one. */
export const parseGiftIndex = (raw: string | undefined): number | null =>
  raw && /^\d{1,15}$/.test(raw) ? Number(raw) : null;

/** The lights and snow behind an unopened gift. */
const PageLights = () => (
  <>
    <GiftGlow isCentred source={giftArt('page-glow.svg')} size={560} x={-70} y={130} breathe />
    <Snowfall scene="page" />
  </>
);

export function GiftLoading() {
  return (
    <GiftScreen background={<PageLights />}>
      <View className="flex-1 items-center justify-center">
        <ActivityIndicator color="#FFFFFF" accessibilityLabel="Loading your gift" />
      </View>
    </GiftScreen>
  );
}

/**
 * What a gift link opens for someone who isn't signed in: what's inside, who
 * it's from, and the way in. Someone signed in goes straight to the box.
 */
export default function GiftPageScreen({ rawIndex }: { rawIndex: string | undefined }) {
  const index = parseGiftIndex(rawIndex);
  const { headerTop, bottom, scale } = useGiftFrame({ isCentred: true });
  const usersHydrated = useUserStore(state => state._hasHydrated);
  const isSignedIn = useUserStore(state => state.users.some(user => user.selected));
  const link = useReceivedLink(index);
  const key = link.status === 'ready' ? link.key : null;
  const { data: gift, error, refetch } = usePublicGift(link);

  const state = gift?.state;
  useEffect(() => {
    if (!state) return;
    track(TRACKING_EVENTS.GIFT_PAGE_VIEWED, { state, signed_in: isSignedIn });
  }, [isSignedIn, state]);

  // Nothing left to come back for.
  useEffect(() => {
    if (index !== null && key && state && state !== 'waiting') void forgetSpentGift(index, key);
  }, [index, key, state]);

  if (link.status === 'missing') return <GiftUnavailable reason="not_found" />;
  if (!usersHydrated || link.status === 'loading') return <GiftLoading />;
  if (isSignedIn) return <Redirect href={openGiftPath(link.index) as Href} />;
  if (error && !gift) {
    return isAnyHTTPError(error, [400, 404]) ? (
      <GiftUnavailable reason="not_found" />
    ) : (
      <GiftUnavailable reason="offline" onRetry={() => void refetch()} />
    );
  }
  if (!gift) return <GiftLoading />;
  if (gift.state !== 'waiting') return <GiftUnavailable reason={gift.state} />;

  // Signup and login both finish on `redirectFrom`.
  const goTo = (screen: Href, isNew: boolean) => {
    useUserStore.getState().setRedirectFrom(openGiftPath(link.index, { isNew }));
    router.push(screen);
  };

  return (
    <GiftScreen background={<PageLights />}>
      <View
        className="flex-row items-center justify-between px-4"
        style={{ paddingTop: headerTop }}
      >
        <SolidLogo />
        <Pressable
          accessibilityRole="button"
          onPress={() => goTo(path.ONBOARDING, false)}
          className="h-10 items-center justify-center rounded-full bg-[#2A2A2A] px-[18px] active:opacity-80"
        >
          <Text className="text-[15px] font-semibold text-white">Log in</Text>
        </Pressable>
      </View>
      {/* Not a class: an animated view drops them on web. */}
      <Animated.View entering={FadeIn.duration(300)} style={{ flex: 1 }}>
        <ScrollView
          className="flex-1"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 16, paddingTop: 28 * scale }}
        >
          <Text
            accessibilityRole="header"
            className="text-center text-[36px] font-semibold leading-[43px] text-white"
            style={{ letterSpacing: -0.36 }}
          >
            You’ve got a gift
          </Text>
          <Text className="mt-[7px] text-center text-[17px] font-medium text-white/75">
            {`${formatGiftValue(gift)} is waiting inside`}
          </Text>
          <View className="flex-1 items-center justify-center py-5">
            <FloatingGift
              source={giftTheme(gift.theme).box}
              width={261 * scale}
              height={290 * scale}
            />
          </View>
          {!!gift.message && (
            <View className="items-center rounded-[20px] bg-[#1C1C1CD9] px-4 pb-4 pt-[14px]">
              <Text className="text-[13px] text-white/55">Message</Text>
              <Text className="mt-[3px] text-center text-[18px] font-semibold leading-6 text-white">
                {gift.message}
              </Text>
            </View>
          )}
          {gift.bonusUsd > 0 && (
            <BonusText
              className="mt-4 px-4 text-center text-[14px] leading-5 text-white/70"
              text={`New to Solid? Get ${formatGiftMoneyShort(gift.bonusUsd)} in FUSE too, after your first card purchase.`}
            />
          )}
        </ScrollView>
        <View className="gap-[14px] px-4 pt-4" style={{ paddingBottom: bottom }}>
          <GiftButton label="Open your gift" onPress={() => goTo(path.SIGNUP_EMAIL, true)} />
          <Text className="px-4 text-center text-[13px] leading-[18px] text-white/50">
            You’ll create a Solid account with a passkey first. Whoever opens this link first gets
            the gift.
          </Text>
        </View>
      </Animated.View>
    </GiftScreen>
  );
}
