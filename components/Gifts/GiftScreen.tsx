import { type ReactNode, useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image, type ImageSource } from 'expo-image';

import { giftArt } from '@/components/Gifts/giftThemes';
import { Text } from '@/components/ui/text';

/** The width every gift screen is drawn at; wider windows centre a column of it. */
export const GIFT_FRAME_WIDTH = 419;
export const GIFT_FRAME_HEIGHT = 932;
/** Where the frame's top buttons sit, under a 59pt status bar. */
const FRAME_HEADER_TOP = 68;
const HEADER_HEIGHT = 44;
/** Past any phone held upright: a tablet, or a browser window. */
const WIDE = 600;

/**
 * Screen position of the frame's top edge, so the header clears this device's status bar.
 *
 * `isCentred` is for the screens drawn as one scene: in a wide window taller
 * than the frame, they stand in the middle of it. Anything laid out by the
 * frame, a `GiftGlow` included, has to be asked for the same way.
 */
export const useGiftFrame = ({ isCentred = false }: { isCentred?: boolean } = {}) => {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const phoneHeaderTop = Math.max(insets.top + 9, 24);
  const phoneFrameTop = phoneHeaderTop - FRAME_HEADER_TOP;
  const isWide = width >= WIDE;
  const spare = isCentred && isWide ? height - phoneFrameTop - GIFT_FRAME_HEIGHT : 0;
  const offset = Math.max(0, spare) / 2;
  const headerTop = phoneHeaderTop + offset;
  const frameTop = phoneFrameTop + offset;
  return {
    isWide,
    headerTop,
    /** Where content under the header starts. */
    contentTop: headerTop + HEADER_HEIGHT,
    frameTop,
    columnWidth: Math.min(width, GIFT_FRAME_WIDTH),
    /** Shrinks artwork, never text, to what this screen has room for. */
    scale: Math.min(1, width / GIFT_FRAME_WIDTH, (height - phoneFrameTop) / GIFT_FRAME_HEIGHT),
    windowWidth: width,
    windowHeight: height,
    bottom: Math.max(insets.bottom, 24) + offset,
  };
};

/**
 * A soft light behind the artwork, by its place in the design frame. Glows are
 * laid over the whole window, not the column, so a wide window shows no edge.
 */
export function GiftGlow({
  source,
  size,
  x,
  y = 0,
  top,
  isCentred,
  breathe = false,
}: {
  source: ImageSource;
  size: number;
  x: number;
  y?: number;
  /** Where it goes instead of `y`, for a light that belongs to what it's laid out beside. */
  top?: number;
  /** As the screen it lights asked of `useGiftFrame`. */
  isCentred?: boolean;
  /** Swells and settles, slowly. */
  breathe?: boolean;
}) {
  const { frameTop, scale } = useGiftFrame({ isCentred });
  const reduceMotion = useReducedMotion();
  const breath = useSharedValue(0);

  useEffect(() => {
    if (!breathe || reduceMotion) return;
    breath.value = withRepeat(
      withTiming(1, { duration: 2600, easing: Easing.inOut(Easing.sin) }),
      -1,
      true,
    );
    return () => cancelAnimation(breath);
  }, [breath, breathe, reduceMotion]);

  const style = useAnimatedStyle(() => ({
    opacity: 1 - breath.value * 0.18,
    transform: [{ scale: 1 + breath.value * 0.06 }],
  }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.glow,
        {
          width: size,
          height: size,
          marginLeft: x - GIFT_FRAME_WIDTH / 2,
          top: top ?? frameTop + (y + size / 2) * scale - size / 2,
        },
        style,
      ]}
    >
      <Image source={source} alt="" contentFit="fill" style={{ width: size, height: size }} />
    </Animated.View>
  );
}

const SNOW = {
  ready: { source: giftArt('ready-snow.svg'), width: 398.831, height: 338.688 },
  page: { source: giftArt('page-snow.svg'), width: 417.607, height: 531.221 },
  tap: { source: giftArt('tap-snow.svg'), width: 407.699, height: 797.153 },
  opening: { source: giftArt('opening-snow.svg'), width: 398.272, height: 812.306 },
  opened: { source: giftArt('opened-snow.svg'), width: 369.541, height: 636.487 },
} as const;

/** How fast the flakes come down, in points a second. */
const SNOW_SPEED = 26;

/**
 * The design's snow, falling: its drawing repeated down and across the window,
 * sliding by exactly one repeat so the loop has no seam, with a slight drift.
 */
export function Snowfall({ scene }: { scene: keyof typeof SNOW }) {
  const { windowWidth, windowHeight } = useGiftFrame();
  const reduceMotion = useReducedMotion();
  const { source, width, height } = SNOW[scene];
  const fall = useSharedValue(0);
  const drift = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) return;
    fall.value = withRepeat(
      withTiming(1, { duration: (height / SNOW_SPEED) * 1000, easing: Easing.linear }),
      -1,
      false,
    );
    drift.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 4200, easing: Easing.inOut(Easing.sin) }),
        withTiming(-1, { duration: 4200, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      true,
    );
    return () => {
      cancelAnimation(fall);
      cancelAnimation(drift);
    };
  }, [drift, fall, height, reduceMotion]);

  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: (fall.value - 1) * height }, { translateX: drift.value * 8 }],
  }));

  const across = Math.ceil(windowWidth / GIFT_FRAME_WIDTH / 2 - 0.5);
  const columns = Array.from({ length: across * 2 + 1 }, (_, i) => i - across);
  const rows = Array.from({ length: Math.ceil(windowHeight / height) + 1 }, (_, i) => i);

  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, style]}
    >
      {columns.map(column =>
        rows.map(row => (
          <Image
            key={`${column}:${row}`}
            source={source}
            alt=""
            contentFit="fill"
            style={{
              position: 'absolute',
              left: '50%',
              marginLeft: column * GIFT_FRAME_WIDTH - width / 2,
              top: row * height,
              width,
              height,
            }}
          />
        )),
      )}
    </Animated.View>
  );
}

/** The gift box, bobbing gently where it stands. */
export function FloatingGift({
  source,
  width,
  height,
  delay = 0,
}: {
  source: ImageSource;
  width: number;
  height: number;
  delay?: number;
}) {
  const reduceMotion = useReducedMotion();
  const lift = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) return;
    lift.value = withDelay(
      delay,
      withRepeat(withTiming(1, { duration: 2200, easing: Easing.inOut(Easing.sin) }), -1, true),
    );
    return () => cancelAnimation(lift);
  }, [delay, lift, reduceMotion]);

  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: -7 * lift.value }, { rotate: `${-0.8 + lift.value * 1.6}deg` }],
  }));

  return (
    <Animated.View style={[{ width, height }, style]}>
      <Image source={source} alt="" contentFit="contain" style={{ width, height }} />
    </Animated.View>
  );
}

/** One gift screen: its lights across the window, its content in the centred column. */
export function GiftScreen({
  background,
  children,
  backgroundColor = '#111111',
}: {
  background?: ReactNode;
  children: ReactNode;
  backgroundColor?: string;
}) {
  return (
    <View style={[styles.screen, { backgroundColor }]}>
      {background && (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {background}
        </View>
      )}
      <View style={styles.column}>{children}</View>
    </View>
  );
}

export function GiftHeader({
  title,
  left,
  right,
  style,
}: {
  title?: string;
  left?: ReactNode;
  right?: ReactNode;
  style?: ViewStyle;
}) {
  return (
    <View
      className="flex-row items-center justify-between px-4"
      style={[{ height: HEADER_HEIGHT }, style]}
    >
      <View className="min-w-11 items-start">{left}</View>
      {title && (
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          className="flex-1 text-center text-[17px] font-semibold text-white"
        >
          {title}
        </Text>
      )}
      <View className="min-w-11 items-end">{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, overflow: 'hidden' },
  column: { alignSelf: 'center', flex: 1, maxWidth: GIFT_FRAME_WIDTH, width: '100%' },
  glow: { left: '50%', position: 'absolute' },
});
