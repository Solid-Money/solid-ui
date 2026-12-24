/**
 * The link Wirex's checkout page sends Android users back with, after a Google
 * Pay top-up opened in a Chrome Custom Tab.
 *
 * Google Pay cannot pay from inside an app's own web view, so on Android the
 * checkout runs top-level in a Custom Tab (Wirex's `WirexWalletLaunch` flow)
 * and its result screen offers "Return to the app" with this link. The page
 * accepts only an https App Link, which is why it is on `app.solid.xyz` (whose
 * `assetlinks.json` verifies the app) and not the `solid://` scheme.
 *
 * The link reaches the app twice: as the result of the browser session the
 * checkout opened, and through `redirectSystemPath` (`app/+native-intent.tsx`),
 * which hands it here instead of letting the router open a screen for it. Either
 * can come first, or alone: on Android the session resolves as soon as the app
 * is in front again, which can be before the link's own event. So the latest
 * link is kept, and offered to whoever is waiting for it.
 *
 * What the link says is a hint for the screen, never the outcome: anyone can
 * open a URL that looks like it. The top-up's truth is its status, which the
 * status step reads from our backend.
 *
 * Free of imports: `+native-intent` loads it during native startup.
 */

export const WALLET_TOPUP_RETURN_URL = 'https://app.solid.xyz/wallet-return';

/** What the checkout page says happened, in Wirex's words (`SpecWalletLaunchOutcome`). */
export type WalletTopUpLaunchOutcome = 'completed' | 'pending' | 'failed' | 'already_executed';

const OUTCOMES: readonly WalletTopUpLaunchOutcome[] = [
  'completed',
  'pending',
  'failed',
  'already_executed',
];

export interface WalletTopUpReturn {
  estimationId?: string;
  outcome?: WalletTopUpLaunchOutcome;
}

/**
 * Whether `url` is the return link, with or without the page's parameters.
 *
 * Matched at a boundary, as Wirex's SDK does: the URL is the link itself, or the
 * character right after it is `?`, `#` or `/`. A bare prefix would also accept
 * `…/wallet-return-something` or a host that merely starts with ours.
 */
export const isWalletTopUpReturnUrl = (url: string): boolean =>
  url === WALLET_TOPUP_RETURN_URL ||
  (url.startsWith(WALLET_TOPUP_RETURN_URL) &&
    '?#/'.includes(url.charAt(WALLET_TOPUP_RETURN_URL.length)));

const decode = (value: string): string => {
  try {
    return decodeURIComponent(value.replace(/\+/g, ' '));
  } catch {
    return value;
  }
};

/**
 * The page's `estimation_id` and `outcome`. An outcome outside Wirex's list
 * reads as absent. Parsed by hand: React Native's `URL` has no reliable
 * `searchParams`.
 */
export const parseWalletTopUpReturn = (url: string): WalletTopUpReturn => {
  const result: WalletTopUpReturn = {};
  const beforeFragment = url.split('#')[0] ?? '';
  const at = beforeFragment.indexOf('?');
  if (at < 0) return result;
  for (const pair of beforeFragment.slice(at + 1).split('&')) {
    const eq = pair.indexOf('=');
    const key = decode(eq >= 0 ? pair.slice(0, eq) : pair);
    const value = eq >= 0 ? decode(pair.slice(eq + 1)) : '';
    if (key === 'estimation_id' && value) result.estimationId = value;
    if (key === 'outcome' && (OUTCOMES as readonly string[]).includes(value)) {
      result.outcome = value as WalletTopUpLaunchOutcome;
    }
  }
  return result;
};

type Listener = (link: WalletTopUpReturn) => void;

const listeners = new Set<Listener>();
let latest: WalletTopUpReturn | null = null;

/** Keep a return link the system handed the app, and pass it to whoever waits. */
export const captureWalletTopUpReturn = (url: string): void => {
  const link = parseWalletTopUpReturn(url);
  latest = link;
  listeners.forEach(listener => listener(link));
};

/** Hear every return link from now on. Returns the unsubscribe. */
export const subscribeWalletTopUpReturn = (listener: Listener): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/**
 * The kept return link for this top-up, if one came, and forget it: a link is
 * read once. A link that names another top-up is left alone.
 */
export const takeWalletTopUpReturn = (estimationId: string): WalletTopUpReturn | null => {
  if (!latest || latest.estimationId !== estimationId) return null;
  const link = latest;
  latest = null;
  return link;
};

/** Tests only: forget the kept link and every listener. */
export const resetWalletTopUpReturnForTests = (): void => {
  latest = null;
  listeners.clear();
};
