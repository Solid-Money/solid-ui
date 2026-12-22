import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import Toast from 'react-native-toast-message';
import { Redirect, router } from 'expo-router';
import * as Sentry from '@sentry/react-native';

import { GiftAdded } from '@/components/Gifts/GiftAdded';
import { GiftOpening } from '@/components/Gifts/GiftOpening';
import { GiftLoading, parseGiftIndex } from '@/components/Gifts/GiftPageScreen';
import { GiftUnavailable } from '@/components/Gifts/GiftUnavailable';
import { path } from '@/constants/path';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { GiftCancelledError, GiftUnconfirmedError, useClaimGift } from '@/hooks/useGiftActions';
import { forgetSpentGift, usePublicGift, useReceivedLink, useSentGifts } from '@/hooks/useGifts';
import { track } from '@/lib/analytics';
import { isAnyHTTPError } from '@/lib/utils';
import { userFacingErrorMessage } from '@/lib/utils/userFacingError';
import { isClaimUnresolved, useGiftStore } from '@/store/useGiftStore';

import type { GiftClaimResult, PublicGift } from '@/lib/gifts/types';

/**
 * Where a signed-in user opens the gift their link holds: the box, what's
 * inside, and the money going into their wallet. Leaving early costs nothing —
 * the gift stays on this device, and Home says it's waiting.
 */
export default function OpenGiftScreen({
  rawIndex,
  isNew,
}: {
  rawIndex: string | undefined;
  isNew: boolean;
}) {
  const index = parseGiftIndex(rawIndex);
  const link = useReceivedLink(index);
  const key = link.status === 'ready' ? link.key : null;
  const { data: gift, error, refetch } = usePublicGift(index, key);
  const sent = useSentGifts();
  const { claim, resume, isPending } = useClaimGift();
  const [added, setAdded] = useState<{
    gift: PublicGift;
    result: GiftClaimResult | null;
  } | null>(null);
  const [isResuming, setIsResuming] = useState(true);
  const hasResumed = useRef(false);
  const isUnresolved = useGiftStore(store =>
    isClaimUnresolved(store.waiting.find(item => item.index === index)),
  );

  /** An earlier visit may have collected it just as the app closed. */
  const pickUp = useCallback(async () => {
    if (index === null || !key || !gift) return;
    setIsResuming(true);
    const result = await resume(index, key).catch(reason => {
      Sentry.captureException(reason, { tags: { type: 'gift_claim_resume_error' } });
      return undefined;
    });
    if (result !== undefined) setAdded({ gift, result });
    setIsResuming(false);
  }, [gift, index, key, resume]);

  useEffect(() => {
    if (!gift || hasResumed.current) return;
    hasResumed.current = true;
    void pickUp();
  }, [gift, pickUp]);

  const state = gift?.state;
  useEffect(() => {
    if (added || isResuming || isPending || index === null || !key) return;
    if (state && state !== 'waiting') void forgetSpentGift(index, key);
  }, [added, index, isPending, isResuming, key, state]);

  const collect = useCallback(async () => {
    if (link.status !== 'ready' || !gift) return;
    try {
      const result = await claim(link.index, link.key, link.secret);
      setAdded({ gift, result });
    } catch (reason) {
      if (reason instanceof GiftCancelledError) return;
      if (reason instanceof GiftUnconfirmedError) {
        Toast.show({
          type: 'info',
          text1: 'Still adding your gift',
          text2: 'It will be in your wallet in a moment.',
        });
        router.replace(path.HOME);
        return;
      }
      // Refused: most likely someone else opened it first, which this then shows.
      const latest = await refetch();
      if (latest.data && latest.data.state !== 'waiting') return;
      Toast.show({
        type: 'error',
        text1: 'We couldn’t add your gift',
        text2: userFacingErrorMessage(reason, 'It’s still yours to open. Please try again.'),
      });
    }
  }, [claim, gift, link, refetch]);

  const onOpened = useCallback(() => {
    track(TRACKING_EVENTS.GIFT_OPENED, { deposit_index: index, is_new: isNew });
  }, [index, isNew]);

  // The sender, trying their own link: it would only pay them back.
  const isOwn = !added && sent.data?.gifts.some(item => item.depositIndex === index);
  if (isOwn) return <Redirect href={path.GIFTS} />;

  let screen: { id: string; content: React.ReactNode };
  if (added) {
    screen = { id: 'added', content: <GiftAdded gift={added.gift} result={added.result} /> };
  } else if (link.status === 'missing') {
    screen = { id: 'not_found', content: <GiftUnavailable reason="not_found" /> };
  } else if (error && !gift) {
    screen = isAnyHTTPError(error, [400, 404])
      ? { id: 'not_found', content: <GiftUnavailable reason="not_found" /> }
      : {
          id: 'offline',
          content: <GiftUnavailable reason="offline" onRetry={() => void refetch()} />,
        };
  } else if (!gift || isResuming || sent.isPending) {
    screen = { id: 'loading', content: <GiftLoading /> };
  } else if (gift.state === 'opened' && !isPending && isUnresolved) {
    // Most likely opened by us, but we can't see that yet: not "already opened".
    screen = {
      id: 'offline',
      content: <GiftUnavailable reason="offline" onRetry={() => void pickUp()} />,
    };
  } else if (gift.state !== 'waiting' && !isPending) {
    screen = { id: gift.state, content: <GiftUnavailable reason={gift.state} /> };
  } else {
    screen = {
      id: 'open',
      content: (
        <GiftOpening
          gift={gift}
          isNew={isNew}
          isCollecting={isPending}
          onOpened={onOpened}
          onCollect={() => void collect()}
          onClose={() => router.replace(path.HOME)}
        />
      ),
    };
  }

  return (
    <View className="flex-1 bg-[#111111]">
      <Animated.View
        key={screen.id}
        entering={FadeIn.duration(300)}
        exiting={FadeOut.duration(300)}
        style={StyleSheet.absoluteFill}
      >
        {screen.content}
      </Animated.View>
    </View>
  );
}
