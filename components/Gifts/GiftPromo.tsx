import { type ReactNode, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useQueries } from '@tanstack/react-query';

import { bonusTeaser } from '@/components/Gifts/giftCopy';
import { giftArt } from '@/components/Gifts/giftThemes';
import { GiftIcon } from '@/components/Gifts/GiftUi';
import { HOME_BANNER_RADIUS } from '@/components/Home/NewHome/homeBannerStyle';
import { Text } from '@/components/ui/text';
import { openGiftPath, path } from '@/constants/path';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { forgetSpentGift, publicGiftQuery, useGiftConfig } from '@/hooks/useGifts';
import { track } from '@/lib/analytics';
import mmkvStorage from '@/lib/mmvkStorage';
import { isClaimUnresolved, useGiftStore } from '@/store/useGiftStore';

import type { Href } from 'expo-router';

/** Christmas 2026. Shares Home's promotion storage with the other banners. */
const PROMO_STORAGE = 'home-promotions';
const DISMISSED = 'christmas-gifts-2026-dismissed';

function GiftBanner({
  title,
  label,
  children,
  onPress,
  onDismiss,
}: {
  title: string;
  label: string;
  children: ReactNode;
  onPress: () => void;
  onDismiss?: () => void;
}) {
  return (
    <View style={styles.banner}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        style={StyleSheet.absoluteFill}
        className="active:opacity-90"
      >
        <LinearGradient
          colors={['#1C1C1C', '#2A1215', '#6E121B']}
          locations={[0, 0.45, 1]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
        <Image
          source={giftArt('banner-glow.svg')}
          alt=""
          contentFit="fill"
          style={styles.bannerGlow}
        />
        <Image
          source={giftArt('gift-christmas.png')}
          alt=""
          contentFit="contain"
          style={styles.bannerGift}
        />
        <View style={styles.bannerCopy}>
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={1.15}
            className="text-[18px] font-bold leading-[22px] text-white"
          >
            {title}
          </Text>
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={1.15}
            className="text-[14px] leading-[18px] text-white/75"
          >
            {children}
          </Text>
        </View>
      </Pressable>
      {onDismiss && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss gift promotion"
          onPress={onDismiss}
          hitSlop={10}
          style={styles.dismiss}
        >
          <GiftIcon name="x-small" />
        </Pressable>
      )}
    </View>
  );
}

/** The latest gift opened on this device and not collected: until it is, or it's gone. */
const useWaitingGift = () => {
  const waiting = useGiftStore(state => state.waiting);
  const answers = useQueries({
    queries: waiting.map(gift => publicGiftQuery(gift.index, gift.key)),
  });
  // One we already asked the chain for is picked up on its own screen.
  const isGone = (at: number) => {
    const state = answers[at]?.data?.state;
    return !!state && state !== 'waiting' && !isClaimUnresolved(waiting[at]);
  };
  const gone = waiting.filter((_, at) => isGone(at));

  useEffect(() => {
    gone.forEach(gift => void forgetSpentGift(gift.index, gift.key));
  }, [gone]);

  return waiting.filter((_, at) => !!answers[at]?.data && !isGone(at)).at(-1) ?? null;
};

/** Which of Home's gift banners to show, so an empty slot takes no room. */
export const useGiftBanners = () => {
  const waiting = useWaitingGift();
  const { data: config } = useGiftConfig();
  const [isDismissed, setIsDismissed] = useState(
    () => mmkvStorage(PROMO_STORAGE).getItem(DISMISSED) === 'true',
  );

  const banners: ReactNode[] = [];
  if (waiting) {
    banners.push(
      <GiftBanner
        key="waiting"
        title="Your gift is waiting"
        label="Your gift is waiting. Open it"
        onPress={() => {
          track(TRACKING_EVENTS.GIFT_BANNER_TAPPED, { banner: 'waiting' });
          router.push(openGiftPath(waiting.index) as Href);
        }}
      >
        Open it to add it to your wallet
      </GiftBanner>,
    );
  }
  if (config?.enabled && !isDismissed) {
    const teaser = bonusTeaser(config.bonus);
    banners.push(
      <GiftBanner
        key="send"
        title="Send a Christmas gift"
        label="Send a Christmas gift"
        onPress={() => {
          track(TRACKING_EVENTS.GIFT_BANNER_TAPPED, { banner: 'send' });
          router.push(path.GIFT_SEND);
        }}
        onDismiss={() => {
          track(TRACKING_EVENTS.GIFT_BANNER_DISMISSED);
          mmkvStorage(PROMO_STORAGE).setItem(DISMISSED, 'true');
          setIsDismissed(true);
        }}
      >
        {teaser ? (
          <>
            {`New friend? ${teaser.isBoth ? 'You both get ' : 'They get '}`}
            <Text className="text-[14px] font-semibold leading-[18px] text-[#94F27F]">
              {teaser.amount}
            </Text>
          </>
        ) : (
          'Money in a link, for anyone'
        )}
      </GiftBanner>,
    );
  }
  return banners;
};

/** "Gift link" in the Send sheet. */
export function GiftSendTile({ onOpen }: { onOpen: () => void }) {
  const { data: config } = useGiftConfig();
  if (!config?.enabled) return null;
  const teaser = bonusTeaser(config.bonus);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Gift link. Send money to anyone, even if they’re not on Solid yet"
      onPress={() => {
        track(TRACKING_EVENTS.GIFT_TILE_TAPPED);
        onOpen();
        router.push(path.GIFT_SEND);
      }}
      style={styles.tile}
      className="active:opacity-80"
    >
      <LinearGradient
        colors={['#1C1C1C', '#251214', '#5E1018']}
        locations={[0, 0.4, 1]}
        start={{ x: 0, y: 0.3 }}
        end={{ x: 1, y: 0.7 }}
        style={StyleSheet.absoluteFill}
      />
      <Image source={giftArt('tile-glow.svg')} alt="" contentFit="fill" style={styles.tileGlow} />
      <Image
        source={giftArt('gift-christmas.png')}
        alt=""
        contentFit="contain"
        style={styles.tileGift}
      />
      <View className="flex-row items-center gap-2">
        <Text className="text-[18px] font-semibold leading-[22px] text-white">Gift link</Text>
        <View className="rounded-full bg-[#94F27F29] px-2 py-[3px]">
          <Text className="text-[12px] font-semibold leading-[15px] text-[#94F27F]">New</Text>
        </View>
      </View>
      <Text className="mt-[6px] max-w-[195px] text-[14px] leading-[19px] text-white/65">
        Send money to anyone, even if they’re not on Solid yet
      </Text>
      {teaser && (
        <View className="mt-3 self-start rounded-full bg-white/[0.12] px-[10px] py-1">
          <Text className="text-[13px] font-medium leading-4 text-white/90">
            {teaser.isBoth
              ? `New friend? ${teaser.amount} each`
              : `New friend? They get ${teaser.amount}`}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  banner: {
    alignSelf: 'stretch',
    backgroundColor: '#1C1C1C',
    borderRadius: HOME_BANNER_RADIUS,
    height: 98,
    overflow: 'hidden',
  },
  bannerGlow: { height: 240, position: 'absolute', right: -68, top: -70, width: 240 },
  bannerGift: { height: 115, position: 'absolute', right: 37, top: 2, width: 104 },
  bannerCopy: { gap: 6, left: 21, position: 'absolute', right: 130, top: 26 },
  dismiss: {
    alignItems: 'center',
    backgroundColor: '#00000080',
    borderRadius: 12,
    height: 24,
    justifyContent: 'center',
    position: 'absolute',
    right: 10,
    top: 10,
    width: 24,
  },
  tile: {
    alignSelf: 'stretch',
    backgroundColor: '#1C1C1C',
    borderRadius: 20,
    minHeight: 150,
    overflow: 'hidden',
    paddingBottom: 16,
    paddingLeft: 16,
    paddingTop: 18,
  },
  tileGlow: { height: 270, position: 'absolute', right: -63, top: -60, width: 270 },
  tileGift: { height: 158, position: 'absolute', right: 23, top: 8, width: 142 },
});
