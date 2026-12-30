import { Platform } from 'react-native';

import { EXPO_PUBLIC_POSTHOG_HOST, EXPO_PUBLIC_POSTHOG_KEY } from '@/lib/config';

/**
 * PostHog for the key-first AI pages (`/ai-api-3`, `/ai2`) and the sign-up that
 * begins there. Web only, and off without a project token. The app's own
 * analytics and the landing page's both send through here.
 *
 * Straight to its capture API, not with its SDK: that records what is clicked
 * and shown, and these pages show API keys and chats. Only what is named in
 * `SENT` goes, whatever an event carries for the other providers, so no email,
 * username or wallet address does.
 */
const SENT = new Set([
  'agent',
  'amount_usd',
  'app',
  'attempt',
  'attribution_channel',
  'balance_usd',
  'block',
  'context',
  'error_kind',
  'error_type',
  'failed_stage',
  'is_cancelled',
  'key_count',
  'limited',
  'model',
  'needs_account',
  'new_key',
  'recovery',
  'source',
  'status',
  'step',
  'utm_campaign',
  'utm_content',
  'utm_medium',
  'utm_source',
  'utm_term',
]);

const STORE = 'solid.posthog';
const IDLE_MS = 30 * 60_000;
/** PostHog leaves out sessions of a day or more. */
const SESSION_MS = 23 * 60 * 60_000;
const BOT = /bot|crawl|spider|slurp|headless|lighthouse/i;

interface Visitor {
  id: string;
  /** Whether `id` is a Solid account, and no longer a browser. */
  known: boolean;
  session: string;
  startedAt: number;
  seenAt: number;
}

/** Version 7, which PostHog asks of a session: it begins with the time. */
const uuid = (now: number) => {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  for (let i = 0; i < 6; i++) bytes[i] = Math.floor(now / 2 ** (8 * (5 - i))) % 256;
  bytes[6] = (bytes[6] & 0x0f) | 0x70;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
};

/** For a browser that blocks storage: who they are lasts as long as the page. */
let inMemory: Visitor | null = null;
/** Storage kept an older visitor than `inMemory`: a write to it failed. */
let stale = false;

const read = (): Visitor | null => {
  if (stale) return inMemory;
  try {
    const kept = JSON.parse(window.localStorage.getItem(STORE) ?? 'null');
    return typeof kept?.id === 'string' && typeof kept.session === 'string' ? kept : inMemory;
  } catch {
    return inMemory;
  }
};
const keep = (visitor: Visitor) => {
  inMemory = visitor;
  try {
    window.localStorage.setItem(STORE, JSON.stringify(visitor));
    stale = false;
  } catch {
    stale = true;
  }
  return visitor;
};
const visit = (now: number): Visitor => {
  const kept = read();
  const same = kept && now - kept.seenAt < IDLE_MS && now - kept.startedAt < SESSION_MS;
  return keep({
    id: kept?.id ?? uuid(now),
    known: kept?.known ?? false,
    session: same ? kept.session : uuid(now),
    startedAt: same ? kept.startedAt : now,
    seenAt: now,
  });
};

/** Whether the sign-up pages, which everyone shares, were reached from a key. */
let fromKey = false;
let lastPage: string | null = null;

const isOn = (pathname: string) => {
  if (__DEV__ || Platform.OS !== 'web' || !EXPO_PUBLIC_POSTHOG_KEY) return false;
  if (typeof window === 'undefined' || BOT.test(navigator.userAgent)) return false;
  if (/^\/(ai-api-3|ai2)(\/|$)/.test(pathname)) {
    fromKey = /\/account\/?$/.test(pathname);
    return true;
  }
  if (/^\/signup\/(username|passkey|creating)\/?$/.test(pathname)) return fromKey;
  fromKey = false;
  lastPage = null;
  return false;
};

/** Where they came from, without the rest of its address: Stripe's names the payment. */
const referrer = () => {
  try {
    const { origin, host } = new URL(document.referrer);
    return { $referrer: origin, $referring_domain: host };
  } catch {
    return { $referrer: '$direct', $referring_domain: '$direct' };
  }
};

const send = (
  event: string,
  visitor: Visitor,
  properties: Record<string, unknown>,
  pathname = window.location.pathname,
) => {
  const { origin, host } = window.location;
  void fetch(`${EXPO_PUBLIC_POSTHOG_HOST}/i/v0/e/`, {
    method: 'POST',
    // Outlives the page, which leaves for the app or for Stripe right after.
    keepalive: true,
    // Read as JSON all the same, and asks for no preflight.
    headers: { 'Content-Type': 'text/plain' },
    credentials: 'omit',
    body: JSON.stringify({
      api_key: EXPO_PUBLIC_POSTHOG_KEY,
      event,
      distinct_id: visitor.id,
      timestamp: new Date(visitor.seenAt).toISOString(),
      properties: {
        ...properties,
        // Without its query, which can carry a referral code.
        $current_url: origin + pathname,
        $host: host,
        $pathname: pathname,
        ...referrer(),
        $session_id: visitor.session,
        $device_type: /mobi|android|iphone/i.test(navigator.userAgent) ? 'Mobile' : 'Desktop',
        $viewport_width: window.innerWidth,
        $viewport_height: window.innerHeight,
        // A browser is only a person once it has an account.
        $process_person_profile: visitor.known,
      },
    }),
  }).catch(() => undefined);
};

const only = (params: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(params).filter(([name, value]) => SENT.has(name) && value != null),
  );

/** Analytics never gets in the way of the page. */
const quietly = (work: () => void, page?: string) => {
  try {
    if (Platform.OS === 'web' && isOn(page ?? window.location.pathname)) work();
  } catch {
    // Nothing to do about it.
  }
};

export const trackPostHog = (event: string, params: Record<string, unknown> = {}) =>
  quietly(() => send(event, visit(Date.now()), only(params)));

/**
 * A page, once: its query can change while it stays open. The router says which,
 * as it moves on before the browser's address does.
 */
export const trackPostHogPage = (pathname: string, params: Record<string, unknown> = {}) =>
  quietly(() => {
    if (pathname === lastPage) return;
    lastPage = pathname;
    send('$pageview', visit(Date.now()), only(params), pathname);
  }, pathname);

/** Ties what this browser did to the account it made or opened. The ID only. */
export const identifyPostHog = (userId: string) =>
  quietly(() => {
    const before = visit(Date.now());
    if (before.id === userId) return;
    const visitor = keep({ ...before, id: userId, known: true });
    // Someone else's account was here: theirs stays theirs, in its own session.
    if (before.known) {
      visitor.session = uuid(visitor.seenAt);
      visitor.startedAt = visitor.seenAt;
      keep(visitor);
    }
    send('$identify', visitor, before.known ? {} : { $anon_distinct_id: before.id });
  });

/** Signed out, on whatever page: what this browser does next isn't theirs. */
export const resetPostHog = () => {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !read()?.known) return;
  inMemory = null;
  try {
    window.localStorage.removeItem(STORE);
    stale = false;
  } catch {
    stale = true;
  }
};
