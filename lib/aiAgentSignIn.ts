/**
 * What `/ai-api-3/connect` and `/ai-api-3/authorize` read from their address,
 * and the way back to them from Stripe. No imports: `app/ai-api-3.tsx` uses
 * the last, and the landing page builds that page on its own.
 */
const CODE_LETTERS = 8;
const WHOLE_CODE = /^[A-Z0-9]{4}-[A-Z0-9]{4}$/;

/**
 * An agent's sign-in code as it is written, ABCD-EFGH, from whatever was typed
 * or pasted: small letters, spaces, a missing dash, or the whole approve link.
 */
export const formatAgentCode = (typed: string): string => {
  const inLink = /[?&]code=([^&#\s]+)/i.exec(typed);
  let text = typed;
  if (inLink) {
    try {
      text = decodeURIComponent(inLink[1]);
    } catch {
      text = inLink[1];
    }
  }
  const plain = text
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, CODE_LETTERS);
  return plain.length > 4 ? `${plain.slice(0, 4)}-${plain.slice(4)}` : plain;
};

/** A whole code from the address or the field, or null. */
/** A link's parameter, once: links can repeat one, and the first counts. */
export const firstParam = (value: string | string[] | null | undefined): string | undefined =>
  (Array.isArray(value) ? value[0] : value) ?? undefined;

export const agentCodeFrom = (value: string | string[] | null | undefined): string | null => {
  const text = firstParam(value);
  if (!text) return null;
  const code = formatAgentCode(text);
  return WHOLE_CODE.test(code) ? code : null;
};

/** Said by these pages to themselves, never by the app that asks for access. */
const OWN_PARAMS = ['credits'];

/**
 * The OAuth request a connector sent the browser here with, as the backend
 * reads it back: each parameter once, as text.
 */
export const connectorQueryFrom = (
  params: Record<string, string | string[] | undefined>,
): Record<string, string> =>
  Object.fromEntries(
    Object.entries(params).flatMap(([name, value]) => {
      const text = Array.isArray(value) ? value[0] : value;
      return text === undefined || OWN_PARAMS.includes(name) ? [] : [[name, text]];
    }),
  );

/** Where this tab is, without what Stripe adds on the way back. */
export const addressWithoutCredits = (href: string): string => {
  const url = new URL(href, 'https://solid.invalid');
  url.searchParams.delete('credits');
  return url.pathname + url.search;
};

/** `href` with Stripe's answer, for the page it returns to. */
export const withCredits = (href: string, credits: string): string => {
  const url = new URL(href, 'https://solid.invalid');
  url.searchParams.set('credits', credits);
  return url.pathname + url.search;
};

const RETURN = 'solid-ai-key-return';
/** Longer than anyone stays on Stripe's page, shorter than a sign-in is worth coming back to. */
const RETURN_MS = 60 * 60_000;
const RETURNS_TO = /^\/ai-api-3\/(connect|authorize)(\?|$)/;

/**
 * Stripe comes back to `/ai-api-3`, which goes on to the dashboard. A top up
 * started while approving an agent goes on to that page instead, so it is kept
 * here, in this tab, while the top up is open. Null forgets it.
 */
export const keepAiKeyReturn = (href: string | null, now = Date.now()): void => {
  try {
    if (href) window.sessionStorage.setItem(RETURN, JSON.stringify({ href, at: now }));
    else window.sessionStorage.removeItem(RETURN);
  } catch {
    // Blocked: Stripe comes back to the dashboard, as from anywhere else.
  }
};

/** The page to go back to after paying, while it is still worth it. */
export const readAiKeyReturn = (now = Date.now()): string | null => {
  try {
    const kept = JSON.parse(window.sessionStorage.getItem(RETURN) ?? 'null') as {
      href?: unknown;
      at?: unknown;
    } | null;
    const { href, at } = kept ?? {};
    return typeof href === 'string' &&
      RETURNS_TO.test(href) &&
      typeof at === 'number' &&
      now - at >= 0 &&
      now - at < RETURN_MS
      ? href
      : null;
  } catch {
    return null;
  }
};

/**
 * Query parameters a page view never carries: the agent sign-in code on the
 * connect page (path.AI_KEY_CONNECT), and on the connector's consent page
 * (path.AI_KEY_AUTHORIZE) the whole OAuth request, its `state` and PKCE
 * challenge among them.
 */
const PRIVATE_SCREEN_PARAMS = new Map<string, readonly string[] | 'all'>([
  ['/ai-api-3/connect', ['code']],
  ['/ai-api-3/authorize', 'all'],
]);

/** `/ai-api-3//connect/` as the router reads it: `/ai-api-3/connect`. */
const routeOf = (path: string) => path.replace(/\/{2,}/g, '/').replace(/(.)\/+$/, '$1');

/**
 * `url` without what these pages are given in confidence, for anything that
 * records URLs (attribution's landing page, logs): the same parameters as
 * `screenParamsToTrack`. Works on web addresses and on the app's deep links.
 */
export const withoutAgentSecrets = (url: string): string => {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }
  // `https://app…/ai-api-3/connect` and `solid://ai-api-3/connect` alike.
  const where = routeOf(parsed.host + parsed.pathname);
  const page = [...PRIVATE_SCREEN_PARAMS.keys()].find(route => where.endsWith(route.slice(1)));
  if (!page || !parsed.search) return url;
  const hidden = PRIVATE_SCREEN_PARAMS.get(page)!;
  if (hidden === 'all') parsed.search = '';
  else hidden.forEach(name => parsed.searchParams.delete(name));
  return parsed.toString();
};

/** The page's query parameters that may go to analytics. */
export const screenParamsToTrack = (
  pathname: string,
  params: Record<string, unknown>,
): Record<string, unknown> => {
  const hidden = PRIVATE_SCREEN_PARAMS.get(routeOf(pathname));
  if (hidden === 'all') return {};
  if (!hidden) return params;
  return Object.fromEntries(Object.entries(params).filter(([name]) => !hidden.includes(name)));
};
