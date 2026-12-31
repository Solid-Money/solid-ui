import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutChangeEvent,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { PlatformPressable } from '@react-navigation/elements';
import {
  CommonActions,
  getFocusedRouteNameFromRoute,
  useLinkBuilder,
} from '@react-navigation/native';

import { Text } from '@/components/ui/text';
import {
  ACCOUNT_TAB_LABELS,
  ACCOUNT_TAB_NAMES,
  REFRESHED_ACCOUNT_TAB_NAMES,
} from '@/constants/tabs';
import { useUiRefresh } from '@/hooks/useFeatureAccess';
import { closeCardPaneForNavigation } from '@/store/useCardPaneStore';

import { useTabBarBlurTarget } from './TabBarBlurContext';

// Taller than CustomTabBar so the bigger figma oval (≈122×67, radius 46) fits.
const TAB_BAR_CONTENT_HEIGHT = 60;
const TAB_BAR_MIN_BOTTOM_INSET = 35;
const TAB_BAR_ANDROID_EXTRA_INSET = 16;
const TAB_BAR_PADDING_TOP = 10;
const TAB_BAR_GRADIENT_EXTENSION = 30;
const TAB_BAR_GRADIENT_OFFSET = 35;

const ACTIVE_TAB_COLOR = 'white';
const INACTIVE_TAB_COLOR = 'rgba(255, 255, 255, 0.5)';

const WEB_ACTIVE_PILL =
  Platform.OS === 'web'
    ? {
        backgroundColor: 'rgba(28, 28, 28, 0.8)',
        backdropFilter: 'saturate(180%) blur(16px)',
        WebkitBackdropFilter: 'saturate(180%) blur(16px)',
      }
    : undefined;

// The sliding "oval glass" background sits behind the active tab, inset from the
// measured tab slot so it reads as a pill rather than a full-width block.
const PILL_INSET_X = 4;
const PILL_INSET_Y = 2;
// The icon and label read slightly lower than their geometric center because of
// the label's font metrics, so match the pill to their visual center.
const PILL_CENTER_OFFSET_Y = 4;
// Extra vertical height (centered) so the icon + label sit inside the oval with
// the figma padding rather than overflowing above/below it.
const PILL_EXTRA_HEIGHT = 16;

// Matches NavbarMobile's GLASS_TRANSITION so the app's glass motion feels of a piece.
const SLIDE_TIMING = { duration: 320, easing: Easing.out(Easing.cubic) };

/**
 * Tab routes that render without the bottom bar.
 *
 * - `settings`: its own full-screen list.
 * - `sumsub-kyc`: the embedded Sumsub widget owns the whole viewport, and the
 *   bar sits on top of its "Agree and continue" button.
 */
const HIDDEN_TAB_ROUTES = new Set(['settings', 'sumsub-kyc']);

/**
 * Nested routes that render without the bottom bar, keyed by the deepest focused
 * route name inside the active tab.
 *
 * - `benefits`: the rewards benefits screen has its own bottom fade + CTA.
 * - `ready`: the card consent screen is a tall single-purpose form, and the bar
 *   covers its last checkbox on short screens.
 * - `main-currency`: the card's main currency picker; the bar covers its Switch button.
 * - `spend-order`, `collateral-order`: the card's order editors; the bar covers their Save
 *   button and the bottom band a lifted row auto-scrolls the page in.
 * - `credit`: the card's Credit page; the bar covers its loan actions and the end of the page.
 * - `assets`: Card assets uses its own header and a full-height scrolling list.
 * - `closing-withdraw`: the closing card's withdraw screen; the bar covers its Withdraw
 *   button, so the balance cannot be moved off the card.
 * - `new-card`: the move to the new card; the bar covers "Not now" and the lower edge of the
 *   button above it. Same pinned footer as `closing-withdraw`.
 * - `questionnaire`: Wirex's KYC questionnaire; the bar covers its Send answers button.
 * - `ai-api`, `ai-api-key`, `ai-api-setup`: the AI API screens end in their own
 *   full-width buttons, which the bar would sit on.
 * - `refer/*`: the referral v4 screens pin their share bar to the bottom edge.
 * - `cashback-asset`, `cashback-rewards`, `cashback-rewards-history`: the cashback asset
 *   picker (from Rewards and in card onboarding) ends in its own button, and Your rewards
 *   and its history in their own buttons and long lists.
 */
const HIDDEN_NESTED_ROUTES = new Set([
  'benefits',
  'ready',
  'main-currency',
  'spend-order',
  'collateral-order',
  'credit',
  'assets',
  'closing-withdraw',
  'new-card',
  'questionnaire',
  'ai-api',
  'ai-api-key',
  'ai-api-setup',
  'refer/index',
  'refer/invites',
  'refer/[friendId]',
  'cashback-asset',
  'cashback-rewards',
  'cashback-rewards-history',
]);

type TabLayout = { x: number; y: number; width: number; height: number };

type TabButtonProps = {
  label: string;
  icon: React.ReactNode;
  isFocused: boolean;
  uiRefresh: boolean;
  href?: string;
  onPress: () => void;
  onLongPress: () => void;
  onLayout: (event: LayoutChangeEvent) => void;
};

function TabButton({
  label,
  icon,
  isFocused,
  uiRefresh,
  href,
  onPress,
  onLongPress,
  onLayout,
}: TabButtonProps) {
  const [pressed, setPressed] = useState(false);
  const webLink = uiRefresh && Platform.OS === 'web';
  const Control = webLink ? PlatformPressable : Pressable;
  const labelColor = isFocused ? ACTIVE_TAB_COLOR : INACTIVE_TAB_COLOR;

  const handlePressIn = () => {
    setPressed(true);
    if (Platform.OS === 'ios') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  };
  const handlePressOut = () => setPressed(false);

  const pressStyle =
    Platform.OS === 'web'
      ? ({
          transition: 'transform 120ms cubic-bezier(0.4, 0, 0.2, 1), opacity 120ms ease-in-out',
          transform: pressed ? 'scale(0.92)' : 'scale(1)',
          opacity: pressed ? 0.85 : 1,
        } as ViewStyle)
      : ({ opacity: pressed ? 0.6 : 1, transform: [{ scale: pressed ? 0.92 : 1 }] } as ViewStyle);

  return (
    <Control
      {...(webLink
        ? { href, pressOpacity: 1, 'aria-current': isFocused ? ('page' as const) : undefined }
        : {})}
      accessibilityLabel={uiRefresh ? label : undefined}
      accessibilityRole={webLink ? 'link' : uiRefresh ? 'tab' : undefined}
      accessibilityState={uiRefresh && !webLink ? { selected: isFocused } : undefined}
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onLayout={onLayout}
      style={styles.tabButton}
    >
      <View style={[styles.tabContent, pressStyle]}>
        <View style={styles.iconWrapper}>{icon}</View>
        <Text style={[styles.tabLabel, !uiRefresh && styles.legacyTabLabel, { color: labelColor }]}>
          {label}
        </Text>
      </View>
    </Control>
  );
}

/**
 * Redesigned "glass" bottom tab bar. Identical navigation semantics to
 * CustomTabBar (route filtering, originalIndex/isFocused mapping, tabPress →
 * CommonActions.navigate) plus a sliding oval glass indicator that animates
 * from the previously active tab to the tapped one.
 */
export function NewCustomTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const uiRefresh = useUiRefresh();
  const { buildHref } = useLinkBuilder();
  const insets = useSafeAreaInsets();
  const blurTarget = useTabBarBlurTarget();
  const activeRoute = state.routes[state.index];
  const currentRouteName = activeRoute?.name;
  // Deepest focused route inside the active tab's nested navigator — a few
  // screens hide this bar entirely (see HIDDEN_NESTED_ROUTES).
  const focusedNestedRoute = activeRoute ? getFocusedRouteNameFromRoute(activeRoute) : undefined;

  const bottomInset = Math.max(
    insets.bottom + (Platform.OS === 'android' ? TAB_BAR_ANDROID_EXTRA_INSET : 0),
    TAB_BAR_MIN_BOTTOM_INSET,
  );
  const tabBarHeight = TAB_BAR_CONTENT_HEIGHT + bottomInset;
  const gradientHeight = tabBarHeight + TAB_BAR_GRADIENT_EXTENSION;
  const gradientFadeEnd = (gradientHeight * 0.6) / (gradientHeight + TAB_BAR_GRADIENT_OFFSET);

  const visibleRoutes = useMemo(() => {
    const accountTabs: readonly string[] = ACCOUNT_TAB_NAMES;
    return uiRefresh
      ? REFRESHED_ACCOUNT_TAB_NAMES.flatMap(name =>
          state.routes.filter(route => route.name === name),
        )
      : state.routes.filter(route => accountTabs.includes(route.name));
  }, [state.routes, uiRefresh]);

  // Index within visibleRoutes of the currently focused tab.
  const activeVisibleIndex = visibleRoutes.findIndex(
    route =>
      state.routes.findIndex(r => r.key === route.key) === state.index ||
      (currentRouteName === 'savings' && route.name === 'earn'),
  );

  const [layouts, setLayouts] = useState<Record<number, TabLayout>>({});
  const layoutsRef = useRef<Record<number, TabLayout>>({});

  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const pillWidth = useSharedValue(0);
  const pillHeight = useSharedValue(0);
  const pillOpacity = useSharedValue(0);
  const hasPositionedRef = useRef(false);

  // Re-jump (no animation) after an account switch collapses the layout cache.
  useEffect(() => {
    if (Object.keys(layouts).length === 0) {
      hasPositionedRef.current = false;
    }
  }, [layouts]);

  const setLayoutFor = useCallback((visibleIndex: number, layout: TabLayout) => {
    setLayouts(prev => {
      const existing = prev[visibleIndex];
      if (
        existing &&
        existing.x === layout.x &&
        existing.y === layout.y &&
        existing.width === layout.width &&
        existing.height === layout.height
      ) {
        return prev;
      }
      const next = { ...prev, [visibleIndex]: layout };
      layoutsRef.current = next;
      return next;
    });
  }, []);

  // Position / animate the oval when the active tab changes or its layout arrives.
  useEffect(() => {
    if (activeVisibleIndex < 0) return;
    const layout = layouts[activeVisibleIndex];
    if (!layout) return;

    const targetX = layout.x + PILL_INSET_X;
    const targetY = layout.y + PILL_INSET_Y - PILL_EXTRA_HEIGHT / 2 + PILL_CENTER_OFFSET_Y;
    const targetWidth = Math.max(layout.width - PILL_INSET_X * 2, 0);
    const targetHeight = Math.max(layout.height - PILL_INSET_Y * 2 + PILL_EXTRA_HEIGHT, 0);

    // Vertical size/position is constant across tabs — set without animation.
    translateY.value = targetY;
    pillHeight.value = targetHeight;

    if (!hasPositionedRef.current) {
      // First paint: jump into place, then fade in, so the pill never slides
      // in from x=0 on mount.
      translateX.value = targetX;
      pillWidth.value = targetWidth;
      pillOpacity.value = withTiming(1, { duration: 160 });
      hasPositionedRef.current = true;
    } else {
      translateX.value = withTiming(targetX, SLIDE_TIMING);
      pillWidth.value = withTiming(targetWidth, SLIDE_TIMING);
    }
  }, [activeVisibleIndex, layouts, translateX, translateY, pillWidth, pillHeight, pillOpacity]);

  const pillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }, { translateY: translateY.value }],
    width: pillWidth.value,
    height: pillHeight.value,
    opacity: pillOpacity.value,
  }));

  if (
    (currentRouteName && HIDDEN_TAB_ROUTES.has(currentRouteName)) ||
    (focusedNestedRoute && HIDDEN_NESTED_ROUTES.has(focusedNestedRoute))
  ) {
    return null;
  }

  const blurViewProps =
    Platform.OS === 'android' && blurTarget
      ? {
          blurMethod: 'dimezisBlurView' as const,
          blurReductionFactor: 3.2,
          blurTarget,
        }
      : {};

  return (
    <View style={[styles.tabBar, { height: tabBarHeight, paddingBottom: bottomInset }]}>
      {/* Shift the fade upward without stretching its transition. The opaque
          tail still covers the bottom safe area. */}
      <LinearGradient
        colors={['rgba(17, 17, 17, 0)', '#111111', '#111111']}
        locations={[0, gradientFadeEnd, 1]}
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { top: -(TAB_BAR_GRADIENT_EXTENSION + TAB_BAR_GRADIENT_OFFSET) },
        ]}
      />
      <View style={[styles.row, uiRefresh && styles.refreshedRow]}>
        <Animated.View pointerEvents="none" style={[styles.pill, WEB_ACTIVE_PILL, pillStyle]}>
          {Platform.OS !== 'web' && (
            <>
              {/* Figma oval: #1B1B1BCC + backdrop blur(19). */}
              <BlurView
                {...blurViewProps}
                intensity={80}
                tint="dark"
                style={StyleSheet.absoluteFill}
              />
              <View pointerEvents="none" style={styles.pillTint} />
            </>
          )}
        </Animated.View>
        {visibleRoutes.map((route, visibleIndex) => {
          const { options } = descriptors[route.key];
          const originalIndex = state.routes.findIndex(r => r.key === route.key);
          const isCardTab = uiRefresh && route.name === 'card';
          let params = route.params;
          if (isCardTab && params && 'legacyEntry' in params) {
            const cardParams: Record<string, unknown> = { ...params };
            delete cardParams.legacyEntry;
            params = cardParams;
          }

          const label =
            (uiRefresh ? undefined : ACCOUNT_TAB_LABELS[route.name]) ?? options.title ?? route.name;
          const isFocused =
            state.index === originalIndex ||
            (currentRouteName === 'savings' && route.name === 'earn');

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });

            if ((route.name === 'index' || isCardTab) && !event.defaultPrevented) {
              closeCardPaneForNavigation({ clearSpendMode: isCardTab });
            }

            if (state.index !== originalIndex && !event.defaultPrevented) {
              navigation.dispatch({
                ...CommonActions.navigate({ ...route, params }),
                target: state.key,
              });
            }
          };

          const onLongPress = () => {
            navigation.emit({ type: 'tabLongPress', target: route.key });
          };

          const icon = options.tabBarIcon?.({
            focused: isFocused,
            color: ACTIVE_TAB_COLOR,
            size: Platform.OS === 'web' ? 30 : 34,
          });

          return (
            <TabButton
              key={route.key}
              label={label}
              icon={icon}
              isFocused={isFocused}
              uiRefresh={uiRefresh}
              href={uiRefresh && Platform.OS === 'web' ? buildHref(route.name, params) : undefined}
              onPress={onPress}
              onLongPress={onLongPress}
              onLayout={e => {
                const { x, y, width, height } = e.nativeEvent.layout;
                setLayoutFor(visibleIndex, { x, y, width, height });
              }}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    paddingTop: TAB_BAR_PADDING_TOP,
    backgroundColor: 'transparent',
    borderTopWidth: 0,
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
  },
  row: {
    flex: 1,
    flexDirection: 'row',
  },
  refreshedRow: { marginHorizontal: 12 },
  pill: {
    position: 'absolute',
    left: 0,
    top: 0,
    borderRadius: 46,
    overflow: 'hidden',
  },
  pillTint: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(17, 17, 17, 0.18)',
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabContent: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLabel: { fontSize: 12 },
  legacyTabLabel: { marginTop: -2 },
});
