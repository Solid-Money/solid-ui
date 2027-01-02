import {
  CardDetailsRevealResponse,
  WirexCardRevealSdkConfig,
  WirexRevealSessionResponse,
} from '@/lib/types';

import type { CardDetailsReveal } from '@/lib/wirexRevealSdk.types';

/**
 * The Wirex card-reveal protocol, run DIRECTLY against Wirex from the device.
 *
 * Wirex gates sensitive card data behind an explicit user confirmation: the user
 * signs `By signing this I confirm that I am executing action GetCardDetails at
 * {nonce}` with the wallet the card belongs to, and that signature is exchanged
 * for a single-purpose `action_token` valid for 5 minutes.
 *
 * The reads go straight to Wirex rather than through our backend on purpose —
 * Wirex permits proxying cardholder data only through a PCI DSS compliant
 * backend, so the PAN must reach the device without an intermediate hop. This
 * mirrors the Rain flow, where the backend only ever handles ciphertext.
 *
 * Wirex's PCI Compliant SDK goes one step further and keeps the values out of
 * this app too: its native rows and web frames fetch and draw them, and this
 * module only supplies the credentials they ask for — the user token and the
 * action token (`mintWirexActionToken`). The direct read
 * (`revealWirexCardWithSession`) remains for users the SDK is not rolled out to.
 * @see https://docs.wirexapp.com/docs/retail-pci-sdk
 *
 * Kept in a leaf module (types only) so the protocol is unit testable: `lib/api`
 * transitively imports Sentry, AsyncStorage and animated assets, none of which
 * load under jest-expo.
 *
 * @see https://docs.wirexapp.com/docs/card-details
 */

/** Placeholder the backend leaves in `messageTemplate` for the signing timestamp. */
const NONCE_PLACEHOLDER = '{nonce}';

/**
 * Pull the actionable cause out of a Wirex error body.
 *
 * Wirex keeps `error_description` generic ("Request failed validation") and hides
 * the real reason in `error_details` — `signature: invalid_signature`,
 * `nonce: expired`, `card_status: not_active`. Without unpacking it, every
 * failure looks identical to the user and to us.
 */
export const describeWirexError = async (response: Response, fallback: string): Promise<string> => {
  try {
    const body = await response.json();
    const details: string = Array.isArray(body?.error_details)
      ? body.error_details
          .map((d: { key?: string; details?: string }) =>
            [d?.key, d?.details].filter(Boolean).join(': '),
          )
          .filter(Boolean)
          .join('; ')
      : '';
    const base = body?.error_description || body?.error_reason || fallback;
    return details ? `${base} (${details})` : base;
  } catch {
    return fallback;
  }
};

/**
 * Wirex's action token lives 5 minutes. Treated as spent a little early, so a
 * token handed to the SDK cannot expire between the hand-off and its request.
 */
export const WIREX_ACTION_TOKEN_TTL_MS = 4.5 * 60 * 1000;

/** A user token this close to its expiry is minted again rather than sent. */
const ACCESS_TOKEN_EXPIRY_MARGIN_MS = 30 * 1000;

/**
 * Whether the session's user token can still be sent. Wirex's SDK sends the
 * bearer as-is and never retries a 401, so a stale one has to be caught here.
 * A session without `expiresAt` is taken at its word.
 */
export const isWirexAccessTokenFresh = (
  session: Pick<WirexRevealSessionResponse, 'expiresAt'>,
  nowMs: number = Date.now(),
): boolean =>
  session.expiresAt == null || session.expiresAt * 1000 - nowMs > ACCESS_TOKEN_EXPIRY_MARGIN_MS;

const wirexHeaders = (session: WirexRevealSessionResponse) => ({
  Authorization: `Bearer ${session.accessToken}`,
  'X-Chain-Id': session.chainId,
  // Sent alongside the user token so the request is unambiguous about whose
  // card is being read.
  'X-User-Wallet': session.walletAddress,
  'Content-Type': 'application/json',
});

/**
 * Confirm the reveal with a wallet signature and exchange it for Wirex's
 * `GetCardDetails` action token.
 *
 * Every reveal path needs this step — Wirex's PCI SDK included, which asks the
 * app for the token rather than minting it. The token is a credential, not
 * card data: it unlocks the card's details only together with the user token.
 *
 * @param session Short-lived, user-scoped Wirex session from our backend.
 * @param signMessage Signs with the card's own wallet (passkey-gated), which is
 *   what makes the prompt a genuine user confirmation.
 */
export const mintWirexActionToken = async (
  session: WirexRevealSessionResponse,
  signMessage: (message: string) => Promise<string>,
): Promise<string> => {
  // Wirex rejects a nonce older than 5 minutes, so it is stamped immediately
  // before signing — not when the session was minted.
  const nonce = Math.floor(Date.now() / 1000);
  const message = session.messageTemplate.replace(NONCE_PLACEHOLDER, String(nonce));
  const signature = await signMessage(message);

  const confirmation = await fetch(`${session.apiBaseUrl}/api/v1/confirmation/signature/verify`, {
    method: 'POST',
    headers: wirexHeaders(session),
    body: JSON.stringify({
      action_type: session.actionType,
      message_signature: signature,
      nonce,
    }),
  });

  if (!confirmation.ok) {
    throw new Error(
      await describeWirexError(
        confirmation,
        'Could not confirm your identity with the card issuer',
      ),
    );
  }

  const { action_token: actionToken } = await confirmation.json();
  if (!actionToken) throw new Error('Card issuer did not return a confirmation token');
  return actionToken;
};

/**
 * Confirm with a wallet signature, then read the PAN, expiry and CVV from Wirex
 * into this app.
 *
 * The reveal from before Wirex's PCI SDK, kept for users the SDK is not rolled
 * out to (the session's `sdk` is null), binaries without the SDK's native
 * modules, and a web build without a frames client id. Unlike the SDK, it puts
 * the card number in this app's memory.
 *
 * @param session Short-lived, user-scoped Wirex session from our backend.
 * @param signMessage Signs with the card's own wallet (passkey-gated), which is
 *   what makes the prompt a genuine user confirmation.
 */
export const revealWirexCardWithSession = async (
  session: WirexRevealSessionResponse,
  signMessage: (message: string) => Promise<string>,
): Promise<CardDetailsRevealResponse> => {
  const actionToken = await mintWirexActionToken(session, signMessage);
  const headers = wirexHeaders(session);

  const readSecret = (path: 'details' | 'cvv') =>
    fetch(`${session.apiBaseUrl}/api/v1/cards/${session.cardId}/${path}`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ action_token: actionToken }),
    });

  // Sequential, not parallel: Wirex documents the action token as reusable across
  // the PAN/CVV/PIN endpoints but also as single-use, so two concurrent requests
  // could race for it. One token means the user signs once.
  const panResponse = await readSecret('details');
  if (!panResponse.ok) {
    throw new Error(await describeWirexError(panResponse, 'Could not read your card details'));
  }
  const { card_number, expiry_date } = await panResponse.json();

  // A card is far less useful online without its CVV, but a PAN without one still
  // beats failing the whole reveal, so this stays best-effort.
  let cvv = '';
  const cvvResponse = await readSecret('cvv');
  if (cvvResponse.ok) {
    cvv = (await cvvResponse.json())?.cvv ?? '';
  } else {
    console.warn('Wirex CVV read failed:', await describeWirexError(cvvResponse, 'unknown error'));
  }

  return {
    card_number,
    card_security_code: cvv,
    expiry_date,
  };
};

/**
 * The user token for an SDK reveal, re-minted when it nears expiry.
 *
 * Wirex's SDK asks for the bearer on demand and sends it as-is — it never
 * retries a 401 — so each request gets one that is still fresh: the session's
 * own token while it lasts, then a new session's from our backend.
 */
export const createWirexAccessTokenSource = (
  initial: WirexRevealSessionResponse,
  mintSession: () => Promise<WirexRevealSessionResponse>,
  now: () => number = Date.now,
): (() => Promise<string>) => {
  let current = initial;
  let refreshing: Promise<WirexRevealSessionResponse> | null = null;
  return async () => {
    if (isWirexAccessTokenFresh(current, now())) return current.accessToken;
    // One refresh for concurrent callers (the web frames ask in parallel).
    refreshing ??= mintSession().finally(() => {
      refreshing = null;
    });
    current = await refreshing;
    return current.accessToken;
  };
};

interface RevealWirexCardOptions {
  /** Whether this platform and build can run the SDK the session offers. */
  canUseSdk: (sdk: WirexCardRevealSdkConfig) => boolean;
  /** Mints a fresh session, for a user token that runs out mid-reveal. */
  mintSession: () => Promise<WirexRevealSessionResponse>;
  now?: () => number;
}

/**
 * Confirm a Wirex reveal, then hand it to the PCI SDK when the session offers
 * it and this build can run it — otherwise read the values directly.
 *
 * Either way the user signs exactly once, here: the SDK is given the action
 * token minted from that signature rather than asking for one itself.
 */
export const revealWirexCard = async (
  session: WirexRevealSessionResponse,
  signMessage: (message: string) => Promise<string>,
  { canUseSdk, mintSession, now = Date.now }: RevealWirexCardOptions,
): Promise<CardDetailsReveal> => {
  const { sdk } = session;
  if (!sdk || !canUseSdk(sdk)) {
    return { kind: 'values', details: await revealWirexCardWithSession(session, signMessage) };
  }

  const actionToken = await mintWirexActionToken(session, signMessage);
  return {
    kind: 'sdk',
    grant: {
      session: { ...session, sdk },
      actionToken,
      // Stamped once the token exists. `WIREX_ACTION_TOKEN_TTL_MS` stops 30s
      // short of Wirex's five minutes, which covers the verify call's latency.
      mintedAtMs: now(),
      getAccessToken: createWirexAccessTokenSource(session, mintSession, now),
    },
  };
};

/**
 * A reveal that Wirex's PCI SDK reported as failed, by the SDK's stable code
 * (`unauthorized`, `network`, `timeout`, ...) — the SDK never says more, and
 * never anything about the values.
 *
 * The code is folded into `code` in the shape the app's error reporting groups
 * by, and into the message so timeouts and network failures read as such.
 */
export class WirexRevealSdkError extends Error {
  readonly code: string;
  readonly sdkCode: string;

  constructor(sdkCode: string) {
    const normalised = sdkCode.trim() || 'unknown';
    super(
      /timeout|timed_?out/i.test(normalised)
        ? `Card issuer request timed out (${normalised})`
        : /network|offline|connection/i.test(normalised)
          ? `Network error reaching the card issuer (${normalised})`
          : `Card issuer could not show the card details (${normalised})`,
    );
    this.name = 'WirexRevealSdkError';
    this.sdkCode = normalised;
    this.code = `WIREX_SDK_${normalised.replace(/[^a-z0-9]+/gi, '_').toUpperCase()}`.slice(0, 40);
  }
}
