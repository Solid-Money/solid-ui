import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { createCardReveal } from '@wirexapp/card-reveal-web';

import { WirexRevealSdkError } from '@/lib/utils/wirexCardReveal';
import {
  CARD_REVEAL_SLOT_LABELS,
  type CardRevealSlot,
  type CardRevealSlotBox,
  type UseWirexSdkRevealOptions,
  type UseWirexSdkRevealReturn,
  WIREX_SDK_REVEAL_TIMEOUT_MS,
  type WirexSdkRevealGrant,
  type WirexSdkRevealStatus,
} from '@/lib/wirexRevealSdk.types';

import type {
  PciAppearance,
  PciFrameStrings,
  PciRevealElement,
  PciRevealField,
} from '@wirexapp/card-reveal-web';

const SLOTS: CardRevealSlot[] = ['number', 'expiry', 'cvv'];

const SLOT_FIELDS: Record<CardRevealSlot, PciRevealField> = {
  number: 'number',
  expiry: 'expiry',
  cvv: 'cvv',
};

/**
 * Labels are not drawn (`showLabels: false`); the frame makes them each value's
 * accessible name instead.
 */
const STRINGS: PciFrameStrings = {
  cardNumberLabel: CARD_REVEAL_SLOT_LABELS.number,
  expiryLabel: CARD_REVEAL_SLOT_LABELS.expiry,
  cvvLabel: CARD_REVEAL_SLOT_LABELS.cvv,
  copy: 'Copy',
  copied: 'Copied',
  loadError: 'Unavailable',
};

/**
 * The frames cannot load the app's Mona Sans without Wirex allowlisting our
 * font host for this client, so they draw in the platform's UI font.
 */
const FONT_STACK =
  '-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica Neue, sans-serif';

/** The frame's copy button floors its box at the glyph plus 6px each side. */
const COPY_GLYPH_MARGIN_PX = 6;

/** A length the frames accept: digits, at most 12 characters, never unitless. */
const px = (value: number) => `${Number(Math.max(0, value).toFixed(2))}px`;

/**
 * White text on the card's glass ovals, at the design's size for this card
 * width. Read once, when a frame mounts; a later resize scales the frame.
 */
const appearanceFor = (box: CardRevealSlotBox): PciAppearance => ({
  theme: 'dark',
  variables: {
    colorText: '#FFFFFF',
    colorLabel: '#FFFFFF',
    colorError: 'rgba(255, 255, 255, 0.6)',
    colorFocus: '#FFFFFF',
    colorCopyIcon: '#FFFFFF',
    colorCopyIconHover: 'rgba(255, 255, 255, 0.7)',
    colorCopyIconCopied: '#FFFFFF',
    colorBackground: 'transparent',
    surfaceColor: 'transparent',
    fontFamily: FONT_STACK,
    fontSizeBase: px(box.fontSize),
    lineHeightBase: px(box.lineHeight),
    fontWeightBase: '500',
    fontSmoothing: 'antialiased',
    spacingUnit: '0px',
    copyIconSize: px(box.iconSize),
    // The app groups the number with three spaces; the frame draws one plus this.
    wordSpacing: px(box.fontSize * 0.55),
  },
  // The revealed face carries no scheme mark.
  brandBadge: { show: false },
});

type SlotOutcome =
  | { status: 'loading' }
  | { status: 'ready' }
  | { status: 'error'; cause: unknown };

interface RevealFrameProps {
  grant: WirexSdkRevealGrant;
  slot: CardRevealSlot;
  box: CardRevealSlotBox;
  onOutcome: (slot: CardRevealSlot, outcome: SlotOutcome) => void;
  onCopied: (slot: CardRevealSlot) => void;
}

/**
 * One of Wirex's reveal frames, drawing one value. Mounted once per grant:
 * elements are single-use, and every option but masking is read at mount.
 */
const RevealFrame = ({ grant, slot, box, onOutcome, onCopied }: RevealFrameProps) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  // The frame's callbacks are bound once; they read the latest here.
  const latest = useRef({ onOutcome, onCopied });
  // The card's size when this grant's frame was drawn. Its appearance cannot
  // change after mount, and a new frame would fetch the values again, so a
  // resized card scales the frame it has.
  const [drawn, setDrawn] = useState({ grant, box });
  if (drawn.grant !== grant) setDrawn({ grant, box });
  const drawnBox = drawn.grant === grant ? drawn.box : box;
  const scale = drawnBox.fontSize > 0 ? box.fontSize / drawnBox.fontSize : 1;

  useEffect(() => {
    latest.current = { onOutcome, onCopied };
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    const report = (outcome: SlotOutcome) => {
      if (!disposed) latest.current.onOutcome(slot, outcome);
    };

    const { sdk, cardId, walletAddress, chainId } = grant.session;
    let element: PciRevealElement;
    try {
      element = createCardReveal(
        { environment: sdk.webEnvironment, clientId: sdk.clientId ?? undefined },
        {
          cardId,
          actionToken: grant.actionToken,
          // Number and expiry come from one endpoint, the CVV from another; the
          // same action token covers both, for every frame of this reveal.
          fetchDetails: slot !== 'cvv',
          fetchCvv: slot === 'cvv',
          fields: [SLOT_FIELDS[slot]],
          // The card's chain, as the direct read sends it in `X-Chain-Id`; the
          // frame throws on one that is not a positive whole number.
          auth: { getBearerToken: grant.getAccessToken, userWallet: walletAddress, chainId },
          appearance: appearanceFor(drawnBox),
          strings: STRINGS,
          copy: 'button',
          showLabels: false,
          onStateChange: state => {
            if (state.status === 'ready') report({ status: 'ready' });
            if (state.status === 'error') {
              report({
                status: 'error',
                cause: new WirexRevealSdkError(state.errorMessage ?? 'load_failed'),
              });
            }
          },
          onCopied: () => latest.current.onCopied(slot),
        },
      );
    } catch (cause) {
      report({ status: 'error', cause });
      return;
    }

    report({ status: 'loading' });
    // Rejects when the frame cannot load or refuses to start — an origin Wirex
    // has not registered for this client id, most often.
    element.mount(container).catch(() => {
      report({ status: 'error', cause: new WirexRevealSdkError('mount_failed') });
    });

    return () => {
      disposed = true;
      // Drops the frame and the value it holds.
      element.destroy();
    };
  }, [grant, slot, drawnBox]);

  const insetRight = Math.max(0, box.insetRight - COPY_GLYPH_MARGIN_PX * scale);
  return (
    <View
      pointerEvents="box-none"
      style={{
        height: box.height,
        justifyContent: 'center',
        paddingLeft: box.insetLeft,
        paddingRight: insetRight,
        width: box.width,
      }}
    >
      {/* The frame reports its own height; only the width is ours. */}
      <div
        ref={containerRef}
        style={
          scale === 1
            ? { width: '100%' }
            : {
                width: `${100 / scale}%`,
                transform: `scale(${scale})`,
                transformOrigin: 'left center',
              }
        }
      />
    </View>
  );
};

/**
 * Web: the revealed values as Wirex's PCI frames.
 *
 * One frame per oval of the card, each drawing one value. The frames are
 * served from Wirex's origin, fetch the values themselves and copy them from
 * inside — this page never sees the card number, only each frame's state.
 * All three share the action token minted when the user confirmed.
 *
 * Wirex serves the frames only to origins registered against the client id.
 * @see https://docs.wirexapp.com/docs/retail-pci-sdk-web-reveal
 */
export const useWirexSdkReveal = (
  grant: WirexSdkRevealGrant | null,
  options: UseWirexSdkRevealOptions = {},
): UseWirexSdkRevealReturn => {
  const [outcomes, setOutcomes] = useState<{
    grant: WirexSdkRevealGrant | null;
    slots: Partial<Record<CardRevealSlot, SlotOutcome>>;
    timedOut: boolean;
  }>({ grant: null, slots: {}, timedOut: false });
  const optionsRef = useRef(options);

  useEffect(() => {
    optionsRef.current = options;
  });

  const onOutcome = useCallback(
    (slot: CardRevealSlot, outcome: SlotOutcome) => {
      setOutcomes(previous => {
        // A frame of an earlier reveal reporting late.
        if (!grant) return previous;
        const base = previous.grant === grant ? previous : { grant, slots: {}, timedOut: false };
        return { ...base, slots: { ...base.slots, [slot]: outcome } };
      });
    },
    [grant],
  );

  const onCopied = useCallback((slot: CardRevealSlot) => optionsRef.current.onCopied?.(slot), []);

  const { status, error } = useMemo((): { status: WirexSdkRevealStatus; error: unknown } => {
    if (!grant) return { status: 'idle', error: null };
    const slots = outcomes.grant === grant ? outcomes.slots : {};
    const timedOut = outcomes.grant === grant && outcomes.timedOut;
    const reported = SLOTS.map(slot => slots[slot]);
    const anyReady = reported.some(outcome => outcome?.status === 'ready');
    const settled = reported.every(
      outcome => outcome?.status === 'ready' || outcome?.status === 'error',
    );

    // A partial reveal is still a reveal: the frame draws "Unavailable" for the
    // value it could not load.
    if (anyReady && (settled || timedOut)) return { status: 'ready', error: null };
    if (settled || timedOut) {
      const failed = reported.find(
        (outcome): outcome is Extract<SlotOutcome, { status: 'error' }> =>
          outcome?.status === 'error',
      );
      return {
        status: 'error',
        error: failed?.cause ?? new WirexRevealSdkError('timeout'),
      };
    }
    return { status: 'loading', error: null };
  }, [grant, outcomes]);

  // A frame that never reports — one that never mounted, or a stalled load —
  // must not leave the toggle spinning.
  const isSettled = status === 'ready' || status === 'error';
  useEffect(() => {
    if (!grant || isSettled) return;
    const timeout = setTimeout(
      () =>
        setOutcomes(previous => ({
          grant,
          slots: previous.grant === grant ? previous.slots : {},
          timedOut: true,
        })),
      WIREX_SDK_REVEAL_TIMEOUT_MS,
    );
    return () => clearTimeout(timeout);
  }, [grant, isSettled]);

  const renderSlot = useCallback(
    (slot: CardRevealSlot, box: CardRevealSlotBox) =>
      grant ? (
        <RevealFrame
          key={slot}
          grant={grant}
          slot={slot}
          box={box}
          onOutcome={onOutcome}
          onCopied={onCopied}
        />
      ) : null,
    [grant, onCopied, onOutcome],
  );

  return { status, error, renderSlot };
};
