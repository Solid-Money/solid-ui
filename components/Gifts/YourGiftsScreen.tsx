import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import Toast from 'react-native-toast-message';
import { router } from 'expo-router';

import { GiftThumbnail } from '@/components/Gifts/GiftCard';
import { giftRowCopy } from '@/components/Gifts/giftCopy';
import { GiftHeader, GiftScreen, useGiftFrame } from '@/components/Gifts/GiftScreen';
import {
  chipTextColor,
  GiftButton,
  GiftChip,
  GiftIcon,
  GiftIconButton,
} from '@/components/Gifts/GiftUi';
import { TakeBackSheet } from '@/components/Gifts/TakeBackSheet';
import { BackButton } from '@/components/ui/back-button';
import { Text } from '@/components/ui/text';
import { path } from '@/constants/path';
import { GiftCancelledError, GiftUnconfirmedError, useTakeBackGift } from '@/hooks/useGiftActions';
import { useGiftConfig, useSentGifts } from '@/hooks/useGifts';
import { useShareGift } from '@/hooks/useShareGift';
import { formatGiftMoney, formatGiftValue } from '@/lib/gifts/format';
import { buildGiftLink } from '@/lib/gifts/link';
import { readGiftSecret } from '@/lib/gifts/secretStorage';
import { cn } from '@/lib/utils';
import { userFacingErrorMessage } from '@/lib/utils/userFacingError';
import { useGiftStore } from '@/store/useGiftStore';

import type { SentGift } from '@/lib/gifts/types';

type Filter = 'all' | 'waiting' | 'opened';

const isWaiting = (gift: SentGift) => gift.status === 'active';
const isOpened = (gift: SentGift) => gift.status === 'claimed' || gift.status === 'opened';

/** The gifts the user sent: share one again, take one back, see what they earned. */
export default function YourGiftsScreen() {
  const { headerTop, bottom } = useGiftFrame();
  const { data, isPending, isError, isRefetching, refetch } = useSentGifts();
  const { data: config } = useGiftConfig();
  const { takeBack, isPending: isTakingBack } = useTakeBackGift();
  const [filter, setFilter] = useState<Filter>('all');
  const [asked, setAsked] = useState<SentGift | null>(null);
  const [isAsking, setIsAsking] = useState(false);

  const gifts = useMemo(() => data?.gifts ?? [], [data?.gifts]);
  const counts = {
    waiting: gifts.filter(isWaiting).length,
    opened: gifts.filter(isOpened).length,
  };
  const shown =
    filter === 'waiting'
      ? gifts.filter(isWaiting)
      : filter === 'opened'
        ? gifts.filter(isOpened)
        : gifts;
  // A filter that emptied (the last waiting gift was opened) has nothing to show.
  const isEmptyFilter = filter !== 'all' && counts[filter] === 0;
  useEffect(() => {
    if (isEmptyFilter) setFilter('all');
  }, [isEmptyFilter]);

  const confirmTakeBack = async () => {
    if (!asked) return;
    try {
      await takeBack(asked.depositIndex);
      setIsAsking(false);
      Toast.show({
        type: 'success',
        text1: `${formatGiftValue(asked)} is back in your wallet`,
        props: { badgeText: '' },
      });
    } catch (error) {
      if (error instanceof GiftCancelledError) return;
      setIsAsking(false);
      if (error instanceof GiftUnconfirmedError) {
        Toast.show({ type: 'info', text1: 'Still taking it back. Check again in a minute.' });
        return;
      }
      // The usual reason a take-back is refused: the friend got there first.
      const latest = (await refetch()).data?.gifts.find(
        gift => gift.depositIndex === asked.depositIndex,
      );
      if (latest && isOpened(latest)) {
        Toast.show({
          type: 'info',
          text1: 'Your friend opened it first',
          text2: 'The gift is theirs.',
        });
      } else if (latest?.status === 'reclaimed') {
        // By an earlier try, or on another device.
        Toast.show({ type: 'info', text1: 'This gift is already back in your wallet' });
      } else {
        Toast.show({
          type: 'error',
          text1: 'We couldn’t take it back',
          text2: userFacingErrorMessage(error, 'Your gift is still open. Please try again.'),
        });
      }
    }
  };

  const summary = data?.summary;
  const showBonus =
    !!summary &&
    (summary.earnedUsd > 0 ||
      summary.pendingUsd > 0 ||
      (config?.bonus.enabled && config.bonus.senderBonusUsd > 0));

  return (
    <GiftScreen>
      <GiftHeader
        title="Your gifts"
        style={{ marginTop: headerTop }}
        left={<BackButton variant="header" fallbackHref={path.HOME} />}
        right={
          config?.enabled ? (
            <GiftIconButton label="Send a gift" onPress={() => router.push(path.GIFT_SEND)}>
              <GiftIcon name="plus" />
            </GiftIconButton>
          ) : undefined
        }
      />
      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching && !isTakingBack}
            onRefresh={() => void refetch()}
            tintColor="#FFFFFF"
          />
        }
        contentContainerStyle={{ flexGrow: 1, paddingBottom: bottom, paddingHorizontal: 16 }}
      >
        {isPending ? (
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator color="#FFFFFF" />
          </View>
        ) : isError ? (
          <View className="flex-1 items-center justify-center gap-5">
            <Text className="text-center text-[16px] leading-[23px] text-white/65">
              We couldn’t load your gifts.
            </Text>
            <View className="w-[200px]">
              <GiftButton label="Try again" variant="secondary" onPress={() => void refetch()} />
            </View>
          </View>
        ) : (
          <>
            {showBonus && (
              <View className="items-center pt-6">
                <Text className="text-[16px] text-white/70">Bonus earned</Text>
                <Text className="mt-1 text-[45px] font-semibold leading-[54px] text-white">
                  {formatGiftMoney(summary.earnedUsd)}
                </Text>
                {summary.pendingUsd > 0 && (
                  <View className="mt-3">
                    <GiftChip
                      label={`+${formatGiftMoney(summary.pendingUsd)} on the way`}
                      tone="green"
                    />
                  </View>
                )}
                <Text className="mt-[13px] text-center text-[13px] text-white/60">
                  {`${summary.friendsCounted} of ${summary.friendsMax} friends counted towards your bonus`}
                </Text>
              </View>
            )}

            {gifts.length > 0 && (
              <View className="mt-6 flex-row gap-2">
                {(
                  [
                    ['all', 'All'],
                    ['waiting', `Waiting · ${counts.waiting}`],
                    ['opened', `Opened · ${counts.opened}`],
                  ] as const
                )
                  .filter(([key]) => key === 'all' || counts[key] > 0)
                  .map(([key, label]) => (
                    <Pressable
                      key={key}
                      accessibilityRole="button"
                      accessibilityState={{ selected: filter === key }}
                      onPress={() => setFilter(key)}
                      className={cn(
                        'h-9 items-center justify-center rounded-full px-4 active:opacity-80',
                        filter === key ? 'bg-white' : 'bg-white/10',
                      )}
                    >
                      <Text
                        className="text-[14px] font-semibold"
                        style={chipTextColor(filter === key)}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  ))}
              </View>
            )}

            {shown.length > 0 ? (
              <Animated.View
                layout={LinearTransition.duration(250)}
                // Not classes: an animated view drops them on web.
                style={styles.list}
              >
                {shown.map((gift, index) => (
                  <Animated.View
                    key={gift.id}
                    entering={FadeIn.duration(250)}
                    exiting={FadeOut.duration(150)}
                    style={index < shown.length - 1 && styles.divided}
                  >
                    <GiftRow
                      gift={gift}
                      onTakeBack={() => {
                        setAsked(gift);
                        setIsAsking(true);
                      }}
                    />
                  </Animated.View>
                ))}
              </Animated.View>
            ) : (
              <View className="flex-1 items-center justify-center gap-5 py-10">
                <Text className="max-w-[280px] text-center text-[16px] leading-[23px] text-white/65">
                  Gifts you send will show up here.
                </Text>
                {config?.enabled && (
                  <View className="w-[200px]">
                    <GiftButton label="Send a gift" onPress={() => router.push(path.GIFT_SEND)} />
                  </View>
                )}
              </View>
            )}
          </>
        )}
      </ScrollView>
      <TakeBackSheet
        gift={asked}
        isOpen={isAsking}
        isPending={isTakingBack}
        onClose={() => setIsAsking(false)}
        onConfirm={() => void confirmTakeBack()}
      />
    </GiftScreen>
  );
}

function GiftRow({ gift, onTakeBack }: { gift: SentGift; onTakeBack: () => void }) {
  const { share } = useShareGift();
  // Only the device that made the link still has it.
  const linkKey = useGiftStore(state => state.sentKeys[gift.depositIndex]);
  const { chip, detail, note } = giftRowCopy(gift);

  const shareAgain = async () => {
    const secret = await readGiftSecret('sent', linkKey).catch(() => null);
    if (!secret) {
      Toast.show({
        type: 'error',
        text1: 'This device no longer has the link',
        text2: 'You can still take the gift back.',
      });
      return;
    }
    await share(buildGiftLink(gift.depositIndex, secret));
  };

  return (
    <View className="flex-row gap-[14px] py-[14px] pl-[14px] pr-4">
      <GiftThumbnail theme={gift.theme} />
      <View className="min-w-0 flex-1">
        <View className="flex-row items-center justify-between gap-2">
          <Text numberOfLines={1} className="shrink text-[16px] font-semibold text-white">
            {`${formatGiftValue(gift)} ${gift.symbol}`}
          </Text>
          <GiftChip label={chip.label} tone={chip.tone} />
        </View>
        <Text numberOfLines={1} className="mt-[2px] text-[14px] text-white/60">
          {detail}
        </Text>
        {note && (
          <Text
            className={cn(
              'mt-1 text-[13px] leading-[18px]',
              note.isGood ? 'text-[#94F27F]' : 'text-white/60',
            )}
          >
            {note.text}
          </Text>
        )}
        {isWaiting(gift) && (
          <View className="flex-row gap-2 pt-[9px]">
            <RowButton label="Take it back" onPress={onTakeBack} />
            {!!linkKey && <RowButton label="Share again" onPress={() => void shareAgain()} />}
          </View>
        )}
      </View>
    </View>
  );
}

function RowButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      className="h-[38px] flex-1 items-center justify-center rounded-full bg-[#2F2F2F] px-4 active:opacity-80"
    >
      <Text className="text-[14px] font-semibold text-white">{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: { backgroundColor: '#1C1C1C', borderRadius: 20, marginTop: 16, overflow: 'hidden' },
  divided: { borderBottomColor: '#2A2A2A', borderBottomWidth: 1 },
});
