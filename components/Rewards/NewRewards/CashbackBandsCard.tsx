import { type ComponentPropsWithoutRef, type ComponentRef, forwardRef, useState } from 'react';
import { type LayoutChangeEvent, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, withTiming } from 'react-native-reanimated';

import { Text } from '@/components/ui/text';
import { CASHBACK_EARNED_COLOR } from '@/lib/cashbackProgress';
import { cn } from '@/lib/utils';

import type { CashbackBandsSummary } from '@/lib/cashbackBands';

/** The fill's travel, as the rewards screen's other progress bars animate theirs. */
const FILL_DURATION = 500;
/** The break between the full-rate track and the rest. */
const TRACK_GAP = 4;
/** The full-rate band takes 5 parts of the bar and the rest 4 (Figma 31664:17782: 190 / 153). */
const FIRST_BAND_SHARE = 5 / 9;
const MARKER_WIDTH = 4;
/** The full-rate track once the month is past it. */
const DONE_FILL = 'rgba(148,242,127,0.4)';

/**
 * The month's spend on the band bar (Figma 31664:17782 inside the first band,
 * 31664:17822 after it): the full-rate track filling toward its limit, then the
 * rest, with a marker where the month is now.
 */
const CashbackBandBar = ({ bands }: { bands: CashbackBandsSummary }) => {
  const reduceMotion = useReducedMotion();
  const [width, setWidth] = useState(0);
  const inside = bands.state === 'inside';
  const tracks = Math.max(0, width - TRACK_GAP);
  const firstWidth = tracks * FIRST_BAND_SHARE;
  const restWidth = tracks - firstWidth;
  const firstFill = firstWidth * bands.progress.firstBand;
  const restFill = restWidth * bands.progress.rest;
  const markerCentre = inside ? firstFill : firstWidth + TRACK_GAP + restFill;
  const markerLeft = Math.min(
    Math.max(0, markerCentre - MARKER_WIDTH / 2),
    Math.max(0, width - MARKER_WIDTH),
  );

  const firstFillStyle = useAnimatedStyle(
    () => ({
      width: reduceMotion ? firstFill : withTiming(firstFill, { duration: FILL_DURATION }),
    }),
    [firstFill, reduceMotion],
  );
  const restFillStyle = useAnimatedStyle(
    () => ({
      width: reduceMotion ? restFill : withTiming(restFill, { duration: FILL_DURATION }),
    }),
    [restFill, reduceMotion],
  );
  const markerStyle = useAnimatedStyle(
    () => ({
      transform: [
        {
          translateX: reduceMotion
            ? markerLeft
            : withTiming(markerLeft, { duration: FILL_DURATION }),
        },
      ],
    }),
    [markerLeft, reduceMotion],
  );

  return (
    <View
      style={styles.bar}
      onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={[styles.track, styles.firstTrack, { width: firstWidth }]}>
        <Animated.View
          style={[
            styles.fill,
            { backgroundColor: inside ? CASHBACK_EARNED_COLOR : DONE_FILL },
            firstFillStyle,
          ]}
        />
      </View>
      <View
        style={[styles.track, styles.restTrack, { left: firstWidth + TRACK_GAP, width: restWidth }]}
      >
        <Animated.View
          style={[styles.fill, { backgroundColor: CASHBACK_EARNED_COLOR }, restFillStyle]}
        />
      </View>
      {width > 0 ? <Animated.View style={[styles.marker, markerStyle]} /> : null}
    </View>
  );
};

type CashbackBandsCardProps = ComponentPropsWithoutRef<typeof Pressable> & {
  bands: CashbackBandsSummary;
};

/**
 * "This month · Cashback · 4%" on the Rewards tab (Figma 31658:17879), for a
 * user on cashback bands. The rate is the tier's full rate, as Figma draws it in both
 * states; the bar shows how much of the band is used. Tapping it opens the
 * cashback sheet, which the parent wraps it in.
 *
 * It is the sheet's trigger: native clones `onPress` onto it, and on web it is
 * a `DialogTrigger asChild` child, so whatever the trigger passes — press
 * handlers, accessibility state, its ref — lands on the `Pressable`.
 */
const CashbackBandsCard = forwardRef<ComponentRef<typeof Pressable>, CashbackBandsCardProps>(
  ({ bands, className, ...pressableProps }, ref) => (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={`Cashback this month, ${bands.fullRateLabel}. ${
        bands.state === 'inside'
          ? `${bands.fullRateSpentLabel} of ${bands.limitLabel} spent at ${bands.fullRateLabel}`
          : `Past ${bands.limitLabel}, ${bands.baseRateLabel} on the rest`
      }`}
      {...pressableProps}
      className={cn(
        'gap-[14px] rounded-twice bg-card p-5 transition-all active:scale-95 active:opacity-80',
        className,
      )}
    >
      <View className="flex-row items-center justify-between">
        <Text style={styles.caption}>This month</Text>
        <Text style={styles.chevron}>›</Text>
      </View>
      <Text style={styles.title}>
        {'Cashback · '}
        <Text style={[styles.title, { color: CASHBACK_EARNED_COLOR }]}>{bands.fullRateLabel}</Text>
      </Text>
      <CashbackBandBar bands={bands} />
    </Pressable>
  ),
);
CashbackBandsCard.displayName = 'CashbackBandsCard';

const styles = StyleSheet.create({
  caption: {
    fontFamily: 'MonaSans_400Regular',
    fontSize: 14,
    lineHeight: 18,
    color: 'rgba(255,255,255,0.5)',
  },
  chevron: {
    fontFamily: 'MonaSans_500Medium',
    fontSize: 18,
    lineHeight: 22,
    color: 'rgba(255,255,255,0.5)',
  },
  title: {
    fontFamily: 'MonaSans_500Medium',
    fontSize: 18,
    lineHeight: 22,
    color: '#FFFFFF',
  },
  bar: { height: 18, width: '100%' },
  track: { position: 'absolute', top: 4, height: 10, borderRadius: 5, overflow: 'hidden' },
  firstTrack: { left: 0, backgroundColor: 'rgba(255,255,255,0.1)' },
  restTrack: { backgroundColor: 'rgba(255,255,255,0.06)' },
  fill: { height: '100%', borderRadius: 5 },
  marker: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: MARKER_WIDTH,
    height: 18,
    borderRadius: 2,
    backgroundColor: '#FFFFFF',
  },
});

export default CashbackBandsCard;
