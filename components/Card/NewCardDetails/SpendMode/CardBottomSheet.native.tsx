import { useCallback, useEffect, useRef, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetScrollView,
  BottomSheetView,
} from '@gorhom/bottom-sheet';

import {
  SHEET_HANDLE_HEIGHT,
  SHEET_HANDLE_PADDING,
  SHEET_HANDLE_SPACE,
} from '@/components/Card/NewCardDetails/SpendMode/CardBottomSheet.types';

import type { CardBottomSheetProps } from './CardBottomSheet.types';

/**
 * The presentation the card screen's spend surfaces share on native: a Gorhom
 * sheet rising from the bottom edge, 40pt top corners, the 73 × 5 handle.
 *
 * It sizes itself to its content rather than snapping to a height, because these
 * sheets change height as you move through them — Smart shows two cards where
 * Cash shows one. Gorhom animates that, so the sheet grows on the same curve the
 * content swaps on instead of leaving a gap under the shorter states.
 */
const CardBottomSheet = ({
  isOpen,
  isSuspended = false,
  onOpenChange,
  designTop,
  designBottom,
  scrollable = false,
  stackBehavior,
  fullBleed,
  children,
}: CardBottomSheetProps) => {
  const insets = useSafeAreaInsets();
  const sheetRef = useRef<BottomSheetModal>(null);
  // Reopening has to reset whatever the body was last showing. The body keys off
  // this rather than being remounted, so the sheet's own entry is untouched.
  const [session, setSession] = useState(0);

  useEffect(() => {
    if (isOpen) setSession(current => current + 1);
  }, [isOpen]);

  const shouldPresent = isOpen && !isSuspended;
  const wantsPresentation = useRef(false);
  const isOpenRef = useRef(false);
  const presentation = useRef<'idle' | 'presenting' | 'presented' | 'dismissing'>('idle');
  const present = useCallback(() => {
    if (presentation.current !== 'idle' || !sheetRef.current) return;
    presentation.current = 'presenting';
    sheetRef.current.present();
  }, []);

  const dismissIfHidden = useCallback(() => {
    if (wantsPresentation.current || presentation.current !== 'presented') return;
    presentation.current = 'dismissing';
    sheetRef.current?.dismiss(isOpenRef.current ? { duration: 0 } : undefined);
  }, []);

  useEffect(() => {
    wantsPresentation.current = shouldPresent;
    isOpenRef.current = isOpen;
    if (shouldPresent) present();
    else dismissIfHidden();
  }, [dismissIfHidden, isOpen, present, shouldPresent]);

  const onSheetIndex = useCallback(
    (index: number) => {
      // present() queues the mount. Gorhom can dismiss only once opening has started.
      if (index < 0 || presentation.current !== 'presenting') return;
      presentation.current = 'presented';
      dismissIfHidden();
    },
    [dismissIfHidden],
  );

  const dismiss = useCallback(() => {
    const wasProgrammatic = presentation.current === 'dismissing';
    presentation.current = 'idle';
    if (wasProgrammatic) {
      // Gorhom reports a programmatic dismissal asynchronously. If Back already
      // restored focus, wait for the old portal to be removed before presenting.
      if (wantsPresentation.current) present();
      return;
    }
    onOpenChange(false);
  }, [onOpenChange, present]);
  const topPadding = fullBleed ? designTop : Math.max(designTop - SHEET_HANDLE_SPACE, 0);

  const renderBackdrop = useCallback(
    (props: React.ComponentProps<typeof BottomSheetBackdrop>) => (
      <BottomSheetBackdrop
        {...props}
        opacity={0.8}
        appearsOnIndex={0}
        disappearsOnIndex={-1}
        pressBehavior="close"
      />
    ),
    [],
  );

  return (
    <BottomSheetModal
      ref={sheetRef}
      stackBehavior={stackBehavior}
      enableDynamicSizing
      enablePanDownToClose
      topInset={scrollable ? insets.top : undefined}
      // The repay step has a field. Without this the sheet stays lifted after the keyboard
      // is dismissed, floating over a gap where the keyboard used to be.
      keyboardBlurBehavior="restore"
      onAnimate={(_, toIndex) => onSheetIndex(toIndex)}
      onChange={onSheetIndex}
      onDismiss={dismiss}
      backdropComponent={renderBackdrop}
      backgroundStyle={{
        backgroundColor: fullBleed?.backgroundColor ?? '#1C1C1C',
        borderTopLeftRadius: fullBleed?.radius ?? 40,
        borderTopRightRadius: fullBleed?.radius ?? 40,
      }}
      handleComponent={fullBleed ? null : undefined}
      handleStyle={{ paddingBottom: 0, paddingTop: SHEET_HANDLE_PADDING }}
      handleIndicatorStyle={{
        backgroundColor: 'rgba(255,255,255,0.2)',
        width: 73,
        height: SHEET_HANDLE_HEIGHT,
      }}
    >
      {/* The handle is laid out above the body here, so it has already spent
          part of the distance Figma measures from the sheet's top edge. */}
      {scrollable ? (
        // Gorhom sizes to a scroll view's content too, capped at the screen, so the sheet
        // behaves exactly as below until the body outgrows it and then scrolls.
        <BottomSheetScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: designBottom + insets.bottom }}
        >
          {children({ session, topPadding })}
        </BottomSheetScrollView>
      ) : (
        <BottomSheetView style={{ paddingBottom: designBottom + insets.bottom }}>
          {children({ session, topPadding })}
        </BottomSheetView>
      )}
    </BottomSheetModal>
  );
};

export default CardBottomSheet;
