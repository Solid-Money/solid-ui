/**
 * The secrets in links we email about AI API keys, out of the address bar:
 *
 * - `<app>/ai-api-3/account#login=<token>` opens the account of whoever got it.
 * - `<app>/ai-api-2#replace=<token>` (or `/ai-api-3`) makes a new key that takes
 *   over a lost one's credits.
 *
 * As with a gift link's secret (lib/gifts/incomingLink), each is taken out of
 * the URL before anything that records URLs, or the router, gets to read one.
 *
 * No imports on purpose, and it runs as it is imported, first thing in
 * `index.js`: a call from there would come after every import, the router's
 * included, and the router puts back the URL it read.
 */
type Kind = 'login' | 'replace';

const LINKS: Record<Kind, { page: RegExp; fragment: RegExp }> = {
  login: { page: /^\/ai-api-3\/account\/?$/, fragment: /^#login=(.*)$/ },
  // `/ai-key` is the page's first address, which links already sent point to.
  replace: { page: /^\/(ai-api-2|ai-api-3|ai-key)\/?$/, fragment: /^#replace=(.*)$/ },
};
const TOKEN = /^[\w-]{43}$/;

const tokens: Record<Kind, string | null> = { login: null, replace: null };
const listeners = new Set<() => void>();

const keep = (kind: Kind, token: string | null) => {
  tokens[kind] = token;
  listeners.forEach(listener => listener());
};

export const getAiKeyLinkToken = (): string | null => tokens.replace;
export const forgetAiKeyLinkToken = (): void => keep('replace', null);

export const getAiLoginToken = (): string | null => tokens.login;
export const forgetAiLoginToken = (): void => keep('login', null);

export const subscribeAiKeyLinkToken = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** On load, and again if a link is pasted over the open page (no reload then). */
export const captureAiKeyLinkFromAddressBar = (): void => {
  if (typeof window === 'undefined' || !window.location || !window.history?.replaceState) return;
  const read = () => {
    const { pathname, search, hash } = window.location;
    for (const kind of Object.keys(LINKS) as Kind[]) {
      const { page, fragment } = LINKS[kind];
      const found = page.test(pathname) ? fragment.exec(hash) : null;
      if (!found) continue;
      window.history.replaceState(window.history.state, '', pathname + search);
      // Cut short or not, none of it stays in the URL; only a whole one is used.
      if (TOKEN.test(found[1])) keep(kind, found[1]);
      return;
    }
  };
  read();
  window.addEventListener('hashchange', read);
};

captureAiKeyLinkFromAddressBar();
