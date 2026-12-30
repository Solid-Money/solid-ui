import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import AiApi3Account from '@/app/ai-api-3/account';
import { getBrowserAiKey, setBrowserAiKey } from '@/lib/aiKeyBrowser';
import {
  captureAiKeyLinkFromAddressBar,
  forgetAiLoginToken,
  getAiLoginToken,
} from '@/lib/aiKeyLink';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

/** `/ai-api-3/account`: an email, the link sent to it, and the one way on from there. */
const mockRouter = { push: jest.fn(), replace: jest.fn() };
jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
  Redirect: 'Redirect',
  Link: 'Link',
}));
jest.mock('expo-router/head', () => () => null);
jest.mock('expo-image', () => ({ Image: 'Image' }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => String(name) }));
jest.mock('@/lib/config', () => ({ EXPO_PUBLIC_FLASH_API_BASE_URL: 'https://api.test' }));
jest.mock('@/lib/aiApiCredits', () => ({ CAN_BUY_AI_API_CREDITS: true }));
jest.mock('@/lib/aiApiAttribution', () => ({ campaignForAiKey: () => ({ utmSource: 'ad' }) }));
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
jest.mock('@/lib/assets', () => ({ getAsset: () => 1 }));
jest.mock('@/lib/utils', () => ({
  cn: (...classes: unknown[]) => classes.filter(Boolean).join(' '),
}));
jest.mock('@/hooks/useDimension', () => ({ useDimension: () => ({ isDesktop: true }) }));
jest.mock('@/components/AiApi/AiApiPrimitives', () => ({}));
jest.mock('@/components/AiApi/workspace/AiWorkspaceParts', () => ({
  webLink: (href: string) => ({ href }),
}));
jest.mock('@/components/AiApi/keyFirst/AiKeyAccountLayout', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createElement, Fragment } = require('react');
  return {
    __esModule: true,
    default: ({ step, name, children }: any) =>
      createElement(Fragment, null, `[${step}:${name}]`, children),
    AiKeyBadge: ({ children }: any) => children,
    AiKeyTitle: ({ title, children }: any) => createElement(Fragment, null, `${title} `, children),
  };
});
jest.mock('@/components/Card/NewCardDetails/SpendMode/CardBottomSheet', () => () => null);
jest.mock('@/components/Card/NewCardDetails/SpendMode/SheetTextInput', () => 'TextInput');
jest.mock('@/components/Support/ReplayMask', () => 'ReplayMask');
jest.mock('@/components/ui/checkbox', () => ({ Checkbox: 'Checkbox' }));
jest.mock('@/components/ui/text', () => ({ Text: 'Text' }));

const TOKEN = 'a_-'.repeat(14) + 'b';
const ACCOUNT_KEY = 'sk_solid_ai_account';
const GUEST_KEY = 'sk_solid_ai_guest';
const EMAIL = 'maya@gmail.com';
const overview = {
  balanceUsd: 0,
  minimumUsd: 0.01,
  purchasedUsd: 0,
  email: EMAIL as string | null,
  loggedIn: true as boolean | undefined,
  paused: false,
  key: { last4: '9xK4', createdAt: '2026-12-29T00:00:00Z', lastUsedAt: null, firstUsedAt: null },
  month: { key: '2026-12', spentUsd: 0, requests: 0 },
  daily: [],
  topModels: [],
};
const GUEST = { ...overview, email: null, loggedIn: false };

const globals = globalThis as unknown as { window?: any; fetch: any };
const previous = { window: globals.window, fetch: globals.fetch };
const mockFetch = jest.fn();
let overviews: Record<string, () => Response>;
let routes: Record<string, () => Response>;
let client: QueryClient;
let tree: any;

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const storageOf = () => {
  const kept: Record<string, string> = {};
  return {
    setItem: (key: string, value: string) => void (kept[key] = value),
    getItem: (key: string) => kept[key] ?? null,
    removeItem: (key: string) => void delete kept[key],
  };
};
const settle = () => act(async () => void (await new Promise(done => setTimeout(done, 25))));
const open = async () => {
  await act(async () => {
    tree = create(
      <QueryClientProvider client={client}>
        <AiApi3Account />
      </QueryClientProvider>,
    );
  });
  await settle();
};
const followLink = () => {
  globals.window.location = { ...globals.window.location, hash: `#login=${TOKEN}` };
  captureAiKeyLinkFromAddressBar();
};
const textOf = (node: any): string =>
  node.children.map((c: any) => (typeof c === 'string' ? c : textOf(c))).join('');
const page = () => textOf(tree.root);
const redirects = () => tree.root.findAll((n: any) => n.type === 'Redirect');
const press = async (label: string) => {
  const [found] = tree.root.findAll(
    (n: any) => typeof n.props.onPress === 'function' && textOf(n) === label,
  );
  if (!found) throw new Error(`Nothing to press: ${label}`);
  await act(async () => found.props.onPress());
  await settle();
};
const enter = (email: string) =>
  act(async () =>
    tree.root.findAll((n: any) => n.type === 'TextInput')[0].props.onChangeText(email),
  );
const bodies = (path: string) =>
  mockFetch.mock.calls
    .filter(([url]) => url.endsWith(path))
    .map(([, { body }]) => JSON.parse(body));

beforeEach(() => {
  jest.clearAllMocks();
  client = new QueryClient({
    defaultOptions: { queries: { retryDelay: 0 }, mutations: { gcTime: Infinity } },
  });
  overviews = { [ACCOUNT_KEY]: () => reply(overview), [GUEST_KEY]: () => reply(GUEST) };
  routes = {
    '/login-link': () => reply({ sent: true, resendInSeconds: 60 }, 202),
    '/login': () => reply({ secret: ACCOUNT_KEY, email: EMAIL, isNew: true }),
    '/existing-key': () => reply({ added: true }),
  };
  mockFetch.mockImplementation(async (url: string, { headers }: any) => {
    const path = url.replace('https://api.test/accounts/v1/ai-api/guest', '');
    const route =
      path === '/overview' ? overviews[headers.Authorization.replace('Bearer ', '')] : routes[path];
    if (!route) throw new Error(`Unexpected request: ${url}`);
    return route();
  });
  globals.fetch = mockFetch;
  globals.window = {
    location: { pathname: '/ai-api-3/account', search: '', hash: '' },
    history: { state: null, replaceState: jest.fn() },
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    localStorage: storageOf(),
    sessionStorage: storageOf(),
  };
});
afterEach(async () => {
  await act(async () => tree?.unmount());
  client.clear();
  forgetAiLoginToken();
  setBrowserAiKey(null);
  Object.assign(globals, previous);
});

it('asks for an email, sends a link, and says where to open it', async () => {
  await open();
  expect(page()).toContain('[1:email]');
  await enter('not an email');
  await press('Email me a link');
  expect(page()).toContain('Enter a valid email address.');
  expect(bodies('/login-link')).toEqual([]);

  await enter(` ${EMAIL} `);
  await press('Email me a link');
  expect(bodies('/login-link')).toEqual([
    { email: EMAIL, marketingConsent: false, utmSource: 'ad' },
  ]);
  expect(page()).toContain('[1:sent]');
  expect(page()).toContain(`We sent a link to ${EMAIL}`);
  expect(page()).toContain('Open Gmail');
  // Not before the backend would send another.
  expect(page()).toMatch(/Send a new link in \d+s/);
  expect(redirects()).toHaveLength(0);
});

it('still waits for the link after a reload, and lets the email be changed', async () => {
  await open();
  await enter(EMAIL);
  await press('Email me a link');
  await act(async () => tree.unmount());
  await open();
  expect(page()).toContain('[1:sent]');
  await press('Change it');
  expect(page()).toContain('[1:email]');
  await act(async () => tree.unmount());
  await open();
  expect(page()).toContain('[1:email]');
});

it('says why a link was not sent, and stays', async () => {
  routes['/login-link'] = () => reply({ message: 'Use another email address' }, 400);
  await open();
  await enter(EMAIL);
  await press('Email me a link');
  expect(page()).toContain('[1:email]');
  expect(page()).toContain('Use another email address');
});

it('opens the account from the link, with one redirect to its key', async () => {
  followLink();
  expect(globals.window.history.replaceState).toHaveBeenCalledWith(null, '', '/ai-api-3/account');
  await open();
  expect(bodies('/login')).toEqual([{ token: TOKEN }]);
  expect(getBrowserAiKey()).toBe(ACCOUNT_KEY);
  expect(getAiLoginToken()).toBeNull();
  expect(redirects().map((n: any) => n.props.href)).toEqual(['/ai-api-3/dashboard']);
  expect(mockRouter.push).not.toHaveBeenCalled();
  expect(mockRouter.replace).not.toHaveBeenCalled();
});

it('follows when the link is opened in another tab', async () => {
  await open();
  await enter(EMAIL);
  await press('Email me a link');
  await act(async () => setBrowserAiKey(ACCOUNT_KEY));
  await settle();
  expect(redirects()).toHaveLength(1);
});

it('puts the key this browser made before into a new account', async () => {
  routes['/existing-key'] = () => {
    overviews[GUEST_KEY] = () => reply(overview);
    return reply({ added: true });
  };
  setBrowserAiKey(GUEST_KEY);
  followLink();
  await open();
  expect(bodies('/existing-key')).toEqual([{ key: GUEST_KEY }]);
  expect(getBrowserAiKey()).toBe(GUEST_KEY);
  expect(redirects()).toHaveLength(1);
});

it.each([
  [
    'the account is not new',
    () => reply({ secret: ACCOUNT_KEY, email: EMAIL, isNew: false }),
    GUEST,
  ],
  ['another email paid for it', undefined, { ...GUEST, email: 'someone@else.com' }],
  ['it is another account’s', undefined, { ...overview, email: 'someone@else.com' }],
])('leaves an earlier key alone when %s', async (_, login, before) => {
  if (login) routes['/login'] = login;
  overviews[GUEST_KEY] = () => reply(before);
  setBrowserAiKey(GUEST_KEY);
  followLink();
  await open();
  expect(bodies('/existing-key')).toEqual([]);
  expect(getBrowserAiKey()).toBe(ACCOUNT_KEY);
});

it('offers a new link when the old one has expired', async () => {
  routes['/login'] = () => reply({ code: 'AI_LINK_EXPIRED', email: EMAIL }, 410);
  followLink();
  await open();
  expect(page()).toContain('[1:expired]');
  await press('Send a new link');
  expect(bodies('/login-link')).toEqual([{ email: EMAIL, utmSource: 'ad' }]);
  expect(page()).toContain('[1:sent]');
});

it('goes on from an expired link when the browser is in that account already', async () => {
  routes['/login'] = () => reply({ code: 'AI_LINK_EXPIRED', email: EMAIL }, 410);
  setBrowserAiKey(ACCOUNT_KEY);
  followLink();
  await open();
  expect(redirects()).toHaveLength(1);
});

it('keeps the link when it could not be opened, to try again', async () => {
  routes['/login'] = () => reply({}, 503);
  followLink();
  await open();
  expect(page()).toContain('[1:failed]');
  expect(getAiLoginToken()).toBe(TOKEN);
  routes['/login'] = () => reply({ secret: ACCOUNT_KEY, email: EMAIL, isNew: true });
  await press('Try again');
  expect(redirects()).toHaveLength(1);
});

it('asks a key from before accounts for an email, and lets a paid one be', async () => {
  setBrowserAiKey(GUEST_KEY);
  await open();
  expect(page()).toContain('[1:email]');
  await act(async () => tree.unmount());

  client.clear();
  overviews[GUEST_KEY] = () => reply({ ...GUEST, email: EMAIL });
  await open();
  expect(redirects()).toHaveLength(1);
});
