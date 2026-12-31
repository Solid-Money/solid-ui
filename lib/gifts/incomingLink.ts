/**
 * A gift link is `https://app.solid.xyz/gift/<number>#<secret>`, and the secret
 * is the money: whoever has it can take the gift. It sits after the `#` so it
 * is never sent to a server, and this module takes it out of the URL before
 * anything that records URLs (attribution, analytics, session replay, error
 * reports) gets to read one.
 *
 * No imports on purpose: it runs first on the web (`index.js`) and from
 * `app/+native-intent.tsx`, before the app itself is loaded.
 */
export type IncomingGift = { index: number; secret: string };

const GIFT_URL = /(\/gift\/(\d{1,15})\/?(?:\?[^#\s]*)?)#(?:0x)?([0-9a-fA-F]{64})(?![0-9a-fA-F])/;
/** Any `#…` on a gift URL, cut short or not: none of it belongs in a log. */
const GIFT_FRAGMENT = /(\/gift\/\d{1,15}\/?(?:\?[^#\s]*)?)#[^\s"'<>]*/g;

let latest: IncomingGift | null = null;
const listeners = new Set<() => void>();

/** The gift a URL opens, or null when it isn't a whole gift link. */
export const parseGiftUrl = (url: string): IncomingGift | null => {
  const match = GIFT_URL.exec(url);
  return match ? { index: Number(match[2]), secret: match[3].toLowerCase() } : null;
};

/** `text` with the secret cut out of any gift link in it. */
export const stripGiftSecret = (text: string): string => text.replace(GIFT_FRAGMENT, '$1');

/** Keep the gift a URL opens for the gift page, and answer the URL without its secret. */
export const captureGiftUrl = (url: string): string => {
  const gift = parseGiftUrl(url);
  if (gift) {
    latest = gift;
    listeners.forEach(listener => listener());
  }
  return stripGiftSecret(url);
};

/** The gift this app was opened with, when it is number `index`. */
export const getCapturedGift = (index: number): IncomingGift | null =>
  latest?.index === index ? latest : null;

/** Drop it from memory, once stored or spent. */
export const forgetCapturedGift = (index: number) => {
  if (latest?.index === index) latest = null;
};

export const subscribeCapturedGift = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/**
 * Web: take the secret out of the address bar as the page loads, and again if
 * a link is pasted over an open gift page (the browser doesn't reload then).
 */
export const captureGiftFromAddressBar = () => {
  if (typeof window === 'undefined' || !window.location || !window.history?.replaceState) return;
  const read = () => {
    const { href, hash } = window.location;
    if (!hash) return;
    const clean = captureGiftUrl(href);
    if (clean !== href) window.history.replaceState(window.history.state, '', clean);
  };
  read();
  window.addEventListener('hashchange', read);
};
