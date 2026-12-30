import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';

import { GiftCard } from '@/components/Gifts/GiftCard';
import {
  GIFT_FRAME_HEIGHT,
  GIFT_FRAME_WIDTH,
  GiftGlow,
  GiftHeader,
  GiftScreen,
  Snowfall,
  useGiftFrame,
} from '@/components/Gifts/GiftScreen';
import { giftArt, giftTheme } from '@/components/Gifts/giftThemes';
import { GiftButton, GiftChip, GiftIcon, GiftIconButton } from '@/components/Gifts/GiftUi';
import { Text } from '@/components/ui/text';
import { formatGiftValue } from '@/lib/gifts/format';

import type { PublicGift } from '@/lib/gifts/types';

/**
 * The opening, in milliseconds from the tap. The box shakes, its lid lifts and
 * light comes out; it holds there for the design's 0.9 seconds; then the lid
 * flies off and the card rises out as the next screen dissolves in over 0.5.
 */
const LID_LIFTS_AT = 320;
const HOLD = 900;
const OPENS_AT = LID_LIFTS_AT + HOLD;
const DISSOLVE = 500;

/** The artwork's places in the design frame. */
const CLOSED = { left: 57, top: 270, width: 306, height: 340 };
const AJAR = { left: 57, top: 282, width: 306, height: 392 };
const OPEN = { left: 86, top: 470, width: 248, height: 216 };
const LID = { left: 72.5 - 89, top: 457.4 - 83.5, width: 178, height: 167 };
const CARD_WIDTH = 356.04;
const CARD = { left: 212.8 - CARD_WIDTH / 2, top: 309.7 - 195.04 / 2 };
/** Where the lid sits on the ajar box, relative to where it lands: measured off the two drawings. */
const LID_START = { x: 152.7, y: -53, scale: 1.52, rotate: 4 };

const DEG = 'deg';

export type GiftOpeningProps = {
  gift: PublicGift;
  /** They just signed up to open it. */
  isNew: boolean;
  isCollecting: boolean;
  onOpened: () => void;
  onCollect: () => void;
  onClose: () => void;
};

/** Tap the box, watch it open, and add what's inside to the wallet. */
export function GiftOpening({
  gift,
  isNew,
  isCollecting,
  onOpened,
  onCollect,
  onClose,
}: GiftOpeningProps) {
  // Kept: a gift whose sender's app reports its design late must not change boxes as it opens.
  const [theme] = useState(() => giftTheme(gift.theme));
  const { headerTop, frameTop, bottom, scale } = useGiftFrame({ isCentred: true });
  const reduceMotion = useReducedMotion();
  const [phase, setPhase] = useState<'tap' | 'opening' | 'opened'>('tap');
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const bob = useSharedValue(0);
  const nudge = useSharedValue(0);
  const shake = useSharedValue(0);
  const ajar = useSharedValue(0);
  const tremble = useSharedValue(0);
  const burst = useSharedValue(0);
  const opened = useSharedValue(0);
  const settle = useSharedValue(0);
  const lid = useSharedValue(0);
  const rise = useSharedValue(0);
  const lights = useSharedValue(0);

  // Waiting to be tapped: it bobs, and gives a little shake now and then.
  useEffect(() => {
    if (reduceMotion) return;
    bob.value = withRepeat(
      withTiming(1, { duration: 1900, easing: Easing.inOut(Easing.sin) }),
      -1,
      true,
    );
    nudge.value = withRepeat(
      withSequence(
        withDelay(1800, withTiming(-2.4, { duration: 80 })),
        withTiming(2.4, { duration: 110 }),
        withTiming(-1.6, { duration: 100 }),
        withTiming(1, { duration: 90 }),
        withTiming(0, { duration: 80 }),
      ),
      -1,
      false,
    );
    return () => {
      cancelAnimation(bob);
      cancelAnimation(nudge);
    };
  }, [bob, nudge, reduceMotion]);

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  const after = useCallback((ms: number, run: () => void) => {
    timers.current.push(setTimeout(run, ms));
  }, []);

  const open = useCallback(() => {
    if (phase !== 'tap') return;
    setPhase('opening');
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);

    if (reduceMotion) {
      // The three drawings, dissolving into one another.
      ajar.value = withTiming(1, { duration: 300 });
      lights.value = withTiming(1, { duration: 300 });
      const jump = { duration: 0 };
      lid.value = withDelay(OPENS_AT, withTiming(1, jump));
      rise.value = withDelay(OPENS_AT, withTiming(1, jump));
      settle.value = withDelay(OPENS_AT, withTiming(1, jump));
      opened.value = withDelay(OPENS_AT, withTiming(1, { duration: DISSOLVE }));
    } else {
      cancelAnimation(nudge);
      nudge.value = withTiming(0, { duration: 60 });
      bob.value = withTiming(0, { duration: 200 });
      shake.value = withSequence(
        withTiming(-3, { duration: 55 }),
        withTiming(3.5, { duration: 65 }),
        withTiming(-4.5, { duration: 65 }),
        withTiming(4.5, { duration: 65 }),
        withTiming(-2, { duration: 60 }),
        withTiming(0, { duration: 60 }),
      );
      const lifts = (duration: number, easing = Easing.out(Easing.cubic)) =>
        withDelay(LID_LIFTS_AT, withTiming(1, { duration, easing }));
      ajar.value = lifts(130);
      lights.value = lifts(420);
      burst.value = lifts(650);
      tremble.value = withDelay(
        LID_LIFTS_AT + 120,
        withSequence(
          withRepeat(withTiming(1, { duration: 70 }), Math.floor((HOLD - 160) / 70), true),
          withTiming(0, { duration: 40 }),
        ),
      );
      opened.value = withDelay(OPENS_AT, withTiming(1, { duration: 120 }));
      settle.value = withDelay(OPENS_AT, withSpring(1, { damping: 13, stiffness: 150 }));
      lid.value = withDelay(
        OPENS_AT,
        withTiming(1, { duration: 780, easing: Easing.bezier(0.2, 0.7, 0.3, 1) }),
      );
      rise.value = withDelay(OPENS_AT + 70, withSpring(1, { damping: 15, stiffness: 95 }));
    }

    after(LID_LIFTS_AT, () => {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
    });
    after(OPENS_AT, () => {
      setPhase('opened');
      onOpened();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => undefined,
      );
    });
  }, [
    after,
    ajar,
    bob,
    burst,
    lid,
    lights,
    nudge,
    onOpened,
    opened,
    phase,
    reduceMotion,
    rise,
    settle,
    shake,
    tremble,
  ]);

  const closedStyle = useAnimatedStyle(() => ({
    opacity: 1 - ajar.value,
    transform: [
      { translateY: -7 * bob.value },
      { rotate: `${nudge.value + shake.value}${DEG}` },
      { scale: 1 + Math.abs(shake.value) * 0.006 },
    ],
  }));
  const ajarStyle = useAnimatedStyle(() => ({
    opacity: ajar.value * (1 - opened.value),
    transform: [
      { rotate: `${(tremble.value - 0.5) * 1.1 * ajar.value}${DEG}` },
      { scale: interpolate(ajar.value, [0, 1], [0.97, 1]) },
    ],
  }));
  // Starts exactly over the ajar box, which is drawn larger, and settles into place.
  const openStyle = useAnimatedStyle(() => ({
    opacity: opened.value,
    transform: [
      { translateX: 10 * (1 - settle.value) },
      { translateY: -28 * (1 - settle.value) },
      { scale: 1.15 - 0.15 * settle.value },
    ],
  }));
  const lidStyle = useAnimatedStyle(() => {
    const left = 1 - lid.value;
    return {
      opacity: opened.value,
      transform: [
        { translateX: LID_START.x * left },
        // Up and over, then down beside the box.
        { translateY: LID_START.y * left - 130 * Math.sin(Math.PI * lid.value) },
        { scale: 1 + (LID_START.scale - 1) * left },
        { rotate: `${interpolate(lid.value, [0, 0.45, 1], [LID_START.rotate, -34, -14])}${DEG}` },
      ],
    };
  });
  const cardStyle = useAnimatedStyle(() => ({
    opacity: reduceMotion
      ? opened.value
      : interpolate(rise.value, [0, 0.12, 0.3], [0, 0.6, 1], 'clamp'),
    transform: [
      // Starts small, down inside the open box, and clears its rim before it outgrows it.
      { translateY: 205 * (1 - rise.value) },
      { scale: interpolate(rise.value, [0, 1], [0.2, 1]) },
      { rotate: `${interpolate(rise.value, [0, 1], [4, -3])}${DEG}` },
    ],
  }));
  const tapLights = useAnimatedStyle(() => ({ opacity: 1 - lights.value }));
  const openingLights = useAnimatedStyle(() => ({ opacity: lights.value * (1 - opened.value) }));
  const openedLights = useAnimatedStyle(() => ({ opacity: opened.value }));
  const burstStyle = useAnimatedStyle(() => ({
    opacity: burst.value * (1 - opened.value),
    transform: [{ scale: interpolate(burst.value, [0, 1], [0.3, 1]) }],
  }));

  const amount = formatGiftValue(gift);

  return (
    <GiftScreen
      background={
        <>
          <Animated.View style={[StyleSheet.absoluteFill, tapLights]}>
            <GiftGlow
              isCentred
              source={giftArt('tap-glow.svg')}
              size={600}
              x={-90}
              y={170}
              breathe
            />
          </Animated.View>
          <Animated.View style={[StyleSheet.absoluteFill, openingLights]}>
            <GiftGlow
              isCentred
              source={giftArt('opening-glow-outer.svg')}
              size={700}
              x={-140}
              y={130}
            />
            <GiftGlow
              isCentred
              source={giftArt('opening-glow-inner.svg')}
              size={440}
              x={-10}
              y={250}
            />
          </Animated.View>
          <Animated.View style={[StyleSheet.absoluteFill, openedLights]}>
            <GiftGlow
              isCentred
              source={giftArt('opened-glow-outer.svg')}
              size={700}
              x={-140}
              y={200}
            />
            <GiftGlow
              isCentred
              source={giftArt('opened-glow-inner.svg')}
              size={480}
              x={-30}
              y={250}
              breathe
            />
          </Animated.View>
          {/* One snowfall throughout, so it doesn't jump as the box opens. */}
          <Snowfall scene="tap" />
        </>
      }
    >
      {/* The design frame, shrunk as one to fit this screen. */}
      <View
        pointerEvents="box-none"
        style={[styles.frame, { top: frameTop, transform: [{ scale }] }]}
      >
        <Animated.View style={[styles.layer, OPEN, openStyle]}>
          <Image source={theme.opening.open} alt="" contentFit="contain" style={styles.fill} />
        </Animated.View>
        <Animated.View
          accessibilityElementsHidden={phase !== 'opened'}
          importantForAccessibility={phase === 'opened' ? 'auto' : 'no-hide-descendants'}
          style={[styles.layer, styles.card, CARD, cardStyle]}
        >
          <GiftCard
            theme={theme.id}
            amount={amount}
            message={gift.message}
            width={CARD_WIDTH}
            isOpened
          />
        </Animated.View>
        <Animated.View style={[styles.layer, CLOSED, closedStyle]}>
          <Image source={theme.box} alt="" contentFit="contain" style={styles.fill} />
        </Animated.View>
        <Animated.View style={[styles.layer, AJAR, ajarStyle]}>
          <Image source={theme.opening.ajar} alt="" contentFit="contain" style={styles.fill} />
        </Animated.View>
        <Animated.View style={[styles.layer, styles.burst, burstStyle]}>
          <Image
            source={giftArt('opening-glow-burst.svg')}
            alt=""
            contentFit="fill"
            style={styles.fill}
          />
        </Animated.View>
        <Animated.View style={[styles.layer, LID, lidStyle]}>
          <Image source={theme.opening.lid} alt="" contentFit="contain" style={styles.fill} />
        </Animated.View>
        {phase === 'tap' && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open your gift"
            onPress={open}
            style={styles.tapArea}
          />
        )}
      </View>

      {phase === 'tap' && (
        <>
          <Animated.View
            pointerEvents="none"
            exiting={FadeOut.duration(300)}
            style={[styles.over, { top: frameTop + (isNew ? 138 : 150) * scale }]}
          >
            {isNew && (
              <View className="mb-3">
                <GiftChip label="Your account is ready" tone="green" />
              </View>
            )}
            <Text
              accessibilityRole="header"
              className="text-center text-[36px] font-semibold leading-[43px] text-white"
            >
              Your gift is here
            </Text>
          </Animated.View>
          <Animated.View
            pointerEvents="none"
            exiting={FadeOut.duration(300)}
            style={[styles.over, { top: frameTop + 676 * scale }]}
          >
            <Text className="text-center text-[17px] font-semibold text-white">
              Tap the box to open it
            </Text>
          </Animated.View>
        </>
      )}

      {phase === 'opened' && (
        <>
          <Animated.View entering={FadeIn.duration(DISSOLVE)} style={{ marginTop: headerTop }}>
            <GiftHeader
              right={
                <View pointerEvents={isCollecting ? 'none' : 'auto'}>
                  <GiftIconButton label="Close" onPress={onClose}>
                    <GiftIcon name="x" />
                  </GiftIconButton>
                </View>
              }
            />
          </Animated.View>
          <Animated.View
            pointerEvents="none"
            entering={FadeIn.duration(DISSOLVE)}
            style={[
              styles.over,
              { top: Math.max(frameTop + 134 * scale, headerTop + (scale < 0.85 ? 34 : 48)) },
            ]}
          >
            <Text
              accessibilityRole="header"
              numberOfLines={1}
              adjustsFontSizeToFit
              className="text-center font-semibold text-white"
              style={{ fontSize: 36 * Math.max(scale, 0.8), lineHeight: 43 * Math.max(scale, 0.8) }}
            >
              {theme.greeting}
            </Text>
          </Animated.View>
          <Animated.View
            entering={(reduceMotion ? FadeIn : FadeInDown).delay(350).duration(DISSOLVE)}
            // Not classes: an animated view drops them on web.
            style={[styles.footer, { paddingBottom: bottom }]}
          >
            <GiftButton
              label={`Add ${amount} to my wallet`}
              isLoading={isCollecting}
              onPress={onCollect}
            />
            <Text className="text-center text-[13px] text-white/50">
              No fee. Confirm with your passkey.
            </Text>
          </Animated.View>
        </>
      )}
    </GiftScreen>
  );
}

const styles = StyleSheet.create({
  frame: {
    height: GIFT_FRAME_HEIGHT,
    left: '50%',
    marginLeft: -GIFT_FRAME_WIDTH / 2,
    position: 'absolute',
    transformOrigin: 'top',
    width: GIFT_FRAME_WIDTH,
  },
  layer: { position: 'absolute' },
  fill: { height: '100%', width: '100%' },
  card: { borderRadius: 25.76, boxShadow: '0px 24px 48px 0px rgba(0,0,0,0.55)' },
  burst: {
    height: 200,
    left: 160,
    mixBlendMode: 'screen',
    top: 400,
    width: 200,
  } as ViewStyle,
  tapArea: { height: 440, left: 30, position: 'absolute', top: 250, width: 360 },
  footer: {
    bottom: 0,
    gap: 14,
    left: 0,
    paddingHorizontal: 16,
    position: 'absolute',
    right: 0,
  },
  over: { alignItems: 'center', left: 16, position: 'absolute', right: 16 },
});
