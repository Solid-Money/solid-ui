import type {
  CardDetailsRevealResponse,
  WirexCardRevealSdkConfig,
  WirexRevealSessionResponse,
} from '@/lib/types';
import type { ReactNode } from 'react';

/**
 * Revealing a Wirex card through Wirex's PCI Compliant SDK: types shared by the
 * native rows (`@wirexapp/mobile-sdk`) and the web frames
 * (`@wirexapp/card-reveal-web`).
 *
 * The SDK fetches the card number, expiry and CVV and draws them itself, so the
 * values never reach this app's JavaScript or our servers. What the app holds
 * is credentials only — the user token and the action token minted from the
 * user's confirmation — and the state of each value: loading, shown, failed.
 * @see https://docs.wirexapp.com/docs/retail-pci-sdk
 */

/** A reveal session the SDK can run with. */
export type WirexSdkRevealSession = WirexRevealSessionResponse & {
  sdk: WirexCardRevealSdkConfig;
};

/**
 * Everything one SDK reveal needs, gathered when the user confirms it.
 *
 * The confirmation (a passkey prompt) is spent before the SDK starts, so the
 * SDK never has to prompt again: it is handed this action token instead.
 */
export interface WirexSdkRevealGrant {
  session: WirexSdkRevealSession;
  /** `GetCardDetails` action token, valid for 5 minutes from `mintedAtMs`. */
  actionToken: string;
  mintedAtMs: number;
  /** A user token that is still fresh, re-minting the session past its expiry. */
  getAccessToken: () => Promise<string>;
}

/**
 * What a confirmed reveal hands the card face: the values themselves (Rain, and
 * Wirex users not on the SDK), or a grant the SDK draws them with.
 */
export type CardDetailsReveal =
  | { kind: 'values'; details: CardDetailsRevealResponse }
  | { kind: 'sdk'; grant: WirexSdkRevealGrant };

/** The three values drawn over the ovals of the revealed card. */
export type CardRevealSlot = 'number' | 'expiry' | 'cvv';

/**
 * One oval of the revealed card's artwork, in points, already scaled to the
 * card's rendered width — the box an SDK row or frame has to fit.
 */
export interface CardRevealSlotBox {
  /** The oval's full width. */
  width: number;
  /** The oval's height. */
  height: number;
  /** Rendered width / design width of the card. */
  scale: number;
  /** Where the design starts the value, from the oval's left edge. */
  insetLeft: number;
  /** Where the design ends the copy glyph, from the oval's right edge. */
  insetRight: number;
  fontSize: number;
  lineHeight: number;
  iconSize: number;
}

export type WirexSdkRevealStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface UseWirexSdkRevealOptions {
  /** The user copied a value inside the SDK. Only which one — never the value. */
  onCopied?: (slot: CardRevealSlot) => void;
  /**
   * The SDK is holding a value back because the screen is being recorded or
   * mirrored. Not a failure: it reveals once that stops.
   */
  onCaptureBlocked?: () => void;
}

export interface UseWirexSdkRevealReturn {
  /** `ready` once at least one value is drawn; `error` when none could be. */
  status: WirexSdkRevealStatus;
  /** Why it failed, when `status` is `error`. */
  error: unknown;
  /** Draws a value and its copy control into one oval of the card face. */
  renderSlot: (slot: CardRevealSlot, box: CardRevealSlotBox) => ReactNode;
}

/** How long a reveal may take to draw anything before it is reported as failed. */
export const WIREX_SDK_REVEAL_TIMEOUT_MS = 20_000;

/** What each slot is called by the user-facing copy. */
export const CARD_REVEAL_SLOT_LABELS: Record<CardRevealSlot, string> = {
  number: 'Card number',
  expiry: 'Expiry date',
  cvv: 'Security code',
};
