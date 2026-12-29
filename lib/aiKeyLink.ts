/**
 * The emailed link to a new AI API key is `<app>/ai-api-2#replace=<token>` (or `/ai-api-3`), and
 * the token takes over the key's credits. As with a gift link's secret
 * (lib/gifts/incomingLink), it is taken out of the URL before anything that
 * records URLs, or the router, gets to read one.
 *
 * No imports on purpose, and it runs as it is imported, first thing in
 * `index.js`: a call from there would come after every import, the router's
 * included, and the router puts back the URL it read.
 */
// `/ai-key` is the page's first address, which links already sent point to.
const LINK = /^\/(ai-api-2|ai-api-3|ai-key)\/?$/;
const FRAGMENT = /^#replace=(.*)$/;
const TOKEN = /^[\w-]{43}$/;

let token: string | null = null;
const listeners = new Set<() => void>();

export const getAiKeyLinkToken = (): string | null => token;

export const forgetAiKeyLinkToken = (): void => {
  token = null;
  listeners.forEach(listener => listener());
};

export const subscribeAiKeyLinkToken = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** On load, and again if a link is pasted over the open page (no reload then). */
export const captureAiKeyLinkFromAddressBar = (): void => {
  if (typeof window === 'undefined' || !window.location || !window.history?.replaceState) return;
  const read = () => {
    const { pathname, search, hash } = window.location;
    const found = LINK.test(pathname) ? FRAGMENT.exec(hash) : null;
    if (!found) return;
    window.history.replaceState(window.history.state, '', pathname + search);
    // Cut short or not, none of it stays in the URL; only a whole one is used.
    if (!TOKEN.test(found[1])) return;
    token = found[1];
    listeners.forEach(listener => listener());
  };
  read();
  window.addEventListener('hashchange', read);
};

captureAiKeyLinkFromAddressBar();
