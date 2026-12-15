import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { InteractionManager, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Toast from 'react-native-toast-message';
import * as Clipboard from 'expo-clipboard';
import { useFocusEffect } from '@react-navigation/native';

import CardDetailsPanel, {
  REVEAL_DURATION,
} from '@/components/Card/NewCardDetails/CardDetailsPanel';
import {
  CARD_BODY_BLEED_PERCENT,
  CARD_BOTTOM_SHADOW_RATIO,
  CARD_TOP_GAP,
  CARD_TOP_SHADOW_RATIO,
} from '@/components/Card/NewCardDetails/cardHeroLayout';
import CardHeroTarget from '@/components/Card/NewCardDetails/CardHeroTarget';
import CardRevealFace from '@/components/Card/NewCardDetails/CardRevealFace';
import {
  resolveCardRevealValues,
  resolveIssuingCountryName,
} from '@/components/Card/NewCardDetails/cardRevealValues';
import { EASE_OUT_EXPO, HERO_ENTER, HeroEnter } from '@/components/Card/NewCardDetails/heroMotion';
import NewCardArt from '@/components/Card/NewCardDetails/NewCardArt';
import { useCardDetailsReveal } from '@/hooks/useCardDetailsReveal';
import { useCardSpendRegistration } from '@/hooks/useCardSpendRegistration';
import { showErrorToast } from '@/lib/errors';
import { CardHolderName, CardProvider, type RewardsTier } from '@/lib/types';
import { canRevealCardDetails } from '@/lib/utils/cardHelpers';
import { useCardPaneStore } from '@/store/useCardPaneStore';

/** How long a copied card number is allowed to sit on the clipboard. */
const CLIPBOARD_CLEAR_MS = 30_000;

interface CardRevealSectionProps {
  /** In the Card tab, the art stays in place and flips directly on the page. */
  inline?: boolean;
  uiRefresh?: boolean;
  /** Last 4 digits shown on the card's glyph badge before the reveal. */
  last4?: string;
  tier: RewardsTier;
  cardholderName?: CardHolderName;
  provider?: CardProvider | null;
  /** ISO 3166-1 alpha-2 code of the card's issuing country, when known. */
  issuingCountryCode?: string;
  /**
   * Opens the card-spending sheet, which is where a "Show details" tap goes on a Wirex
   * card that cannot spend yet — see the gate in the body.
   */
  onRequireSpendSetup: () => void;
}

/**
 * The card plus the panel behind it. Tapping "Show details" fetches the card
 * details, then flips the card to its pill face while the panel slides down to
 * expose the name and issuing country — the two halves of the same gesture, so
 * they share one duration and easing.
 *
 * If the reveal request fails the card stays on its front face and the reason is
 * surfaced as a toast, so the toggle can be tried again. It must never flip onto
 * stand-in digits: that reads as a working card the user might try to spend.
 *
 * On a Wirex card the same rule extends to a card that cannot spend at all — see
 * `isRevealBlocked`.
 */
const CardRevealSection = ({
  inline = false,
  uiRefresh = inline,
  last4,
  tier,
  cardholderName,
  provider,
  issuingCountryCode,
  onRequireSpendSetup,
}: CardRevealSectionProps) => {
  const { cardDetails, isLoading, error, failure, revealDetails, clearCardDetails } =
    useCardDetailsReveal(provider, uiRefresh);
  const { isRegistered: canCardSpend, isLoading: isSpendStateLoading } = useCardSpendRegistration();
  // A card whose Safe cannot be debited declines every payment, so its numbers are not
  // worth revealing — the tap opens the sheet that fixes that instead. The rule itself,
  // and why it fails closed on a read that has not landed, is in `canRevealCardDetails`.
  const isRevealBlocked = !canRevealCardDetails({ provider, canCardSpend });
  const isPaneOpen = useCardPaneStore(state => state.isOpen);
  const [isRevealed, setIsRevealed] = useState(false);
  const [hasRequested, setHasRequested] = useState(false);
  const [isRevealFaceWarm, setIsRevealFaceWarm] = useState(false);
  const clipboardTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isActive = inline || isPaneOpen;

  const hideDetails = useCallback(() => {
    setIsRevealed(false);
    setHasRequested(false);
    clearCardDetails();
  }, [clearCardDetails]);

  useEffect(() => {
    if (!isActive) hideDetails();
  }, [isActive, hideDetails]);

  // The tab stays mounted when the user leaves it. Clear the reveal on blur,
  // including on native where React Navigation can freeze the screen's renders.
  useFocusEffect(useCallback(() => (inline ? hideDetails : undefined), [inline, hideDetails]));

  useEffect(
    () => () => {
      if (!uiRefresh && clipboardTimeout.current) clearTimeout(clipboardTimeout.current);
    },
    [uiRefresh],
  );

  // Flip only once real values arrived. Held back by a frame on purpose: the values
  // swap in on the render that the request triggers, and starting the flip and the
  // panel in that same frame is what made the first reveal stutter on Android. A
  // frame is enough for that render to commit first.
  useEffect(() => {
    if (!hasRequested || isLoading || !cardDetails) return;
    const frame = requestAnimationFrame(() => setIsRevealed(true));
    return () => cancelAnimationFrame(frame);
  }, [hasRequested, isLoading, cardDetails]);

  // A failed reveal used to flip the card onto Figma's placeholder digits, which
  // looked exactly like a working card. Report it and stay on the front face so the
  // toggle can be tried again.
  useEffect(() => {
    if (!hasRequested || isLoading || !error || cardDetails) return;
    setHasRequested(false);
    void showErrorToast(failure ?? error, { action: 'card_reveal' });
  }, [hasRequested, isLoading, error, failure, cardDetails]);

  // Build the revealed face while the pane sits idle, so the first tap doesn't pay
  // for three pieces of pill artwork decoding and the copy icons rasterising. Runs
  // after interactions so it never competes with the pane's own opening animation,
  // and is never unset — the cost is paid once per session.
  useEffect(() => {
    if (!isActive || isRevealFaceWarm) return;
    const task = InteractionManager.runAfterInteractions(() => setIsRevealFaceWarm(true));
    return () => task.cancel();
  }, [isActive, isRevealFaceWarm]);

  const issuingCountry = useMemo(
    () => resolveIssuingCountryName(issuingCountryCode),
    [issuingCountryCode],
  );

  const values = useMemo(
    () => resolveCardRevealValues({ revealed: cardDetails, cardholderName, issuingCountry }),
    [cardDetails, cardholderName, issuingCountry],
  );

  const handleToggle = useCallback(() => {
    if (isRevealed) {
      hideDetails();
      return;
    }
    // Never reached while the spend state is still loading — the toggle carries the
    // spinner and is disabled until it is known.
    if (isRevealBlocked) {
      onRequireSpendSetup();
      return;
    }
    setHasRequested(true);
    void revealDetails().catch(() => {
      // Swallowed: the hook surfaces the failure through `error`, which the effect
      // above turns into a toast.
    });
  }, [isRevealed, isRevealBlocked, onRequireSpendSetup, revealDetails, hideDetails]);

  const copy = useCallback((label: string, value: string, autoClear = false) => {
    void (async () => {
      await Clipboard.setStringAsync(value);
      Toast.show({
        type: 'success',
        text1: `${label} copied`,
        text2: autoClear ? 'Clipboard will clear in 30 seconds' : undefined,
        props: { badgeText: '' },
        visibilityTime: autoClear ? 4000 : 2000,
      });
      if (!autoClear) return;
      if (clipboardTimeout.current) clearTimeout(clipboardTimeout.current);
      clipboardTimeout.current = setTimeout(async () => {
        // Only wipe it if the card number is still what's on the clipboard.
        const current = await Clipboard.getStringAsync().catch(() => null);
        if (current === value) await Clipboard.setStringAsync('').catch(() => {});
      }, CLIPBOARD_CLEAR_MS);
    })();
  }, []);

  // 0 = front (glyph badge), 1 = flipped to the pill face.
  const flip = useSharedValue(0);

  useEffect(() => {
    flip.value = withTiming(isRevealed ? 1 : 0, {
      duration: REVEAL_DURATION,
      easing: EASE_OUT_EXPO,
    });
  }, [isRevealed, flip]);

  const frontStyle = useAnimatedStyle(() => ({
    opacity: flip.value < 0.5 ? 1 : 0,
    transform: [{ perspective: 1000 }, { rotateY: `${flip.value * 180}deg` }],
  }));

  const backStyle = useAnimatedStyle(() => ({
    opacity: flip.value < 0.5 ? 0 : 1,
    // Starts a half-turn behind the front so it lands face-on at the end.
    transform: [{ perspective: 1000 }, { rotateY: `${flip.value * 180 + 180}deg` }],
  }));

  const faces = (
    <View style={styles.cardStack}>
      <Animated.View style={frontStyle} pointerEvents="none">
        <NewCardArt last4={last4} tier={tier} />
      </Animated.View>
      {isRevealFaceWarm || hasRequested || isRevealed ? (
        <Animated.View
          accessibilityElementsHidden={uiRefresh ? !isRevealed : undefined}
          aria-hidden={uiRefresh ? !isRevealed : undefined}
          importantForAccessibility={uiRefresh && !isRevealed ? 'no-hide-descendants' : undefined}
          style={[styles.cardBack, backStyle]}
          pointerEvents={isRevealed ? 'box-none' : 'none'}
        >
          <NewCardArt
            tier={tier}
            overlay={
              <CardRevealFace
                values={values}
                onCopyNumber={() => copy('Card number', values.numberPlain, true)}
                onCopyExpiry={() => copy('Expiry date', values.expiry)}
                onCopyCvv={() => copy('Security code', values.cvv)}
              />
            }
          />
        </Animated.View>
      ) : null}
    </View>
  );

  const panel = (
    <CardDetailsPanel
      compact={inline}
      hideCollapsedContent={uiRefresh}
      isRevealed={isRevealed}
      isLoading={isLoading || isSpendStateLoading}
      onToggle={handleToggle}
      values={values}
      onCopyName={() => copy('Name on card', values.nameOnCard)}
      onCopyCountry={() => copy('Issuing country', values.issuingCountry)}
    />
  );

  return (
    <View style={[styles.slot, !inline && styles.paneSlot]}>
      {/* box-none while the pane is open: the artwork's transparent shadow overlaps the
          panel below, so the wrapper must never be a touch target itself — but the copy
          buttons on the revealed face still need to receive taps.

          It has to go back to 'none' when the pane closes. The pane stays mounted and
          laid out (transparent, pointerEvents="none") so it can open instantly, and on
          web `box-none` compiles to `pointer-events: none` on this view plus
          `> * { pointer-events: auto }` — which handed hit-testing back to the invisible
          card and left it swallowing taps aimed at the wallet's balance pill and action
          buttons underneath. */}
      <View className="z-10" style={styles.cardBody} pointerEvents={isActive ? 'box-none' : 'none'}>
        {inline ? faces : <CardHeroTarget>{faces}</CardHeroTarget>}
      </View>
      {inline ? panel : <HeroEnter spec={HERO_ENTER.showDetails}>{panel}</HeroEnter>}
    </View>
  );
};

const styles = StyleSheet.create({
  // Out past the screen's px-4 and far enough to cancel the shadow the artwork bakes
  // into each side, so the visible card spans the content column rather than sitting
  // inside it. Matches the home card exactly — that identical size is what makes the
  // hero transition read as one card.
  slot: {
    marginHorizontal: `${-CARD_BODY_BLEED_PERCENT}%`,
    position: 'relative',
  },
  paneSlot: { marginTop: CARD_TOP_GAP },
  // Cancelling the artwork's baked-in shadow makes this box exactly the card BODY, so
  // the gap above and the panel tucked in below are measured off the visible card.
  // RN resolves percentage margins against the parent's WIDTH, which is why these
  // are the shadow's share of the card's width rather than its height.
  cardBody: {
    marginBottom: `${-CARD_BOTTOM_SHADOW_RATIO * 100}%`,
    marginTop: `${-CARD_TOP_SHADOW_RATIO * 100}%`,
  },
  cardStack: { position: 'relative' },
  cardBack: { left: 0, position: 'absolute', right: 0, top: 0 },
});

export default CardRevealSection;
