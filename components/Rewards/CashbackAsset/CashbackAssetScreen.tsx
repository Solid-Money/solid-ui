import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  type LayoutChangeEvent,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  ReduceMotion,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Carousel, { type ICarouselInstance } from 'react-native-reanimated-carousel';
import Toast from 'react-native-toast-message';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { type Href, Redirect, router } from 'expo-router';

import PageLayout from '@/components/PageLayout';
import { BackButton } from '@/components/ui/back-button';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { path } from '@/constants/path';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { useCashbackAsset, useChooseCashbackAsset } from '@/hooks/useCashbackAsset';
import { track } from '@/lib/analytics';
import {
  cashbackAssetButton,
  cashbackAssetCardText,
  type CashbackAssetPickerVariant,
  fillCashbackAssetCopy,
  initialCashbackAssetIndex,
  onboardingNeedsSave,
  readCashbackAssetError,
  withAlpha,
} from '@/lib/cashbackAsset';

import CashbackAssetCard, { cashbackAssetCardHeight, UNAVAILABLE_TINT } from './CashbackAssetCard';
import CashbackAssetPagination from './CashbackAssetPagination';

import type { AvailableCashbackAssetState, CashbackAssetOption } from '@/lib/types/cashback-asset';

const PICKER_WIDTH = 419;
const CARD_WIDTH = 262;
const NEIGHBOUR_SCALE = 222 / CARD_WIDTH;
const NEIGHBOUR_OFFSET = 256 / CARD_WIDTH;
const LEGACY_PICKER_FOOTNOTE = 'Applies to future rewards only.';
const PICKER_FOOTNOTE =
  'Applies to future cashback only. Referral rewards are always paid in FUSE.';

const haptic = (kind: 'select' | 'success') => {
  if (Platform.OS === 'web') return;
  if (kind === 'select') void Haptics.selectionAsync();
  else void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
};

interface CashbackAssetScreenProps {
  /**
   * `settings`: from Settings or Your rewards' Change; a change shows a toast
   * and goes back.
   * `onboarding`: once in card onboarding; Continue saves the card in view and
   * moves on to `onDone`, as does the back button (the pick can wait).
   */
  variant?: CashbackAssetPickerVariant;
  onDone?: () => void;
  /**
   * Where back goes with no history (a page opened directly on the web), and
   * where a user without the picker is sent. Your rewards and Rewards by
   * default; Settings for the picker opened from there.
   */
  exitHref?: Href;
}

/**
 * The cashback asset picker (T-505, redesigned in T-506 to Eli's design): a
 * carousel of glass cards, one per asset, the neighbours peeking in. Under it,
 * what the card in view pays on the example cashback, and the button that
 * picks it. An asset blocked where the user lives stays in the carousel,
 * greyed, with why it can't be picked and what can.
 *
 * The available assets, payout rules and configurable copy come from the backend.
 */
export default function CashbackAssetScreen({
  variant = 'settings',
  onDone,
  exitHref,
}: CashbackAssetScreenProps) {
  const { state, data, isLoading, isError, refetch } = useCashbackAsset();
  const viewed = useRef(false);
  const leave = useCallback(() => {
    if (onDone) onDone();
    else if (router.canGoBack()) router.back();
    else router.replace(exitHref ?? path.CASHBACK_REWARDS);
  }, [onDone, exitHref]);

  // Once per visit, when the picker first loads.
  useEffect(() => {
    if (!state || viewed.current) return;
    viewed.current = true;
    track(TRACKING_EVENTS.CASHBACK_ASSET_SCREEN_VIEWED, {
      current: state.current.asset,
      is_default: state.current.isDefault,
      can_change: state.change.allowed,
      source: variant,
    });
  }, [state, variant]);

  if (isLoading) {
    return (
      <PageLayout desktopOnly isLoading className="!bg-[#111111]">
        {null}
      </PageLayout>
    );
  }
  if (isError && !data) {
    return (
      <PageLayout desktopOnly scrollable={false} className="!bg-[#111111]">
        <Header
          title=""
          backHref={exitHref}
          onBack={variant === 'onboarding' ? leave : undefined}
        />
        <View className="flex-1 items-center justify-center gap-4 px-8">
          <Text className="text-center text-base text-white/70">
            Your cashback asset could not be loaded.
          </Text>
          <Button variant="secondary" className="rounded-[30px] px-8" onPress={() => refetch()}>
            <Text>Try again</Text>
          </Button>
        </View>
      </PageLayout>
    );
  }
  if (!state || state.assets.length === 0) {
    // Onboarding carries on without the picker (or with nothing to pick from);
    // elsewhere there is nothing here.
    if (variant === 'onboarding' && onDone) {
      return <OnboardingSkip onDone={onDone} />;
    }
    return <Redirect href={exitHref ?? path.REWARDS} />;
  }

  return (
    <PageLayout desktopOnly scrollable={false} className="!bg-[#111111]">
      <View className="mx-auto w-full flex-1" style={styles.screen}>
        <Header
          title={variant === 'onboarding' ? state.copy.onboardingTitle : state.copy.pickerTitle}
          backHref={exitHref}
          onBack={variant === 'onboarding' ? leave : undefined}
        />
        <ScrollView
          className="flex-1"
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <CashbackAssetPicker state={state} variant={variant} onDone={leave} />
        </ScrollView>
      </View>
    </PageLayout>
  );
}

/** Onboarding for a user without the picker: straight on to the next step. */
function OnboardingSkip({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    onDone();
  }, [onDone]);
  return (
    <PageLayout desktopOnly isLoading>
      {null}
    </PageLayout>
  );
}

function Header({
  title,
  backHref,
  onBack,
}: {
  title: string;
  backHref?: Href;
  onBack?: () => void;
}) {
  return (
    <View className="flex-row items-center px-4 pb-[14px] pt-6">
      <BackButton
        variant="header"
        className="my-0"
        style={styles.backButton}
        icon={
          <Image
            source={require('@/assets/images/cashback-picker/back.svg')}
            style={styles.backIcon}
          />
        }
        fallbackHref={(backHref ?? path.CASHBACK_REWARDS) as string}
        onPress={onBack}
      />
      <Text
        className="flex-1 text-center text-[17px] leading-6 text-white"
        style={styles.semibold}
        accessibilityRole="header"
      >
        {title}
      </Text>
      <View className="w-11" />
    </View>
  );
}

function CashbackAssetGlow({
  option,
  index,
  progress,
}: {
  option: CashbackAssetOption;
  index: number;
  progress: SharedValue<number>;
}) {
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(Math.abs(progress.value - index), [0, 1], [0.88, 0], Extrapolation.CLAMP),
  }));

  return (
    <Animated.View style={[styles.glowContainer, style]}>
      <Image
        source={require('@/assets/images/cashback-picker/glow.png')}
        tintColor={withAlpha(option.available ? option.color : UNAVAILABLE_TINT, 1)}
        style={styles.glow}
      />
    </Animated.View>
  );
}

function CashbackAssetPicker({
  state,
  variant,
  onDone,
}: {
  state: AvailableCashbackAssetState;
  variant: CashbackAssetPickerVariant;
  onDone: () => void;
}) {
  const choose = useChooseCashbackAsset();
  const [width, setWidth] = useState(0);
  const startIndex = useMemo(() => initialCashbackAssetIndex(state), [state]);
  // The card in view is kept as its asset, not its place: when a refresh
  // changes the list under the open picker (an asset switched off, say), it
  // stays on that asset, or goes back to the starting one if it is gone, and
  // never points past the end.
  const [inViewKey, setInViewKey] = useState(state.assets[startIndex]?.key);
  const found = state.assets.findIndex(entry => entry.key === inViewKey);
  const index = found === -1 ? startIndex : found;
  const listKey = state.assets.map(entry => entry.key).join(',');
  const progress = useSharedValue(startIndex);
  const carouselOpacity = useSharedValue(0);
  const hasRevealedCarousel = useRef(false);
  const lastSettled = useRef(inViewKey);
  const carousel = useRef<ICarouselInstance>(null);

  const cardWidth = Math.round((width * CARD_WIDTH) / PICKER_WIDTH);
  const cardHeight = cashbackAssetCardHeight(cardWidth);
  const carouselHeight = cardHeight + 30;
  const inView = state.assets[index];
  const text = inView ? cashbackAssetCardText(state, inView) : null;
  const button = cashbackAssetButton(state, inView, variant);
  const pickerFootnote = state.copy.pickerFootnote;
  const settingsFootnote =
    !pickerFootnote || pickerFootnote === LEGACY_PICKER_FOOTNOTE ? PICKER_FOOTNOTE : pickerFootnote;

  const carouselRevealStyle = useAnimatedStyle(() => ({ opacity: carouselOpacity.value }));

  // The carousel mounts its visible items asynchronously. Let the first centered card lay out
  // before revealing the whole carousel, including the glow behind it.
  const revealCarousel = useCallback(() => {
    if (hasRevealedCarousel.current) return;
    hasRevealedCarousel.current = true;
    carouselOpacity.value = withTiming(1, {
      duration: 220,
      easing: Easing.out(Easing.cubic),
      reduceMotion: ReduceMotion.System,
    });
  }, [carouselOpacity]);

  const animation = useCallback(
    (value: number) => {
      'worklet';
      const distance = Math.abs(value);
      return {
        transform: [
          { translateX: value * cardWidth * NEIGHBOUR_OFFSET },
          { scale: interpolate(distance, [0, 1], [1, NEIGHBOUR_SCALE], Extrapolation.CLAMP) },
        ],
        opacity: interpolate(distance, [0, 1, 2], [1, 0.7, 0], Extrapolation.CLAMP),
        zIndex: Math.round(100 - distance * 10),
      };
    },
    [cardWidth],
  );

  const onSettle = (next: number) => {
    const key = state.assets[next]?.key;
    if (!key) return;
    setInViewKey(key);
    if (key === lastSettled.current) return;
    lastSettled.current = key;
    haptic('select');
  };

  // A dot pressed (or picked by keyboard): bring its card into view.
  const showAsset = (next: number) => {
    carousel.current?.scrollTo({ index: next, animated: true });
    onSettle(next);
  };

  const confirm = () => {
    if (!inView || button.disabled || choose.isPending) return;
    if (variant === 'onboarding' && !onboardingNeedsSave(state, inView.key)) {
      onDone();
      return;
    }
    choose.mutate(
      {
        asset: inView.key,
        from: state.current.asset,
        firstPick: state.current.chosenAt === null,
        source: variant,
      },
      {
        onSuccess: next => {
          haptic('success');
          if (variant === 'settings') {
            const label = next.available ? next.current.label : inView.label;
            Toast.show({
              type: 'success',
              text1: fillCashbackAssetCopy(state.copy.changedToast, { asset: label }),
              props: { badgeText: '' },
            });
          }
          onDone();
        },
        onError: async error => {
          const reason = await readCashbackAssetError(error);
          Toast.show({ type: 'error', text1: reason.message });
        },
      },
    );
  };

  const onLayout = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);

  if (width <= 0) return <View className="grow" onLayout={onLayout} />;

  return (
    <View className="grow" onLayout={onLayout}>
      <Animated.View className="shrink-0 pb-4" style={carouselRevealStyle}>
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {state.assets.map((option, itemIndex) => (
            <CashbackAssetGlow
              key={option.key}
              option={option}
              index={itemIndex}
              progress={progress}
            />
          ))}
        </View>
        <Carousel
          key={`cashback-asset-${width}-${listKey}`}
          ref={carousel}
          width={width}
          height={carouselHeight}
          data={state.assets}
          // Remounted on a width change or a changed list: open on the card
          // in view, so what is shown and what Confirm saves stay the same
          // asset.
          defaultIndex={index}
          loop={false}
          pagingEnabled
          windowSize={5}
          customAnimation={animation}
          scrollAnimationDuration={300}
          onConfigurePanGesture={gesture => {
            gesture.activeOffsetX([-10, 10]).failOffsetY([-10, 10]);
          }}
          onProgressChange={progress}
          onSnapToItem={onSettle}
          renderItem={({ item, animationValue }) => {
            const itemText = cashbackAssetCardText(state, item);
            return (
              <View
                className="items-center pt-1"
                style={{ width, height: carouselHeight }}
                onLayout={item.key === inView?.key ? revealCarousel : undefined}
                accessible
                accessibilityLabel={`${item.label}. ${itemText.cardLine ?? item.description}. ${itemText.badge}`}
              >
                <CashbackAssetCard
                  option={item}
                  width={cardWidth}
                  badge={itemText.badge}
                  line={itemText.cardLine}
                  position={animationValue}
                />
              </View>
            );
          }}
        />
        <CashbackAssetPagination
          labels={state.assets.map(entry => entry.label)}
          activeIndex={index}
          progress={progress}
          onSelect={showAsset}
        />
      </Animated.View>

      <View className="grow justify-between gap-6 px-4 pb-[30px] pt-5">
        <View className="items-center gap-1.5 px-3">
          {text ? (
            <>
              <Text
                className="text-center text-[15px] leading-[21px] text-white/60"
                style={styles.regular}
              >
                {text.lead}
              </Text>
              <Text
                className="text-center text-[28px] leading-[39px] text-white"
                style={styles.semibold}
                accessibilityRole="header"
              >
                {text.headline}
              </Text>
              <Text
                className="text-center text-[15px] leading-[21px] text-white/60"
                style={styles.regular}
              >
                {text.note}
              </Text>
            </>
          ) : null}
          {state.current.unavailablePick && variant === 'settings' ? (
            <Text
              className="text-center text-[12px] leading-[17px] text-white/[0.45]"
              style={styles.regular}
            >
              Your earlier pick is no longer offered here, so you get {state.current.label}.
            </Text>
          ) : null}
        </View>

        <View className="gap-[14px]">
          {/* Keyed by state: on web a changed class can keep the old one beside it. */}
          <Button
            key={button.disabled ? 'button-off' : 'button-on'}
            className={button.disabled ? 'rounded-full bg-white/10' : 'rounded-full bg-white'}
            style={styles.confirmButton}
            disabled={button.disabled || choose.isPending}
            onPress={confirm}
            accessibilityLabel={button.label}
          >
            {choose.isPending ? (
              <ActivityIndicator color="#000000" />
            ) : (
              <Text
                className={button.disabled ? 'font-bold text-white/70' : 'font-bold text-black'}
                style={styles.buttonLabel}
              >
                {button.label}
              </Text>
            )}
          </Button>
          <Text
            className="text-center text-[12px] leading-[17px] text-white/[0.45]"
            style={styles.regular}
          >
            {variant === 'onboarding' ? state.copy.onboardingFootnote : settingsFootnote}
          </Text>
        </View>
      </View>
    </View>
  );
}

/** Where card onboarding goes after the picker: the issuance screen or the card. */
export const onboardingNext = (next: string | undefined): Href =>
  next === 'activate' ? path.CARD_ACTIVATE : path.CARD_INFO;

const styles = StyleSheet.create({
  screen: { maxWidth: PICKER_WIDTH },
  scrollContent: { flexGrow: 1 },
  backButton: { width: 44, height: 44 },
  backIcon: { width: 20, height: 20 },
  glowContainer: { position: 'absolute', top: -40, left: 0, right: 0, alignItems: 'center' },
  glow: { width: 458, height: 458 },
  confirmButton: { height: 'auto', minHeight: 56 },
  buttonLabel: {
    fontFamily: 'MonaSans_700Bold',
    fontWeight: 'normal',
    fontSize: 16,
    lineHeight: 23,
    textAlign: 'center',
  },
  regular: { fontFamily: 'MonaSans_400Regular' },
  semibold: { fontFamily: 'MonaSans_600SemiBold', fontWeight: 'normal' },
});
