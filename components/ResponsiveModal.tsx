import React, { ReactNode, useCallback } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  Easing,
  FadeInLeft,
  FadeInRight,
  FadeOutLeft,
  FadeOutRight,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowLeft } from 'lucide-react-native';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogCloseButton,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { useDimension } from '@/hooks/useDimension';
import { cn } from '@/lib/utils';

import type { ScrollViewProps } from 'react-native';

const ANIMATION_DURATION = 350;
/** The 50px mobile title row plus its former 32px gap above the scroll content. */
export const MOBILE_GRADIENT_HEADER_INSET = 82;

export interface ModalState {
  name: string;
  number: number;
}

export interface ResponsiveModalProps {
  // Modal state management
  currentModal: ModalState;
  previousModal: ModalState;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;

  // Content
  trigger: ReactNode;
  title?: string;
  /** Rendered inline, left of the title (e.g. the token being deposited). */
  titleIcon?: ReactNode;
  children: ReactNode;

  // Styling
  contentClassName?: string;
  containerClassName?: string;
  overlayClassName?: string;
  titleClassName?: string;
  titleTextClassName?: string;
  /** Overlay the mobile header on its scrolling content with a fading scrim. */
  gradientHeader?: boolean;
  showBackButton?: boolean;
  showCloseButton?: boolean;
  /** Use the 40px controls and 20px title from compact mobile design headers. */
  compactHeader?: boolean;
  /** Use 40px header controls for screens designed with the smaller controls. */
  compactControls?: boolean;
  onBackPress?: () => void;
  actionButton?: ReactNode;

  // Animation
  shouldAnimate?: boolean;
  isForward?: boolean;
  contentKey: string;

  // Layout
  /** Disable ScrollView wrapper when children manage their own scrolling (e.g. FlatList, camera views) */
  disableScroll?: boolean;
  scrollViewRef?: React.Ref<ScrollView>;
  scrollViewProps?: Pick<
    ScrollViewProps,
    'onLayout' | 'onContentSizeChange' | 'onScroll' | 'onScrollBeginDrag'
  >;
  hideHeader?: boolean;
  /**
   * Web only: cap the modal to the viewport height and flex the body, so the
   * header stays fixed and only the content scrolls (instead of the whole card
   * overflowing and the overlay scrolling the header away).
   */
  fillViewportHeight?: boolean;
  /** Height of the card on wide screens, capped to fit the viewport. */
  wideScreenHeight?: number;
  /**
   * How the modal presents itself below the medium breakpoint.
   *
   * `sheet` (the default) is the near-full-screen card the multi-step deposit and
   * send flows use: top-aligned under a 5vh gap and stretched to the bottom edge.
   * `drawer` anchors a content-sized card to the bottom of the screen instead —
   * for short, self-contained choices. Desktop is unaffected: both present as the
   * usual centred modal.
   */
  mobilePresentation?: 'sheet' | 'drawer';
  /** Present the dialog edge-to-edge on iOS and Android. */
  nativeFullScreen?: boolean;
  /** Distance from the top of the viewport to a mobile sheet's upper edge. */
  mobileTopOffset?: number;
}

const ResponsiveModal = ({
  currentModal,
  previousModal,
  isOpen,
  onOpenChange,
  trigger,
  title,
  titleIcon,
  children,
  contentClassName,
  containerClassName,
  overlayClassName,
  titleClassName,
  titleTextClassName,
  gradientHeader = false,
  showBackButton = false,
  showCloseButton = true,
  compactHeader = false,
  compactControls = false,
  onBackPress,
  actionButton,
  shouldAnimate = previousModal.name !== 'close',
  isForward = currentModal.number > previousModal.number,
  contentKey,
  disableScroll = false,
  scrollViewRef,
  scrollViewProps,
  hideHeader = false,
  fillViewportHeight = false,
  wideScreenHeight,
  mobilePresentation = 'sheet',
  nativeFullScreen = false,
  mobileTopOffset,
}: ResponsiveModalProps) => {
  const { isScreenMedium } = useDimension();
  const { height: windowHeight, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isNativeSmall = Platform.OS !== 'web' && !isScreenMedium;
  const showGradientHeader = gradientHeader && !isScreenMedium;
  const isDrawer = mobilePresentation === 'drawer' && !isScreenMedium;
  // A drawer is sized by its content, so it opts out of the stretched-to-the-
  // bottom layout the full-height mobile sheet uses.
  const isNativeSmallScreen = isNativeSmall && !isDrawer;
  // On web, opt into the flex layout (header fixed, body scrolls) that native
  // small screens already use, capping the card to the viewport (see below).
  const webFill = fillViewportHeight && Platform.OS === 'web';
  const useNativeFullScreen = nativeFullScreen && Platform.OS !== 'web';
  const fixedCardHeight =
    isScreenMedium && wideScreenHeight !== undefined
      ? Math.min(wideScreenHeight, windowHeight * 0.9)
      : undefined;
  const useFlexLayout = isNativeSmallScreen || webFill || fixedCardHeight !== undefined;
  const useFixedHeightLayout = useFlexLayout && !disableScroll;
  const dialogHeight = useSharedValue(0);
  const [showBottomFade, setShowBottomFade] = React.useState(false);
  const containerHeightRef = React.useRef(0);
  const contentHeightRef = React.useRef(0);

  React.useEffect(() => {
    if (useFixedHeightLayout) {
      dialogHeight.value = 0;
    }
  }, [dialogHeight, useFixedHeightLayout]);

  const slideIn = isForward ? FadeInRight : FadeInLeft;
  const slideOut = isForward ? FadeOutLeft : FadeOutRight;
  const contentEntering = shouldAnimate ? slideIn.duration(250) : undefined;
  const contentExiting = shouldAnimate ? slideOut.duration(250) : undefined;
  const titleEntering = shouldAnimate ? slideIn.duration(10).springify() : undefined;
  const titleExiting = shouldAnimate ? slideOut.duration(10) : undefined;

  const dialogAnimatedStyle = useAnimatedStyle(() => {
    if (useFlexLayout) {
      return {};
    }

    // on native, let the content determine its own height initially
    if (dialogHeight.value === 0) {
      return {};
    }
    if (!shouldAnimate) {
      return {
        height: dialogHeight.value,
      };
    }
    return {
      height: withTiming(dialogHeight.value, {
        duration: ANIMATION_DURATION,
        easing: Easing.bezier(0.25, 0.1, 0.25, 1),
      }),
    };
  }, [shouldAnimate, useFlexLayout]);

  // Prevent page scroll when modal closes by stopping focus restoration to trigger
  const handleCloseAutoFocus = useCallback((event: Event) => {
    event.preventDefault();
  }, []);

  const hasBackButton = showBackButton && !!onBackPress;
  const hasHeader = !hideHeader && (!!title || hasBackButton);
  const hasActionButton = hasBackButton && !!actionButton;

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      {trigger !== null && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent
        style={
          useNativeFullScreen
            ? { height: '100%', maxHeight: '100%' }
            : fixedCardHeight !== undefined
              ? { height: fixedCardHeight }
              : undefined
        }
        overlayClassName={overlayClassName}
        webPresentation={isDrawer ? 'bottom-sheet' : 'modal'}
        nativePresentation={isDrawer ? 'bottom-sheet' : 'modal'}
        mobileTopOffset={!isDrawer && !useNativeFullScreen ? mobileTopOffset : undefined}
        className={cn(
          // Desktop popups get a uniform 40px inset. Three of the four sides live
          // here; the bottom stays 0 so the scroll viewport (and its bottom fade)
          // reaches the card edge, and the matching 40px goes on the scroll
          // content container below.
          'px-4 pb-0 pt-4 md:max-w-lg md:px-10 md:pb-0 md:pt-10',
          // `justify-start` is what DialogContent reads to top-align the sheet, so
          // it is deliberately absent from the drawer, which anchors to the bottom,
          // and from the full-screen presentation, which owns the whole viewport.
          !isScreenMedium && !isDrawer && !useNativeFullScreen
            ? 'mt-[5vh] w-screen max-w-full justify-start'
            : '',
          isDrawer ? 'w-screen max-w-full rounded-b-none rounded-t-[30px] pt-3' : '',
          useNativeFullScreen && 'h-full max-h-full w-full max-w-none rounded-none p-0',
          webFill && 'max-h-[90vh]',
          contentClassName, // Put last so overrides take effect
        )}
        onCloseAutoFocus={handleCloseAutoFocus}
        showCloseButton={false}
      >
        <Animated.View
          style={[useFlexLayout ? { flex: 1, minHeight: 0 } : undefined, dialogAnimatedStyle]}
          className={cn('overflow-hidden')}
        >
          <View
            className={cn(showGradientHeader ? 'gap-0' : 'gap-8', containerClassName)}
            style={useFlexLayout ? { flex: 1, minHeight: 0 } : undefined}
            onLayout={event => {
              if (!useFlexLayout) {
                dialogHeight.value = event.nativeEvent.layout.height;
              }
            }}
          >
            {hideHeader ? null : hasHeader ? (
              <DialogHeader
                className={cn('flex-row items-center justify-between gap-2', titleClassName)}
                style={
                  showGradientHeader
                    ? { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 2 }
                    : undefined
                }
              >
                {hasBackButton ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-[50px] w-[50px] shrink-0 rounded-full bg-popover p-0 web:transition-colors web:hover:bg-muted"
                    style={compactControls ? { width: 40, height: 40 } : undefined}
                    accessibilityLabel="Back"
                    onPress={onBackPress}
                  >
                    <ArrowLeft color="white" size={20} />
                  </Button>
                ) : (
                  <View className={cn('w-[50px] shrink-0', compactControls && 'w-10')} />
                )}
                {title ? (
                  // `flex-1` so the title takes the space between the two 50px
                  // controls rather than its natural width. Without it a long
                  // title pushed the back and close buttons off the header
                  // entirely — they were still mounted, just off-screen, which
                  // left the step with no visible way back.
                  <Animated.View
                    key={contentKey}
                    entering={titleEntering}
                    exiting={titleExiting}
                    className="min-w-0 flex-1 items-center justify-center"
                    style={
                      titleIcon
                        ? {
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 8,
                          }
                        : undefined
                    }
                  >
                    {titleIcon}
                    <DialogTitle
                      key={Platform.OS === 'ios' ? fontScale : undefined}
                      numberOfLines={1}
                      adjustsFontSizeToFit={fontScale > 1}
                      className={cn(
                        'native:text-2xl shrink text-center text-xl font-semibold',
                        compactHeader && 'native:text-xl',
                        titleTextClassName,
                      )}
                    >
                      {title}
                    </DialogTitle>
                  </Animated.View>
                ) : (
                  <View className="flex-1" />
                )}
                <View className="flex-row items-center gap-2">
                  {hasActionButton && actionButton}
                  {showCloseButton ? (
                    <DialogCloseButton
                      accessibilityLabel="Close"
                      style={compactControls ? { width: 40, height: 40 } : undefined}
                    />
                  ) : !hasActionButton ? (
                    <View className={cn('w-[50px] shrink-0', compactControls && 'w-10')} />
                  ) : null}
                </View>
              </DialogHeader>
            ) : showCloseButton ? (
              <View className="flex-row justify-end">
                <DialogCloseButton />
              </View>
            ) : null}
            {disableScroll ? (
              <Animated.View
                entering={contentEntering}
                exiting={contentExiting}
                key={contentKey}
                style={hideHeader || useFlexLayout ? { flex: 1, minHeight: 0 } : undefined}
              >
                {children}
              </Animated.View>
            ) : (
              <View
                className="relative"
                style={useFlexLayout ? { flex: 1, minHeight: 0 } : undefined}
              >
                <KeyboardAvoidingView
                  behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                  enabled={Platform.OS !== 'web'}
                  style={useFlexLayout ? { flex: 1, minHeight: 0 } : undefined}
                >
                  <ScrollView
                    ref={scrollViewRef}
                    {...scrollViewProps}
                    className={wideScreenHeight === undefined ? 'web:max-h-[80vh]' : undefined}
                    contentContainerClassName="pb-4 md:pb-10"
                    // The sheet runs to the bottom edge of the screen, so the last
                    // element (usually the primary button) needs to clear the home
                    // indicator / gesture bar on top of the base pb-4.
                    contentContainerStyle={{
                      ...(useFixedHeightLayout ? { flexGrow: 1 } : null),
                      ...(isNativeSmall ? { paddingBottom: 16 + insets.bottom } : null),
                      ...(showGradientHeader ? { paddingTop: MOBILE_GRADIENT_HEADER_INSET } : null),
                    }}
                    style={useFixedHeightLayout ? { flex: 1 } : undefined}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                    nestedScrollEnabled
                    onLayout={e => {
                      containerHeightRef.current = e.nativeEvent.layout.height;
                      setShowBottomFade(contentHeightRef.current > containerHeightRef.current + 4);
                      scrollViewProps?.onLayout?.(e);
                    }}
                    onContentSizeChange={(w, h) => {
                      contentHeightRef.current = h;
                      if (containerHeightRef.current > 0) {
                        setShowBottomFade(h > containerHeightRef.current + 4);
                      }
                      scrollViewProps?.onContentSizeChange?.(w, h);
                    }}
                    onScroll={e => {
                      const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
                      const atBottom =
                        contentOffset.y + layoutMeasurement.height >= contentSize.height - 8;
                      setShowBottomFade(!atBottom);
                      scrollViewProps?.onScroll?.(e);
                    }}
                    scrollEventThrottle={16}
                  >
                    <Animated.View
                      entering={contentEntering}
                      exiting={contentExiting}
                      key={contentKey}
                      style={wideScreenHeight !== undefined ? { flexGrow: 1 } : undefined}
                    >
                      {children}
                    </Animated.View>
                  </ScrollView>
                </KeyboardAvoidingView>
                {showBottomFade && (
                  <View
                    pointerEvents="none"
                    style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 48 }}
                  >
                    <LinearGradient
                      colors={[
                        'rgba(16, 16, 16, 0)',
                        'rgba(16, 16, 16, 0.5)',
                        'rgba(16, 16, 16, 1)',
                      ]}
                      locations={[0, 0.6, 1]}
                      style={{ flex: 1 }}
                    />
                  </View>
                )}
              </View>
            )}
            {showGradientHeader && (
              <LinearGradient
                colors={['#101010', '#101010', 'rgba(16, 16, 16, 0)']}
                locations={[0, 0.6, 1]}
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  height: MOBILE_GRADIENT_HEADER_INSET,
                  zIndex: 1,
                }}
              />
            )}
          </View>
        </Animated.View>
      </DialogContent>
    </Dialog>
  );
};

export default ResponsiveModal;
