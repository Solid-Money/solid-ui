import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import CardAssetsSummary from '@/components/Card/CardAssets/CardAssetsSummary';
import { EASE_OUT_QUINT } from '@/components/Card/NewCardDetails/heroMotion';
import {
  type CardSheetPresentation,
  sheetBodyInset,
} from '@/components/Card/NewCardDetails/SpendMode/CardBottomSheet.types';
import HelpBadge from '@/components/Card/NewCardDetails/SpendMode/HelpBadge';
import SheetIconButton, {
  MODAL_CONTROL_SIZE,
} from '@/components/Card/NewCardDetails/SpendMode/SheetIconButton';
import {
  SpendModeBalancePanel,
  SpendModeBorrowedPanel,
  SpendModeCreditPanel,
  SpendModeNotice,
} from '@/components/Card/NewCardDetails/SpendMode/SpendModePanels';
import {
  offeredSpendModes,
  SPEND_MODE_COPY,
  type SpendMode,
} from '@/components/Card/NewCardDetails/SpendMode/spendModes';
import SpendModeSegmentedControl from '@/components/Card/NewCardDetails/SpendMode/SpendModeSegmentedControl';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

import type { CardAssetList, CardAssetsMode } from '@/components/Card/CardAssets/cardAssetLists';
import type { CreditModeFigures } from '@/components/Card/NewCardDetails/SpendMode/useCreditModeFigures';
import type { SpendableAssetRow } from '@/components/Card/NewCardDetails/SpendMode/useSpendableAssetRows';
import type { SpendModeFigures } from '@/components/Card/NewCardDetails/SpendMode/useSpendModeFigures';

/**
 * Vertical rhythm, measured off the Figma sheets (419pt artboard; the Credit frame,
 * 26974:12806, is 644pt tall). Everything below is the gap from the element above it, so
 * a taller stack pushes the button down without the rest drifting.
 *
 *   heading top        50      subtitle           95
 *   control           143     caption           235
 *   notice            272     first panel       377   (a mode with a notice)
 *   action button     537
 *
 * A mode with no notice starts its first card closer: the balance panel
 * {@link CAPTION_TO_BALANCE_PANEL} below the caption (Figma 29120:9364), and Credit's
 * panel {@link CAPTION_TO_CREDIT_PANEL} below (Figma 29123:9389).
 *
 * The heading is given a 36pt line box rather than Figma's 24, which would clip
 * a 30pt face on Android; starting it at 50 puts that taller box back on the
 * centre line Figma's 56–80 box sits on.
 */
const HEADING_TO_SUBTITLE = 9;
const SUBTITLE_TO_CONTROL = 30;
const CONTROL_TO_CAPTION = 19;
/** Figma 29120:9364: the caption ends at 245, the balance panel starts at 277. */
const CAPTION_TO_BALANCE_PANEL = 32;
/** The Credit panel starts at 276, 30 below its caption. */
const CAPTION_TO_CREDIT_PANEL = 30;
const CAPTION_TO_NOTICE = 17;
const NOTICE_TO_PANEL = 42;
const PANEL_GAP = 12;
const PANEL_TO_ACTION = 34;
/** Where the heading starts, measured from the sheet's top edge. */
export const SPEND_MODE_SHEET_TOP = 50;
/** The sheet keeps this much below the button, before any safe-area inset. */
export const SPEND_MODE_SHEET_BOTTOM = 57;

const SWAP_DURATION = 240;
const ACTION_FADE_DURATION = 260;
/** How far the action button fades back while the switch is in flight. */
const BUSY_DIM = 0.45;

interface SpendModeSheetContentProps {
  /**
   * The mode in force. It decides which segment goes solid white and turns the
   * button into a plain dismissal rather than a "Change to …".
   */
  activeMode: SpendMode;
  /**
   * The mode Base holds, or null where Base is not part of this card. When it differs from
   * {@link activeMode} the switch reached Fuse alone, so the active mode's button finishes it
   * instead of dismissing.
   */
  baseMode?: SpendMode | null;
  /** Base's mode has not answered yet, so whether the active mode is fully in force is unknown. */
  isBaseChecking?: boolean;
  /** Base's mode could not be read, so whether the active mode is fully in force is unknown. */
  isBaseUnreadable?: boolean;
  /** Asks Base again after {@link isBaseUnreadable}. */
  onRetryBase?: () => void;
  initialMode?: SpendMode;
  /** Every figure the panels and the control show. */
  figures: SpendModeFigures;
  /**
   * The Credit panel's figures, across Fuse and Base. Also what the Credit segment shows, so
   * the segment and the panel under it quote the same line.
   */
  credit: CreditModeFigures;
  /**
   * The balance panel's figures: "Your balance" across every spendable asset and the rows it is
   * made of.
   */
  balance: { total: string; rows: readonly SpendableAssetRow[] };
  /**
   * Bumped every time the sheet opens, which resets the selection so a sheet
   * reopened after browsing Credit doesn't come back still showing it.
   */
  session: number;
  /** Commit the previewed mode. Resolves once the change is on-chain. */
  onConfirm: (mode: SpendMode) => Promise<void>;
  /** True while the switch is signing or confirming. */
  isSwitching: boolean;
  /** Why the last attempt failed, or null. */
  error?: string | null;
  onDismiss: () => void;
  /** The "?" beside the caption and beside "Spends in this order": the spend-mode intro. */
  onHelpPress: () => void;
  /** "View Credit details" at the foot of the Credit panel: the borrow position. */
  onViewCreditDetails: () => void;
  onAddFunds?: () => void;
  onViewCardAssets: (mode: CardAssetsMode) => void;
  assetLists: Record<CardAssetsMode, CardAssetList>;
  isAssetLoading: boolean;
  isCreditAssetLoading: boolean;
  cashAssetsUnread: boolean;
  creditAssetsUnread: boolean;
  /** Space above the heading; sheets and the desktop modal clear different chrome. */
  topPadding?: number;
  /** The desktop modal adds a close button to the heading row and drops the side inset. */
  presentation?: CardSheetPresentation;
}

/**
 * The body of the spend-mode sheet (Figma 25847:3581, 25961:3413, 25961:3538):
 * a heading, the three-way switch, a line explaining the highlighted mode, its
 * cards, and the button at the foot.
 *
 * Tapping a segment only *previews* that mode — the pill slides, the caption and
 * cards swap in from the side it came from — and nothing is committed until the
 * button at the foot is pressed. That separation is deliberate: the first switch
 * away from Cash also migrates the Safe between spend modules, which is a
 * signature, and browsing must never cost one.
 */
const SpendModeSheetContent = ({
  activeMode,
  baseMode = null,
  isBaseChecking = false,
  isBaseUnreadable = false,
  onRetryBase,
  initialMode = activeMode,
  figures,
  credit,
  balance,
  session,
  onConfirm,
  isSwitching,
  error,
  onDismiss,
  onHelpPress,
  onViewCreditDetails,
  onAddFunds,
  onViewCardAssets,
  assetLists,
  isAssetLoading,
  isCreditAssetLoading,
  cashAssetsUnread,
  creditAssetsUnread,
  topPadding = SPEND_MODE_SHEET_TOP,
  presentation = 'sheet',
}: SpendModeSheetContentProps) => {
  const { fontScale } = useWindowDimensions();
  const [selected, setSelected] = useState(initialMode);
  const modes = useMemo(() => offeredSpendModes(activeMode), [activeMode]);
  const selectedIndex = Math.max(0, modes.indexOf(selected));
  const position = useSharedValue(selectedIndex);

  useEffect(() => {
    position.value = withTiming(selectedIndex, { duration: SWAP_DURATION, easing: EASE_OUT_QUINT });
  }, [position, selectedIndex]);

  const modeTrackStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: `${-100 * position.value}%` }],
  }));

  // Cash keeps the figure the card screen and home tile show. It used to be the Fuse dollars
  // alone, on the rule that a euro balance only pays euro purchases; under Main currency a
  // dollar shop falls back to EURC, so the whole spendable balance is what Cash can draw on.
  const segmentValue = useMemo(
    () => ({ ...figures.segmentValue, credit: credit.availableToBorrow }),
    [figures.segmentValue, credit.availableToBorrow],
  );
  useEffect(() => {
    setSelected(initialMode);
  }, [initialMode, session]);

  // Base kept its old mode after a switch that reached Fuse alone: the active mode is not
  // fully in force, so choosing it again sends Base the switch (`modeSwitchTargets` skips
  // Fuse) rather than closing the sheet. Not while a Fuse switch is still armed.
  const isBaseBehind = !!baseMode && baseMode !== activeMode && !figures.pendingMode;
  const isOnActive = selected === activeMode;
  const isFinishing = isOnActive && isBaseBehind;
  // Until Base answers, the active mode may or may not be fully in force, so the button
  // neither closes as if it were nor offers a switch: it waits, or asks again after a failed
  // read. Closing the sheet is still there behind the handle and the backdrop.
  const isCheckingBase = isOnActive && !isBaseBehind && isBaseChecking;
  const isBaseFailed = isOnActive && !isBaseBehind && !isCheckingBase && isBaseUnreadable;
  // On the mode already in force there is nothing to change to, so the button is
  // the grey dismissal from the Cash frame instead of the green one.
  const isActiveSelected = isOnActive && !isBaseBehind && !isCheckingBase && !isBaseFailed;
  const isBusy = isSwitching || isCheckingBase;
  const actionLabel = isCheckingBase
    ? 'Checking…'
    : isBaseFailed
      ? 'Try again'
      : `${isFinishing ? 'Finish changing' : 'Change'} to ${SPEND_MODE_COPY[selected].label}`;
  const actionProgress = useSharedValue(isActiveSelected ? 0 : 1);

  useEffect(() => {
    actionProgress.value = withTiming(isActiveSelected ? 0 : 1, {
      duration: ACTION_FADE_DURATION,
      easing: EASE_OUT_QUINT,
    });
  }, [actionProgress, isActiveSelected]);

  // Dims the button while the switch is in flight. `disabled` below already blocks the
  // tap, but nothing said so: a fully lit button that ignores presses reads as broken
  // rather than busy, and this one can sit there for a while — the first switch away
  // from Cash is a migration, which is four contract calls behind one signature.
  const busyProgress = useSharedValue(isBusy ? 1 : 0);

  useEffect(() => {
    busyProgress.value = withTiming(isBusy ? 1 : 0, {
      duration: ACTION_FADE_DURATION,
      easing: EASE_OUT_QUINT,
    });
  }, [busyProgress, isBusy]);

  const actionStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(actionProgress.value, [0, 1], ['#404040', '#94F27F']),
    opacity: 1 - busyProgress.value * BUSY_DIM,
  }));

  // On the mode already in force the button dismisses; anywhere else it commits. Guarded
  // against a double press because the first one costs a signature and, on a migration,
  // four contract calls.
  const handleAction = useCallback(() => {
    if (isBusy) return;
    if (isBaseFailed) {
      onRetryBase?.();
      return;
    }
    if (isActiveSelected) {
      onDismiss();
      return;
    }
    void onConfirm(selected);
  }, [isActiveSelected, isBaseFailed, isBusy, onConfirm, onDismiss, onRetryBase, selected]);

  // A live Dynamic Type change needs fresh native text measurements across the sheet.
  return (
    <View
      key={fontScale}
      style={{ paddingHorizontal: sheetBodyInset(presentation), paddingTop: topPadding }}
    >
      <View style={styles.heading}>
        <Text
          className="text-center text-[30px] font-medium leading-[36px] text-white"
          style={presentation === 'modal' ? styles.modalHeadingText : undefined}
        >
          Spend mode
        </Text>
        {presentation === 'modal' ? (
          <SheetIconButton
            icon="close"
            accessibilityLabel="Close"
            onPress={onDismiss}
            style={styles.close}
          />
        ) : null}
      </View>
      <Text
        className="text-center text-[16px] font-normal leading-[18px] text-white/70"
        style={styles.subtitle}
      >
        Select your card spend mode
      </Text>

      <View style={styles.control}>
        <SpendModeSegmentedControl
          modes={modes}
          selected={selected}
          segmentValue={segmentValue}
          onSelect={setSelected}
          // Locked while committing, for the same reason the button is. `onConfirm`
          // captured the mode as it was at the press, so a segment tapped mid-switch
          // would leave the sheet describing one mode while another is being signed.
          disabled={isSwitching}
        />
      </View>

      <View style={styles.modeViewport}>
        <Animated.View style={[styles.modeTrack, modeTrackStyle]}>
          {modes.map(mode => {
            const { caption, notice, panels } = SPEND_MODE_COPY[mode];
            const isSelected = mode === selected;
            return (
              <View
                key={mode}
                style={[styles.modePage, !isSelected && styles.inactivePage]}
                aria-hidden={!isSelected}
                accessibilityElementsHidden={!isSelected}
                importantForAccessibility={isSelected ? 'auto' : 'no-hide-descendants'}
                pointerEvents={isSelected ? 'auto' : 'none'}
              >
                <View style={styles.caption}>
                  <Text className="shrink text-center text-[16px] font-normal leading-[18px] text-white/70">
                    {caption}
                  </Text>
                  <Pressable
                    accessibilityLabel="How spend mode works"
                    accessibilityRole="button"
                    className="active:opacity-80"
                    disabled={!isSelected}
                    hitSlop={12}
                    onPress={onHelpPress}
                  >
                    <HelpBadge />
                  </Pressable>
                </View>

                <View
                  style={{
                    paddingTop: notice
                      ? CAPTION_TO_NOTICE
                      : panels[0] === 'credit'
                        ? CAPTION_TO_CREDIT_PANEL
                        : CAPTION_TO_BALANCE_PANEL,
                  }}
                >
                  {notice ? (
                    <View style={styles.notice}>
                      <SpendModeNotice message={notice} />
                    </View>
                  ) : null}
                  {panels.map((panel, index) => (
                    <View key={panel} style={index > 0 ? styles.extraPanel : undefined}>
                      {panel === 'balance' ? (
                        <SpendModeBalancePanel
                          balance={balance.total}
                          disabled={!isSelected}
                          rows={mode === 'smart' ? balance.rows : []}
                          onAddFunds={onAddFunds}
                          onHelpPress={onHelpPress}
                        />
                      ) : panel === 'credit' ? (
                        <SpendModeCreditPanel
                          borrowed={credit.borrowed}
                          creditLimit={credit.creditLimit}
                          borrowApy={credit.borrowApy}
                          borrowedProgress={credit.borrowedProgress}
                          risk={credit.risk}
                          hasDebt={credit.hasDebt}
                          disabled={!isSelected}
                          onViewDetails={onViewCreditDetails}
                        />
                      ) : (
                        <SpendModeBorrowedPanel
                          borrowed={figures.borrowed}
                          creditLimit={figures.creditLimit}
                          borrowApy={figures.borrowApy}
                          borrowedProgress={figures.borrowedProgress}
                        />
                      )}
                    </View>
                  ))}
                  {mode !== 'smart' ? (
                    <View style={styles.extraPanel}>
                      <CardAssetsSummary
                        mode={mode}
                        list={assetLists[mode]}
                        status={
                          isAssetLoading || (mode === 'credit' && isCreditAssetLoading)
                            ? 'Loading assets…'
                            : (mode === 'cash' ? cashAssetsUnread : creditAssetsUnread)
                              ? 'View available information'
                              : undefined
                        }
                        disabled={!isSelected || isSwitching}
                        onPress={() => onViewCardAssets(mode)}
                      />
                    </View>
                  ) : null}
                </View>
              </View>
            );
          })}
        </Animated.View>
      </View>

      {error ? (
        <Text className="mt-4 text-center text-[14px] font-normal leading-[18px] text-[#D96167]">
          {error}
        </Text>
      ) : isFinishing && baseMode ? (
        <Text className="mt-4 text-center text-[14px] font-normal leading-[18px] text-white/70">
          {`Part of your balance is still on ${SPEND_MODE_COPY[baseMode].label}. Finish the change to use it with ${SPEND_MODE_COPY[selected].label} too.`}
        </Text>
      ) : isBaseFailed ? (
        <Text className="mt-4 text-center text-[14px] font-normal leading-[18px] text-white/70">
          {`We couldn't check whether all of your balance is on ${SPEND_MODE_COPY[selected].label}.`}
        </Text>
      ) : null}

      <Animated.View style={[styles.action, actionStyle]}>
        <Pressable
          accessibilityLabel={
            isSwitching ? 'Confirming spend mode change' : isActiveSelected ? 'Close' : actionLabel
          }
          accessibilityRole="button"
          // `busy` as well as `disabled`: to a screen reader those are different
          // facts, and "dimmed because something is happening" is the one here.
          accessibilityState={{ disabled: isBusy, busy: isBusy }}
          disabled={isBusy}
          onPress={handleAction}
          style={styles.actionPress}
        >
          {/* Keyed on what is shown, so the white "Cancel" cross-fades into the
              black "Change to …" rather than switching colour mid-tint — and so
              the spinner fades in with its label instead of appearing beside a
              caption that has already changed underneath it. */}
          <Animated.View
            key={isSwitching ? 'confirming' : isActiveSelected ? 'dismiss' : actionLabel}
            entering={FadeIn.duration(ACTION_FADE_DURATION)}
            exiting={FadeOut.duration(ACTION_FADE_DURATION / 2)}
            style={styles.actionContent}
          >
            {/* Beside the label rather than in place of it. "Confirming…" is worth
                keeping: this is a signature followed by on-chain confirmation, and a
                bare spinner on a sheet that has not moved invites a second tap. */}
            {isBusy ? (
              <ActivityIndicator size="small" color={isActiveSelected ? '#FFFFFF' : '#000000'} />
            ) : null}
            <Text
              className={cn(
                'shrink text-center text-[16px] font-semibold',
                isActiveSelected ? 'text-white' : 'text-black',
              )}
            >
              {isSwitching ? 'Confirming…' : isActiveSelected ? 'Cancel' : actionLabel}
            </Text>
          </Animated.View>
        </Pressable>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  // Hold enough room for the circular control so it stays inside the heading.
  heading: { minHeight: MODAL_CONTROL_SIZE, justifyContent: 'center' },
  modalHeadingText: { marginHorizontal: MODAL_CONTROL_SIZE + 8 },
  close: { position: 'absolute', right: 0, top: 0 },
  subtitle: { marginTop: HEADING_TO_SUBTITLE },
  control: { marginTop: SUBTITLE_TO_CONTROL },
  modeViewport: { marginTop: CONTROL_TO_CAPTION, overflow: 'hidden' },
  modeTrack: { flexDirection: 'row', width: '100%' },
  modePage: { flexShrink: 0, width: '100%' },
  inactivePage: { height: 0 },
  caption: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 7,
    justifyContent: 'center',
  },
  notice: { marginBottom: NOTICE_TO_PANEL },
  extraPanel: { marginTop: PANEL_GAP },
  action: { borderRadius: 100, marginTop: PANEL_TO_ACTION, overflow: 'hidden' },
  actionPress: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 50,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  actionContent: { alignItems: 'center', flexDirection: 'row', gap: 8, justifyContent: 'center' },
});

export default SpendModeSheetContent;
