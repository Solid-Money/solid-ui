import { useCallback, useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  interpolate,
  runOnJS,
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';

import { FloatingGift, useGiftFrame } from '@/components/Gifts/GiftScreen';
import { Text } from '@/components/ui/text';

import type { GiftTheme } from '@/components/Gifts/giftThemes';

/** The gift in the middle, and how far off its neighbours stand, as drawn. */
const GIFT = { width: 202, height: 224 };
const SPACING = 203;
/** A neighbour: 130 × 144 at 38%. */
const SIDE_SCALE = 130 / 202;
const SIDE_OPACITY = 0.38;
const SPRING = { damping: 22, stiffness: 190, mass: 0.9 };

/** Where item `index` stands from the middle, going round: -1 is the left neighbour. */
const placeOf = (index: number, position: number, count: number) => {
  'worklet';
  const raw = index - position;
  // Two designs can't stand on both sides of each other; more go round.
  if (count < 3) return raw;
  return raw - count * Math.round(raw / count);
};

function PickerGift({
  theme,
  index,
  count,
  position,
  scale,
}: {
  theme: GiftTheme;
  index: number;
  count: number;
  position: SharedValue<number>;
  scale: number;
}) {
  const style = useAnimatedStyle(() => {
    const place = placeOf(index, position.value, count);
    const distance = Math.abs(place);
    return {
      opacity: interpolate(distance, [0, 1, 1.5], [1, SIDE_OPACITY, 0], 'clamp'),
      zIndex: distance < 0.5 ? 2 : 1,
      transform: [
        { translateX: place * SPACING * scale },
        { scale: interpolate(distance, [0, 1], [1, SIDE_SCALE], 'clamp') },
      ],
    };
  });
  return (
    <Animated.View style={[styles.gift, style]}>
      <FloatingGift
        source={theme.box}
        width={GIFT.width * scale}
        height={GIFT.height * scale}
        delay={index * 350}
      />
    </Animated.View>
  );
}

function Dot({
  index,
  count,
  position,
}: {
  index: number;
  count: number;
  position: SharedValue<number>;
}) {
  const style = useAnimatedStyle(() => {
    const near = 1 - Math.min(1, Math.abs(placeOf(index, position.value, count)));
    return { width: 6 + near * 14, opacity: 0.3 + near * 0.7 };
  });
  return <Animated.View style={[styles.dot, style]} />;
}

/** Swipe, or tap a neighbour, to pick the gift's design. */
export function GiftPicker({
  themes,
  selected,
  onSelect,
}: {
  themes: GiftTheme[];
  selected: number;
  onSelect: (index: number) => void;
}) {
  const { scale } = useGiftFrame();
  const reduceMotion = useReducedMotion();
  const count = themes.length;
  // Counts up and down freely; the design in the middle is this modulo `count`.
  const position = useSharedValue(selected);
  const from = useSharedValue(selected);
  const canPick = count > 1;

  const settle = useCallback(
    (target: number) => {
      position.value = reduceMotion
        ? withTiming(target, { duration: 0 })
        : withSpring(target, SPRING);
      const next = ((target % count) + count) % count;
      if (next === selected) return;
      void Haptics.selectionAsync().catch(() => undefined);
      onSelect(next);
    },
    [count, onSelect, position, reduceMotion, selected],
  );

  // Something else chose the design: go to it the short way round.
  useEffect(() => {
    const place = placeOf(selected, Math.round(position.value), count);
    if (place !== 0) position.value = withSpring(Math.round(position.value) + place, SPRING);
  }, [count, position, selected]);

  const swipe = Gesture.Pan()
    .enabled(canPick)
    .activeOffsetX([-12, 12])
    .failOffsetY([-14, 14])
    .onBegin(() => {
      from.value = Math.round(position.value);
    })
    .onUpdate(event => {
      const moved = from.value - event.translationX / (SPACING * scale);
      position.value = count < 3 ? Math.min(count - 1 + 0.25, Math.max(-0.25, moved)) : moved;
    })
    .onEnd(event => {
      const thrown = event.translationX + event.velocityX * 0.12;
      const step = Math.abs(thrown) > (SPACING * scale) / 3 ? -Math.sign(thrown) : 0;
      const target = from.value + step;
      runOnJS(settle)(count < 3 ? Math.min(count - 1, Math.max(0, target)) : target);
    });

  return (
    <View
      accessible={canPick}
      accessibilityRole={canPick ? 'adjustable' : undefined}
      accessibilityLabel="Gift design"
      accessibilityValue={{ text: themes[selected].name }}
      accessibilityActions={canPick ? [{ name: 'increment' }, { name: 'decrement' }] : undefined}
      onAccessibilityAction={event => {
        const step = event.nativeEvent.actionName === 'increment' ? 1 : -1;
        settle(Math.round(position.value) + step);
      }}
      className="items-center"
    >
      <GestureDetector gesture={swipe}>
        <View style={[styles.stage, { height: GIFT.height * scale }]}>
          {themes.map((theme, index) => (
            <PickerGift
              key={theme.id}
              theme={theme}
              index={index}
              count={count}
              position={position}
              scale={scale}
            />
          ))}
          {canPick &&
            [-1, 1].map(side => (
              <Pressable
                key={side}
                accessible={false}
                onPress={() => {
                  const target = Math.round(position.value) + side;
                  if (count < 3 && (target < 0 || target >= count)) return;
                  settle(target);
                }}
                style={[styles.side, side < 0 ? { left: 0 } : { right: 0 }]}
              />
            ))}
        </View>
      </GestureDetector>
      <Text className="mt-1 text-[15px] font-semibold text-white">{themes[selected].name}</Text>
      {canPick && (
        <View className="mt-[10px] flex-row gap-[6px]">
          {themes.map((theme, index) => (
            <Dot key={theme.id} index={index} count={count} position={position} />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { alignItems: 'center', alignSelf: 'stretch', justifyContent: 'center' },
  gift: { position: 'absolute' },
  side: { bottom: 0, position: 'absolute', top: 0, width: 72, zIndex: 3 },
  dot: { backgroundColor: '#FFFFFF', borderRadius: 3, height: 6 },
});
