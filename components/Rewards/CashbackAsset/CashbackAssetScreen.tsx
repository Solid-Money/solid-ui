import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  type LayoutChangeEvent,
  Platform,
  StyleSheet,
  View,
} from 'react-native';
import { Extrapolation, interpolate, useSharedValue } from 'react-native-reanimated';
import Carousel, { type ICarouselInstance } from 'react-native-reanimated-carousel';
import Toast from 'react-native-toast-message';
import * as Haptics from 'expo-haptics';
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
} from '@/lib/cashbackAsset';

import CashbackAssetCard, { cashbackAssetCardHeight } from './CashbackAssetCard';
import CashbackAssetPagination from './CashbackAssetPagination';

import type { AvailableCashbackAssetState } from '@/lib/types/cashback-asset';

/** The card in view's width, as a share of the screen (Eli: 262 of 419), and its cap. */
const CARD_SHARE = 0.625;
const CARD_MAX = 300;
/** How far a neighbour sits from the centre, in card widths: it peeks in at the edge. */
const NEIGHBOUR_OFFSET = 1.07;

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
 * Every asset, colour, number and line of text is served by the backend and
 * set by admins; a user without the picker is sent back.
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
      <PageLayout desktopOnly isLoading>
        {null}
      </PageLayout>
    );
  }
  if (isError && !data) {
    return (
      <PageLayout desktopOnly scrollable={false}>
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
    <PageLayout desktopOnly scrollable={false}>
      <View className="mx-auto w-full max-w-lg flex-1">
        <Header
          title={variant === 'onboarding' ? state.copy.onboardingTitle : state.copy.pickerTitle}
          backHref={exitHref}
          onBack={variant === 'onboarding' ? leave : undefined}
        />
        <CashbackAssetPicker state={state} variant={variant} onDone={leave} />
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
    <View className="min-h-[64px] flex-row items-center px-4">
      <BackButton
        variant="header"
        fallbackHref={(backHref ?? path.CASHBACK_REWARDS) as string}
        onPress={onBack}
      />
      <Text
        className="flex-1 pr-11 text-center text-[17px] font-semibold leading-6 text-white"
        style={styles.semibold}
        numberOfLines={1}
        accessibilityRole="header"
      >
        {title}
      </Text>
    </View>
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
  const lastSettled = useRef(inViewKey);
  const carousel = useRef<ICarouselInstance>(null);

  const cardWidth = Math.min(Math.round(width * CARD_SHARE), CARD_MAX);
  const cardHeight = cashbackAssetCardHeight(cardWidth);
  const stageHeight = cardHeight + 24;
  const inView = state.assets[index];
  const text = inView ? cashbackAssetCardText(state, inView) : null;
  const button = cashbackAssetButton(state, inView, variant);

  const animation = useCallback(
    (value: number) => {
      'worklet';
      const spacing = cardWidth * NEIGHBOUR_OFFSET;
      const distance = Math.abs(value);
      return {
        transform: [
          { translateX: value * spacing },
          // Neighbours sit a little lower and smaller, as in Eli's frames.
          {
            translateY: interpolate(distance, [0, 1], [0, cardHeight * 0.04], Extrapolation.CLAMP),
          },
          { scale: interpolate(distance, [0, 1], [1, 0.86], Extrapolation.CLAMP) },
        ],
        opacity: interpolate(distance, [0, 1, 2], [1, 0.7, 0], Extrapolation.CLAMP),
        zIndex: Math.round(100 - distance * 10),
      };
    },
    [cardWidth, cardHeight],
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

  return (
    <View className="flex-1" onLayout={onLayout}>
      <View className="flex-1 justify-center">
        {width > 0 ? (
          <Carousel
            key={`cashback-asset-${width}-${listKey}`}
            ref={carousel}
            width={width}
            height={stageHeight}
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
            onProgressChange={(_, absolute) => {
              progress.value = absolute;
            }}
            onSnapToItem={onSettle}
            renderItem={({ item, index: itemIndex }) => {
              const itemText = cashbackAssetCardText(state, item);
              return (
                <View
                  style={{ width, height: stageHeight }}
                  className="items-center justify-center"
                  accessible
                  accessibilityLabel={`${item.label}. ${itemText.cardLine ?? item.description}. ${itemText.badge}`}
                >
                  <CashbackAssetCard
                    option={item}
                    width={cardWidth}
                    badge={itemText.badge}
                    line={itemText.cardLine}
                    selected={itemIndex === index}
                  />
                </View>
              );
            }}
          />
        ) : null}
        <View className="mt-4">
          <CashbackAssetPagination
            labels={state.assets.map(entry => entry.label)}
            progress={progress}
            onSelect={showAsset}
          />
        </View>
      </View>

      <View className="gap-2 px-5 pb-6 pt-6">
        {text ? (
          <View className="mb-4 items-center gap-1.5">
            <Text
              className="text-center text-[14px] leading-5 text-white/50"
              style={styles.regular}
            >
              {text.lead}
            </Text>
            <Text
              className="text-center text-[26px] font-semibold leading-8 text-white"
              style={styles.semibold}
              numberOfLines={2}
              accessibilityRole="header"
            >
              {text.headline}
            </Text>
            <Text
              className="text-center text-[14px] leading-5 text-white/50"
              style={styles.regular}
            >
              {text.note}
            </Text>
          </View>
        ) : null}
        {state.current.unavailablePick && variant === 'settings' ? (
          <Text className="text-center text-[12px] leading-4 text-white/40" style={styles.regular}>
            Your earlier pick is no longer offered here, so you get {state.current.label}.
          </Text>
        ) : null}
        {/* Keyed by state: on web a changed class can keep the old one beside it. */}
        <Button
          key={button.disabled ? 'button-off' : 'button-on'}
          className={
            button.disabled ? 'h-14 rounded-full bg-white/10' : 'h-14 rounded-full bg-white'
          }
          disabled={button.disabled || choose.isPending}
          onPress={confirm}
          accessibilityLabel={button.label}
        >
          {choose.isPending ? (
            <ActivityIndicator color="#000000" />
          ) : (
            <Text
              className={
                button.disabled
                  ? 'text-base font-semibold text-white/40'
                  : 'text-base font-semibold text-black'
              }
              style={styles.semibold}
            >
              {button.label}
            </Text>
          )}
        </Button>
        <Text
          className="mt-2 text-center text-[11px] leading-4 text-white/40"
          style={styles.regular}
        >
          {variant === 'onboarding' ? state.copy.onboardingFootnote : state.copy.pickerFootnote}
        </Text>
      </View>
    </View>
  );
}

/** Where card onboarding goes after the picker: the issuance screen or the card. */
export const onboardingNext = (next: string | undefined): Href =>
  next === 'activate' ? path.CARD_ACTIVATE : path.CARD_INFO;

const styles = StyleSheet.create({
  regular: { fontFamily: 'MonaSans_400Regular' },
  semibold: { fontFamily: 'MonaSans_600SemiBold', fontWeight: 'normal' },
});
