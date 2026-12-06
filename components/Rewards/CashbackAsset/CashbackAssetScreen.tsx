import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  type LayoutChangeEvent,
  Platform,
  StyleSheet,
  View,
} from 'react-native';
import Animated, {
  Extrapolation,
  FadeIn,
  FadeInDown,
  interpolate,
  useReducedMotion,
  useSharedValue,
} from 'react-native-reanimated';
import Carousel from 'react-native-reanimated-carousel';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import Toast from 'react-native-toast-message';
import * as Haptics from 'expo-haptics';
import { Redirect, router } from 'expo-router';

import PageLayout from '@/components/PageLayout';
import ConfettiOverlay from '@/components/SpinAndWin/ConfettiOverlay';
import { BackButton } from '@/components/ui/back-button';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { path } from '@/constants/path';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { useCashbackAsset, useChooseCashbackAsset } from '@/hooks/useCashbackAsset';
import { track } from '@/lib/analytics';
import {
  CASHBACK_ASSET_FALLBACK_COLOR,
  cashbackAssetButton,
  fillCashbackAssetCopy,
  initialCashbackAssetIndex,
  readCashbackAssetError,
} from '@/lib/cashbackAsset';
import { cn } from '@/lib/utils';

import CashbackAssetEnvelope, { envelopeHeight } from './CashbackAssetEnvelope';
import CashbackAssetPagination from './CashbackAssetPagination';

import type { AvailableCashbackAssetState, CashbackAssetOption } from '@/lib/types/cashback-asset';

/** The card in view's width, as a share of the screen, and its cap on wide screens. */
const CARD_SHARE = 0.5;
const CARD_MAX = 230;
/** How far a neighbour sits from the centre, in card widths: it peeks in at the edge. */
const NEIGHBOUR_OFFSET = 1.08;
/** The curved panel's rise above its straight top. */
const PANEL_CURVE = 36;
const PANEL_COLOR = '#1C1C1C';
const BRAND = '#94F27F';

const haptic = (kind: 'select' | 'success') => {
  if (Platform.OS === 'web') return;
  if (kind === 'select') void Haptics.selectionAsync();
  else void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
};

/**
 * Rewards → Cashback asset (T-505): the user picks the asset their cashback
 * and referral rewards are paid in, from a carousel of envelopes. The card in
 * view's coin rises and confetti bursts as it settles; the panel below names
 * the current asset, the monthly rule and a button that confirms the card in
 * view — dimmed on the current asset, or once the month's change is used.
 *
 * Every asset, colour and line of text is served by the backend and set by
 * admins; a user without the picker is sent back to the Rewards tab.
 */
export default function CashbackAssetScreen() {
  const { state, data, isLoading, isError, refetch } = useCashbackAsset();
  const [done, setDone] = useState<CashbackAssetOption | null>(null);
  const viewed = useRef(false);

  // Once per visit, when the picker first loads.
  useEffect(() => {
    if (!state || viewed.current) return;
    viewed.current = true;
    track(TRACKING_EVENTS.CASHBACK_ASSET_SCREEN_VIEWED, {
      current: state.current.asset,
      is_default: state.current.isDefault,
      can_change: state.change.allowed,
    });
  }, [state]);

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
        <Header />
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
  if (!state && !done) return <Redirect href={path.REWARDS} />;

  return (
    <PageLayout desktopOnly scrollable={false}>
      <View className="mx-auto w-full max-w-lg flex-1">
        <Header />
        {done && state ? (
          <CashbackAssetDone option={done} state={state} />
        ) : state ? (
          <CashbackAssetPicker state={state} onChosen={setDone} />
        ) : null}
      </View>
    </PageLayout>
  );
}

const Header = () => (
  <View className="min-h-[50px] flex-row items-center px-4">
    <BackButton variant="header" fallbackHref={path.REWARDS as string} />
  </View>
);

function CashbackAssetPicker({
  state,
  onChosen,
}: {
  state: AvailableCashbackAssetState;
  onChosen: (option: CashbackAssetOption) => void;
}) {
  const reduceMotion = useReducedMotion();
  const choose = useChooseCashbackAsset();
  const [width, setWidth] = useState(0);
  const [panelHeight, setPanelHeight] = useState(0);
  // Where the stage's area starts and how tall it is: the confetti leaves
  // from the coin of the card in view, wherever the layout puts it.
  const [stageArea, setStageArea] = useState({ y: 0, height: 0 });
  const startIndex = useMemo(() => initialCashbackAssetIndex(state), [state]);
  const [index, setIndex] = useState(startIndex);
  // Bumped on every settle: a new key replays the confetti burst.
  const [burst, setBurst] = useState(0);
  const progress = useSharedValue(startIndex);
  const lastSettled = useRef(startIndex);

  const cardWidth = Math.min(Math.round(width * CARD_SHARE), CARD_MAX);
  const cardHeight = envelopeHeight(cardWidth);
  const stageHeight = cardHeight + 48;
  const inView = state.assets[index];
  const button = cashbackAssetButton(state, inView?.key);

  const animation = useCallback(
    (value: number) => {
      'worklet';
      const spacing = cardWidth * NEIGHBOUR_OFFSET;
      const distance = Math.abs(value);
      return {
        transform: [
          { perspective: 900 },
          { translateX: value * spacing },
          { rotateY: `${interpolate(value, [-1, 0, 1], [38, 0, -38], Extrapolation.CLAMP)}deg` },
          { rotateZ: `${interpolate(value, [-1, 0, 1], [-6, 0, 6], Extrapolation.CLAMP)}deg` },
          { scale: interpolate(distance, [0, 1], [1, 0.82], Extrapolation.CLAMP) },
        ],
        opacity: interpolate(distance, [0, 1, 2], [1, 0.55, 0], Extrapolation.CLAMP),
        zIndex: Math.round(100 - distance * 10),
      };
    },
    [cardWidth],
  );

  const onSettle = (next: number) => {
    setIndex(next);
    if (next === lastSettled.current) return;
    lastSettled.current = next;
    setBurst(value => value + 1);
    haptic('select');
  };

  const confirm = () => {
    if (!inView || button.disabled || choose.isPending) return;
    choose.mutate(
      { asset: inView.key, from: state.current.asset },
      {
        onSuccess: () => {
          haptic('success');
          onChosen(inView);
        },
        onError: async error => {
          const reason = await readCashbackAssetError(error);
          Toast.show({ type: 'error', text1: reason.message });
        },
      },
    );
  };

  const onLayout = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);
  const panelPath = `M0 ${PANEL_CURVE} Q50 ${-PANEL_CURVE * 0.9} 100 ${PANEL_CURVE} L100 ${panelHeight} L0 ${panelHeight} Z`;
  const tint = inView?.color ?? CASHBACK_ASSET_FALLBACK_COLOR;

  return (
    <View className="flex-1" onLayout={onLayout}>
      <View
        className="flex-1 justify-center"
        onLayout={event =>
          setStageArea({
            y: event.nativeEvent.layout.y,
            height: event.nativeEvent.layout.height,
          })
        }
      >
        {width > 0 ? (
          <Carousel
            key={`cashback-asset-${width}`}
            width={width}
            height={stageHeight}
            data={state.assets}
            defaultIndex={startIndex}
            loop={false}
            pagingEnabled
            windowSize={5}
            customAnimation={animation}
            scrollAnimationDuration={320}
            onProgressChange={(_, absolute) => {
              progress.value = absolute;
            }}
            onSnapToItem={onSettle}
            renderItem={({ item, index: itemIndex }) => (
              <View
                style={{ width, height: stageHeight }}
                className="items-center justify-center"
                accessible
                accessibilityLabel={`${item.label}. ${item.description}`}
              >
                <CashbackAssetEnvelope
                  option={item}
                  width={cardWidth}
                  active={itemIndex === index}
                />
              </View>
            )}
          />
        ) : null}
      </View>

      <View onLayout={event => setPanelHeight(event.nativeEvent.layout.height)}>
        {/* The panel bows up toward the cards, washed with the brand green at
            its crest and fading into the card colour. */}
        {panelHeight > 0 ? (
          <Svg
            width="100%"
            height={panelHeight}
            style={StyleSheet.absoluteFill}
            preserveAspectRatio="none"
            viewBox={`0 0 100 ${panelHeight}`}
          >
            <Defs>
              <LinearGradient id="cashback-asset-panel" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={BRAND} stopOpacity={0.16} />
                <Stop offset={String(Math.min(0.6, 140 / panelHeight))} stopColor={PANEL_COLOR} />
                <Stop offset="1" stopColor={PANEL_COLOR} />
              </LinearGradient>
            </Defs>
            <Path d={panelPath} fill={PANEL_COLOR} />
            <Path d={panelPath} fill="url(#cashback-asset-panel)" />
          </Svg>
        ) : null}
        <View style={{ paddingTop: PANEL_CURVE }} className="gap-4 px-5 pb-6">
          <CashbackAssetPagination count={state.assets.length} progress={progress} />
          <Text
            className="mt-2 text-center text-[26px] leading-8 text-white"
            style={styles.semibold}
            numberOfLines={2}
          >
            {fillCashbackAssetCopy(state.copy.pickerTitle, { asset: state.current.label })}
          </Text>
          <Text
            className="text-center text-[13px] leading-[18px] text-white/50"
            style={styles.regular}
          >
            {state.copy.pickerSubtitle}
          </Text>
          {state.current.unavailablePick ? (
            <Text
              className="text-center text-[12px] leading-4 text-white/40"
              style={styles.regular}
            >
              Your earlier pick is no longer offered here, so you get {state.current.label}.
            </Text>
          ) : null}
          <Button
            variant="brand"
            className={cn('mt-2 rounded-[30px]', button.disabled && 'opacity-40')}
            disabled={button.disabled || choose.isPending}
            onPress={confirm}
            accessibilityLabel={
              button.kind === 'confirm' && inView
                ? `${button.label}: ${inView.label}`
                : button.label
            }
          >
            {choose.isPending ? (
              <ActivityIndicator color="#000000" />
            ) : (
              <Text className="text-base font-semibold text-black">{button.label}</Text>
            )}
          </Button>
        </View>
      </View>

      {!reduceMotion && burst > 0 && width > 0 ? (
        <ConfettiOverlay
          key={burst}
          visible
          count={34}
          colors={[tint, '#FFFFFF', BRAND, tint, '#FFD151']}
          burstFrom={{
            x: width / 2,
            y: stageArea.y + (stageArea.height - stageHeight) / 2 + 24 + cardWidth * 0.3,
          }}
          delay={140}
        />
      ) : null}
    </View>
  );
}

function CashbackAssetDone({
  option,
  state,
}: {
  option: CashbackAssetOption;
  state: AvailableCashbackAssetState;
}) {
  const reduceMotion = useReducedMotion();
  const [width, setWidth] = useState(0);
  const cardWidth = Math.min(Math.round(width * CARD_SHARE), CARD_MAX);

  return (
    <View className="flex-1" onLayout={event => setWidth(event.nativeEvent.layout.width)}>
      <View className="flex-1 items-center justify-center">
        {width > 0 ? (
          <Animated.View entering={reduceMotion ? undefined : FadeIn.duration(300)}>
            <CashbackAssetEnvelope option={option} width={cardWidth} active />
          </Animated.View>
        ) : null}
      </View>
      <Animated.View
        entering={reduceMotion ? undefined : FadeInDown.delay(200).duration(360)}
        className="gap-3 px-5 pb-6"
      >
        <Text className="text-center text-[26px] leading-8 text-white" style={styles.semibold}>
          {fillCashbackAssetCopy(state.copy.successTitle, { asset: option.label })}
        </Text>
        <Text className="text-center text-[14px] leading-5 text-white/60" style={styles.regular}>
          {fillCashbackAssetCopy(state.copy.successSubtitle, { asset: option.label })}
        </Text>
        <Button
          variant="brand"
          className="mt-4 rounded-[30px]"
          onPress={() => (router.canGoBack() ? router.back() : router.replace(path.REWARDS))}
        >
          <Text className="text-base font-semibold text-black">{state.copy.successButton}</Text>
        </Button>
      </Animated.View>
      {!reduceMotion && width > 0 ? (
        <ConfettiOverlay
          visible
          count={44}
          colors={[option.color, '#FFFFFF', BRAND, option.color, '#FFD151']}
          burstFrom={{ x: width / 2, y: 180 }}
          delay={200}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  regular: { fontFamily: 'MonaSans_400Regular' },
  semibold: { fontFamily: 'MonaSans_600SemiBold', fontWeight: 'normal' },
});
