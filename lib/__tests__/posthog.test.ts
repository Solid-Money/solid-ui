import { identifyPostHog, resetPostHog, trackPostHog, trackPostHogPage } from '@/lib/posthog';

jest.mock('react-native', () => ({ Platform: { OS: 'web' } }));
const mockConfig = { EXPO_PUBLIC_POSTHOG_KEY: 'phc_test' };
jest.mock('@/lib/config', () => ({
  get EXPO_PUBLIC_POSTHOG_KEY() {
    return mockConfig.EXPO_PUBLIC_POSTHOG_KEY;
  },
  EXPO_PUBLIC_POSTHOG_HOST: 'https://posthog.test',
}));

/** Reads PostHog's requests as they leave the browser. */
const globals = globalThis as any;
const before = { ...globals };
const post = jest.fn();
let store: Record<string, string>;
let now = Date.parse('2026-12-30T10:00:00Z');

const at = (pathname: string) => {
  globals.window.location = {
    origin: 'https://app.test',
    host: 'app.test',
    pathname,
    search: '?ref=abc',
  };
};
const sent = () => post.mock.calls.map(([, init]) => JSON.parse(init.body));

beforeEach(() => {
  globals.__DEV__ = false;
  store = {};
  post.mockReset().mockResolvedValue({});
  globals.fetch = post;
  globals.document = { referrer: 'https://checkout.stripe.com/c/pay/cs_live_secret' };
  Object.defineProperty(globals, 'navigator', {
    configurable: true,
    value: { userAgent: 'Mozilla/5.0 (iPhone)' },
  });
  globals.window = {
    innerWidth: 390,
    innerHeight: 800,
    localStorage: {
      getItem: (key: string) => store[key] ?? null,
      setItem: (key: string, value: string) => void (store[key] = value),
      removeItem: (key: string) => void delete store[key],
    },
  };
  mockConfig.EXPO_PUBLIC_POSTHOG_KEY = 'phc_test';
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  // The account of the test before.
  resetPostHog();
  // Elsewhere first: forgets the page of the test before.
  at('/savings');
  trackPostHogPage(window.location.pathname);
});
afterAll(() => {
  jest.restoreAllMocks();
  Object.assign(globals, { __DEV__: before.__DEV__, fetch: before.fetch });
  globals.window = before.window;
  globals.document = before.document;
});

it('sends what is named, and nothing personal', () => {
  at('/ai-api-3/account');
  trackPostHog('email_submitted', {
    email: 'maya@example.com',
    username: 'maya',
    safe_address: '0x1',
    error: 'maya@example.com is taken',
    source: 'ai-api-3',
    utm_source: 'google',
  });
  expect(post.mock.calls[0][0]).toBe('https://posthog.test/i/v0/e/');
  expect(post.mock.calls[0][1].keepalive).toBe(true);
  const [event] = sent();
  expect(event).toMatchObject({
    api_key: 'phc_test',
    event: 'email_submitted',
    properties: {
      source: 'ai-api-3',
      utm_source: 'google',
      $current_url: 'https://app.test/ai-api-3/account',
      $referrer: 'https://checkout.stripe.com',
      $process_person_profile: false,
    },
  });
  expect(post.mock.calls[0][1].body).not.toMatch(/maya|0x1|cs_live|ref=/);
});

it('sends which text the button had', () => {
  at('/ai4');
  trackPostHog('ai_api_cta_shown', { button_text: 'Plug into Codex', status: 'remote' });
  expect(sent()[0].properties).toMatchObject({ button_text: 'Plug into Codex', status: 'remote' });
});

it('covers these pages once each, and no others', () => {
  for (const pathname of ['/ai-api-3', '/ai2', '/ai3', '/ai4', '/ai-api-3/chat']) {
    at(pathname);
    trackPostHogPage(window.location.pathname);
    trackPostHogPage(window.location.pathname);
  }
  expect(sent().map(event => event.properties.$pathname)).toEqual([
    '/ai-api-3',
    '/ai2',
    '/ai3',
    '/ai4',
    '/ai-api-3/chat',
  ]);

  post.mockClear();
  for (const pathname of ['/signup/passkey', '/ai', '/ai-api-2', '/ai-api-30', '/savings']) {
    at(pathname);
    trackPostHogPage(window.location.pathname);
    trackPostHog('passkey_added');
  }
  expect(post).not.toHaveBeenCalled();
});

it('sends how they log in and pay, without the email or the address', () => {
  at('/ai-api-3/account');
  trackPostHog('ai_key_logged_in', { new_account: true, email: 'maya@example.com' });
  at('/ai-api-3/dashboard');
  trackPostHog('ai_key_crypto_address_shown', {
    chain: 'BASE',
    symbol: 'USDC',
    amount_usd: 25,
    address: '0x1',
  });
  trackPostHog('ai_key_ready', { method: 'crypto', added_usd: 24.9 });
  expect(sent().map(event => event.properties)).toMatchObject([
    { new_account: true },
    { chain: 'BASE', symbol: 'USDC', amount_usd: 25 },
    { method: 'crypto', added_usd: 24.9 },
  ]);
  expect(JSON.stringify(sent())).not.toMatch(/maya|0x1/);
});

it('takes the page from the router, which is ahead of the address', () => {
  at('/ai-api-3/dashboard');
  trackPostHogPage('/ai-api-3/dashboard');
  trackPostHogPage('/ai-api-3/account');
  at('/ai-api-3/account');
  trackPostHogPage('/ai-api-3/keys');
  expect(sent().map(event => event.properties.$pathname)).toEqual([
    '/ai-api-3/dashboard',
    '/ai-api-3/account',
    '/ai-api-3/keys',
  ]);
});

it('keeps a visit together, and starts another after half an hour', () => {
  at('/ai-api-3');
  trackPostHog('a');
  now += 29 * 60_000;
  trackPostHog('b');
  now += 31 * 60_000;
  trackPostHog('c');
  const [a, b, c] = sent();
  expect(a.properties.$session_id).toMatch(
    /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
  );
  // PostHog reads the time from it, and leaves the session out if it is later.
  const time = parseInt(a.properties.$session_id.replace('-', '').slice(0, 12), 16);
  expect(time).toBe(Date.parse(a.timestamp));
  expect(b.properties.$session_id).toBe(a.properties.$session_id);
  expect(c.properties.$session_id).not.toBe(a.properties.$session_id);
  expect(new Set([a, b, c].map(event => event.distinct_id)).size).toBe(1);
});

it('ties a browser to its account once, and never two accounts together', () => {
  at('/ai-api-3/account');
  trackPostHog('a');
  identifyPostHog('maya');
  identifyPostHog('maya');
  trackPostHog('b');
  identifyPostHog('omar');
  const [a, maya, b, omar] = sent();
  expect(sent()).toHaveLength(4);
  expect(maya).toMatchObject({ event: '$identify', distinct_id: 'maya' });
  expect(maya.properties).toMatchObject({
    $anon_distinct_id: a.distinct_id,
    $session_id: a.properties.$session_id,
    $process_person_profile: true,
  });
  expect(b.distinct_id).toBe('maya');
  expect(omar.distinct_id).toBe('omar');
  expect(omar.properties.$anon_distinct_id).toBeUndefined();
  expect(omar.properties.$session_id).not.toBe(b.properties.$session_id);
});

it('stays off without a token, in development and for bots, and never throws', () => {
  at('/ai-api-3');
  mockConfig.EXPO_PUBLIC_POSTHOG_KEY = '';
  trackPostHog('a');
  mockConfig.EXPO_PUBLIC_POSTHOG_KEY = 'phc_test';
  globals.__DEV__ = true;
  trackPostHog('a');
  globals.__DEV__ = false;
  globals.navigator.userAgent = 'Googlebot/2.1';
  trackPostHog('a');
  expect(post).not.toHaveBeenCalled();

  globals.navigator.userAgent = 'Mozilla/5.0';
  globals.window.localStorage.setItem = () => {
    throw new Error('blocked');
  };
  trackPostHog('a');
  trackPostHog('b');
  expect(sent()[0].distinct_id).toBe(sent()[1].distinct_id);
  post.mockImplementation(() => {
    throw new Error('blocked');
  });
  expect(() => trackPostHog('a')).not.toThrow();
});

it('goes by the account when storage stops taking writes', () => {
  at('/ai-api-3/account');
  trackPostHog('email_submitted');
  const { setItem } = window.localStorage;
  window.localStorage.setItem = () => {
    throw new Error('full');
  };
  identifyPostHog('user-9');
  trackPostHog('ai_key_ready');
  expect(sent().map(event => event.distinct_id)).toEqual([expect.any(String), 'user-9', 'user-9']);
  expect(sent()[0].distinct_id).not.toBe('user-9');
  window.localStorage.setItem = setItem;
  trackPostHog('ai_key_ready');
  expect(JSON.parse(store['solid.posthog']).id).toBe('user-9');
});

it('forgets an account that signs out, on any page, and no one else', () => {
  at('/ai-api-3');
  trackPostHog('ai_api_get_key_pressed');
  resetPostHog();
  trackPostHog('ai_api_get_key_pressed');
  expect(sent()[1].distinct_id).toBe(sent()[0].distinct_id);

  identifyPostHog('user-9');
  at('/settings');
  resetPostHog();
  at('/ai-api-3');
  trackPostHog('ai_api_get_key_pressed');
  const last = sent().at(-1);
  expect(last.distinct_id).not.toBe('user-9');
  expect(last.properties.$process_person_profile).toBe(false);
  expect(last.properties.$session_id).not.toBe(sent()[0].properties.$session_id);
});

it('does not bring back an account that signed out in another tab', () => {
  at('/ai-api-3/dashboard');
  identifyPostHog('user-9');
  trackPostHog('a');
  // The other tab's `resetPostHog`.
  delete store['solid.posthog'];
  trackPostHog('b');
  expect(sent().at(-2).distinct_id).toBe('user-9');
  expect(sent().at(-1).distinct_id).not.toBe('user-9');
  expect(sent().at(-1).properties.$process_person_profile).toBe(false);
  expect(store['solid.posthog']).not.toContain('user-9');
});

it('remembers a login from a page that is not tracked, and sends it from one that is', () => {
  at('/ai-api-3');
  trackPostHog('a');
  const [{ distinct_id: anonymous }] = sent();
  at('/onboarding');
  identifyPostHog('user-9');
  identifyPostHog('user-9');
  expect(post).toHaveBeenCalledTimes(1);

  trackPostHogPage('/ai-api-3/dashboard');
  at('/ai-api-3/dashboard');
  trackPostHog('b');
  const [, identify, page, b] = sent();
  expect(sent()).toHaveLength(4);
  expect(identify).toMatchObject({ event: '$identify', distinct_id: 'user-9' });
  expect(identify.properties).toMatchObject({
    $anon_distinct_id: anonymous,
    $pathname: '/ai-api-3/dashboard',
  });
  expect([page.distinct_id, b.distinct_id]).toEqual(['user-9', 'user-9']);
});

it('drops a login that signed out before it was sent', () => {
  at('/onboarding');
  identifyPostHog('user-9');
  resetPostHog();
  at('/ai-api-3');
  trackPostHog('a');
  expect(sent()).toHaveLength(1);
  expect(sent()[0].distinct_id).not.toBe('user-9');
});
