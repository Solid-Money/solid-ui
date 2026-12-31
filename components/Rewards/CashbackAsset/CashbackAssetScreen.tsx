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
import { ChevronLeft, ChevronRight } from 'lucide-react-native';

import PageLayout from '@/components/PageLayout';
import { BackButton } from '@/components/ui/back-button';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { path } from '@/constants/path';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { useCashbackAsset, useChooseCashbackAsset } from '@/hooks/useCashbackAsset';
import { useDimension } from '@/hooks/useDimension';
import { track } from '@/lib/analytics';
import {
  cashbackAssetButton,
  cashbackAssetCardText,
  type CashbackAssetPickerVariant,
  fillCashbackAssetCopy,
  fusePayoutToken,
  initialCashbackAssetIndex,
  onboardingNeedsSave,
  readCashbackAssetError,
  withAlpha,
} from '@/lib/cashbackAsset';
import { LOCAL_CASHBACK_PICKER } from '@/lib/localRewardsPreview';
import { cn } from '@/lib/utils';

import CashbackAssetCard, { cashbackAssetCardHeight, UNAVAILABLE_TINT } from './CashbackAssetCard';
import CashbackAssetExplainer from './CashbackAssetExplainer';
import CashbackAssetPagination from './CashbackAssetPagination';
import CashbackAssetWebCarousel from './CashbackAssetWebCarousel';

import type { AvailableCashbackAssetState, CashbackAssetOption } from '@/lib/types/cashback-asset';

const PICKER_WIDTH = 419;
const CARD_WIDTH = 262;
const NEIGHBOUR_SCALE = 222 / CARD_WIDTH;
const NEIGHBOUR_OFFSET = 256 / CARD_WIDTH;
const DESKTOP_CARD_MAX_WIDTH = 300;
const LEGACY_PICKER_FOOTNOTE = 'Applies to future rewards only.';
const LEGACY_ONBOARDING_FOOTNOTE = 'You can change this in Settings.';
const PICKER_FOOTNOTE = 'Applies to future cashback only.';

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
  localPreview?: boolean;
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
  localPreview = false,
}: CashbackAssetScreenProps) {
  const { isDesktop } = useDimension();
  const {
    state: accountState,
    data,
    isLoading,
    isError,
    refetch,
  } = useCashbackAsset({
    enabled: !localPreview,
  });
  const state = localPreview ? LOCAL_CASHBACK_PICKER : accountState;
  const viewed = useRef(false);
  const leave = useCallback(() => {
    if (onDone) onDone();
    else if (router.canGoBack()) router.back();
    else router.replace(exitHref ?? path.CASHBACK_REWARDS);
  }, [onDone, exitHref]);

  // Once per visit, when the picker first loads.
  useEffect(() => {
    if (localPreview || !state || viewed.current) return;
    viewed.current = true;
    track(TRACKING_EVENTS.CASHBACK_ASSET_SCREEN_VIEWED, {
      current: state.current.asset,
      is_default: state.current.isDefault,
      can_change: state.change.allowed,
      source: variant,
    });
  }, [localPreview, state, variant]);

  if (!localPreview && isLoading) {
    return (
      <PageLayout desktopOnly isLoading className="!bg-[#111111]">
        {null}
      </PageLayout>
    );
  }
  if (!localPreview && isError && !data) {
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
    <PageLayout
      desktopOnly
      scrollable={false}
      className="!bg-[#111111]"
      sidebarWidthClassName={isDesktop ? 'mx-auto w-full max-w-[60rem]' : undefined}
    >
      <View
        className="mx-auto w-full flex-1"
        style={isDesktop ? styles.desktopScreen : styles.screen}
      >
        <Header
          title={variant === 'onboarding' ? state.copy.onboardingTitle : state.copy.pickerTitle}
          backHref={exitHref}
          onBack={variant === 'onboarding' ? leave : undefined}
          isDesktop={isDesktop}
        />
        {localPreview && <Text className="text-center text-sm text-white/60">Preview data</Text>}
        <ScrollView
          className="flex-1"
          contentContainerStyle={isDesktop ? styles.desktopScrollContent : styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <CashbackAssetPicker
            state={state}
            variant={variant}
            onDone={leave}
            isDesktop={isDesktop}
          />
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
  isDesktop = false,
}: {
  title: string;
  backHref?: Href;
  onBack?: () => void;
  isDesktop?: boolean;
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
        className={cn(
          'flex-1 text-center text-white',
          isDesktop ? 'text-[26px] leading-[34px]' : 'text-[17px] leading-6',
        )}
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
  isDesktop,
}: {
  state: AvailableCashbackAssetState;
  variant: CashbackAssetPickerVariant;
  onDone: () => void;
  isDesktop: boolean;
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
  const isWeb = Platform.OS === 'web';
  const listKey = state.assets.map(entry => entry.key).join(',');
  const progress = useSharedValue(startIndex);
  const targetIndex = useRef(startIndex);
  const previousListKey = useRef(listKey);
  const carouselOpacity = useSharedValue(0);
  const hasRevealedCarousel = useRef(false);
  const lastSettled = useRef(inViewKey);
  const carousel = useRef<ICarouselInstance>(null);

  useEffect(() => {
    if (!isWeb || previousListKey.current === listKey) return;
    previousListKey.current = listKey;
    targetIndex.current = index;
    progress.value = index;
  }, [index, isWeb, listKey, progress]);

  const compactCardWidth = Math.round((Math.min(width, PICKER_WIDTH) * CARD_WIDTH) / PICKER_WIDTH);
  const cardWidth = isDesktop
    ? Math.min(DESKTOP_CARD_MAX_WIDTH, Math.max(compactCardWidth, Math.round(width / 3)))
    : compactCardWidth;
  const cardHeight = cashbackAssetCardHeight(cardWidth);
  const carouselHeight = cardHeight + 30;
  const step = cardWidth * NEIGHBOUR_OFFSET;
  const inView = state.assets[index];
  const text = inView ? cashbackAssetCardText(state, inView) : null;
  const button = cashbackAssetButton(state, inView, variant);
  const replacementToken = state.current.unavailablePick
    ? state.assets.find(entry => entry.key === state.current.asset)?.payoutToken
    : undefined;
  // The server reports a first pick as unlimited even when future changes have a cap.
  const hasChangeLimit =
    state.change.limit > 0 && (state.change.remaining !== null || state.current.chosenAt === null);
  const footnote = pickerFootnote(state, variant, hasChangeLimit);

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
          { translateX: value * step },
          { scale: interpolate(distance, [0, 1], [1, NEIGHBOUR_SCALE], Extrapolation.CLAMP) },
        ],
        opacity: interpolate(distance, [0, 1, 2], [1, 0.7, 0], Extrapolation.CLAMP),
        zIndex: Math.round(100 - distance * 10),
      };
    },
    [step],
  );

  const onSettle = (next: number) => {
    const key = state.assets[next]?.key;
    if (!key) return;
    setInViewKey(key);
    if (key === lastSettled.current) return;
    lastSettled.current = key;
    haptic('select');
  };

  const showAsset = (next: number) => {
    if (next < 0 || next >= state.assets.length) return;
    if (isWeb) {
      targetIndex.current = next;
      progress.value = withTiming(next, {
        duration: 180,
        easing: Easing.out(Easing.cubic),
        reduceMotion: ReduceMotion.System,
      });
    } else {
      carousel.current?.scrollTo({ index: next, animated: true });
    }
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
            const savedToken = next.available
              ? next.assets.find(entry => entry.key === next.current.asset)?.payoutToken
              : undefined;
            Toast.show({
              type: 'success',
              text1: fillCashbackAssetCopy(state.copy.changedToast, {
                asset: savedToken ?? inView.payoutToken,
              }),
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

  const pagination = (
    <CashbackAssetPagination
      labels={state.assets.map(entry => entry.label)}
      activeIndex={index}
      progress={progress}
      onSelect={showAsset}
    />
  );

  return (
    <View className={isDesktop ? undefined : 'grow'} onLayout={onLayout}>
      <Animated.View className="shrink-0 pb-4" style={isWeb ? undefined : carouselRevealStyle}>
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
        {isWeb ? (
          <CashbackAssetWebCarousel
            state={state}
            width={width}
            height={carouselHeight}
            cardWidth={cardWidth}
            step={step}
            index={index}
            targetIndex={targetIndex}
            progress={progress}
            animation={animation}
            onSelect={showAsset}
          />
        ) : (
          <Carousel
            key={`cashback-asset-${width}-${listKey}`}
            ref={carousel}
            width={width}
            height={carouselHeight}
            data={state.assets}
            // Remounts on a width or list change, centered on the selected card.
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
                  accessibilityLabel={`${item.label}. ${itemText.cardLine}. ${itemText.badge}`}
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
        )}
        {isDesktop && state.assets.length > 1 ? (
          <View className="flex-row items-center justify-center gap-5">
            <Button
              variant="secondary"
              size="icon"
              className="rounded-full border-0 bg-white/10 web:focus-visible:ring-2 web:focus-visible:ring-white"
              accessibilityLabel="Previous asset"
              disabled={index === 0}
              onPress={() => showAsset(targetIndex.current - 1)}
            >
              <ChevronLeft size={20} color="#FFFFFF" />
            </Button>
            {pagination}
            <Button
              variant="secondary"
              size="icon"
              className="rounded-full border-0 bg-white/10 web:focus-visible:ring-2 web:focus-visible:ring-white"
              accessibilityLabel="Next asset"
              disabled={index === state.assets.length - 1}
              onPress={() => showAsset(targetIndex.current + 1)}
            >
              <ChevronRight size={20} color="#FFFFFF" />
            </Button>
          </View>
        ) : (
          pagination
        )}
      </Animated.View>

      <View
        className={cn(
          'gap-6 px-4 pb-[30px] pt-5',
          isDesktop ? 'mx-auto w-full max-w-[30rem]' : 'grow justify-between',
        )}
      >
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
              {inView?.available ? (
                <CashbackAssetExplainer
                  rules={state.rules}
                  fuseToken={fusePayoutToken(state.assets)}
                  hasChangeLimit={hasChangeLimit}
                  doneLabel={state.copy.gotItLabel}
                />
              ) : (
                <Text
                  className="text-center text-[15px] leading-[21px] text-white/60"
                  style={styles.regular}
                >
                  {text.note}
                </Text>
              )}
            </>
          ) : null}
          {state.current.unavailablePick && variant === 'settings' ? (
            <Text
              className="text-center text-[12px] leading-[17px] text-white/[0.45]"
              style={styles.regular}
            >
              {replacementToken
                ? `Your earlier pick is no longer offered here, so you get ${replacementToken}.`
                : 'Your earlier pick is no longer offered here.'}
            </Text>
          ) : null}
        </View>

        <View className="gap-[14px]">
          {/* Keyed by state: on web a changed class can keep the old one beside it. */}
          <Button
            key={button.disabled ? 'button-off' : 'button-on'}
            className={cn(
              button.disabled ? 'rounded-full bg-white/10' : 'rounded-full bg-white',
              isDesktop && button.disabled && 'bg-white/[0.07] !opacity-100',
            )}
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
            {footnote}
          </Text>
        </View>
      </View>
    </View>
  );
}

function pickerFootnote(
  state: AvailableCashbackAssetState,
  variant: CashbackAssetPickerVariant,
  hasChangeLimit: boolean,
) {
  if (variant === 'onboarding') {
    const { onboardingFootnote } = state.copy;
    if (onboardingFootnote && onboardingFootnote !== LEGACY_ONBOARDING_FOOTNOTE) {
      return onboardingFootnote;
    }
    const anytime = hasChangeLimit ? '' : ' anytime';
    return `You can change this${anytime} in Rewards.${fuseOnlyLine(state)}`;
  }
  const { pickerFootnote } = state.copy;
  return pickerFootnote && pickerFootnote !== LEGACY_PICKER_FOOTNOTE
    ? pickerFootnote
    : `${PICKER_FOOTNOTE}${fuseOnlyLine(state)}`;
}

/**
 * The default footnotes' line on rewards always paid in FUSE, as the server
 * lists them (`rules.fuseOnlySources`), named as they arrive (soFUSE once FUSE
 * pays its yield version); none when it lists none.
 */
function fuseOnlyLine(state: AvailableCashbackAssetState): string {
  const sources = state.rules.fuseOnlySources ?? [];
  const referral = sources.includes('referral');
  const aiApi = sources.includes('ai_api_cashback');
  const token = fusePayoutToken(state.assets);
  if (referral && aiApi)
    return ` Referral rewards and AI API cashback are always paid in ${token}.`;
  if (referral) return ` Referral rewards are always paid in ${token}.`;
  if (aiApi) return ` AI API cashback is always paid in ${token}.`;
  return '';
}

/** Where card onboarding goes after the picker: the issuance screen or the card. */
export const onboardingNext = (next: string | undefined): Href =>
  next === 'activate' ? path.CARD_ACTIVATE : path.CARD_INFO;

const styles = StyleSheet.create({
  screen: { maxWidth: PICKER_WIDTH },
  desktopScreen: { maxWidth: 960, paddingHorizontal: 24 },
  scrollContent: { flexGrow: 1 },
  desktopScrollContent: { paddingTop: 12 },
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
