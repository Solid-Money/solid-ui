import { ScrollView, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';

import { GiftGlow, GiftScreen, useGiftFrame } from '@/components/Gifts/GiftScreen';
import { giftArt } from '@/components/Gifts/giftThemes';
import { GiftButton, SolidLogo } from '@/components/Gifts/GiftUi';
import { Text } from '@/components/ui/text';
import { path } from '@/constants/path';
import { useGiftConfig } from '@/hooks/useGifts';
import { useUserStore } from '@/store/useUserStore';

export type GiftUnavailableReason = 'opened' | 'taken_back' | 'not_found' | 'offline';

const EMPTY_BOX = { source: giftArt('gift-empty.webp'), width: 219, height: 191 };

const SCREENS = {
  opened: {
    title: 'This gift has already been opened',
    body: 'Each link opens once. If it was meant for you, ask the person who sent it for a new one.',
    art: { ...EMPTY_BOX, opacity: 1 },
  },
  taken_back: {
    title: 'This gift was taken back',
    body: 'The person who sent it changed their mind before it was opened, so the money went back to them.',
    art: { source: giftArt('gift-plain.webp'), width: 190, height: 210, opacity: 0.75 },
  },
  not_found: {
    title: 'We can’t find this gift',
    body: 'The link may have been cut short when it was copied. Ask the person who sent it to share it again.',
    art: { ...EMPTY_BOX, opacity: 0.55 },
  },
  offline: {
    title: 'We can’t open this gift right now',
    body: 'The gift is still safe. Check your connection and try again.',
    art: { ...EMPTY_BOX, opacity: 0.55 },
  },
} as const;

/** The end of the road for a link: opened, taken back, or no gift at all. */
export function GiftUnavailable({
  reason,
  onRetry,
}: {
  reason: GiftUnavailableReason;
  onRetry?: () => void;
}) {
  const { headerTop, bottom, scale } = useGiftFrame({ isCentred: true });
  const { title, body, art } = SCREENS[reason];
  const { data: config } = useGiftConfig();
  // The settings are only served to a signed-in user; anyone else is taken to log in first.
  const isSignedIn = useUserStore(state => state.users.some(user => user.selected));
  const canSend = !isSignedIn || !!config?.enabled;
  return (
    <GiftScreen
      background={
        <GiftGlow isCentred source={giftArt('unavailable-glow.svg')} size={419} x={0} y={160} />
      }
    >
      <View className="px-4" style={{ paddingTop: headerTop + 4 }}>
        <SolidLogo />
      </View>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ alignItems: 'center', flexGrow: 1, justifyContent: 'center' }}
        showsVerticalScrollIndicator={false}
      >
        <Image
          source={art.source}
          alt=""
          contentFit="contain"
          style={{ width: art.width * scale, height: art.height * scale, opacity: art.opacity }}
        />
        <Text
          accessibilityRole="header"
          className="mt-10 max-w-[330px] text-center text-[30px] font-semibold leading-9 text-white"
        >
          {title}
        </Text>
        <Text className="mt-3 max-w-[330px] text-center text-[16px] leading-[23px] text-white/65">
          {body}
        </Text>
      </ScrollView>
      <View className="gap-3 px-4 pt-4" style={{ paddingBottom: bottom }}>
        {onRetry ? (
          <GiftButton label="Try again" onPress={onRetry} />
        ) : (
          canSend && (
            <GiftButton
              label="Send a gift of your own"
              onPress={() => router.replace(path.GIFT_SEND)}
            />
          )
        )}
        <GiftButton
          label="Go to Solid"
          variant="secondary"
          onPress={() => router.replace(path.HOME)}
        />
      </View>
    </GiftScreen>
  );
}
