import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import AiWorkspace from '@/components/AiApi/workspace/AiWorkspace';
import AiWorkspaceChat from '@/components/AiApi/workspace/AiWorkspaceChat';
import AiWorkspaceKeys from '@/components/AiApi/workspace/AiWorkspaceKeys';
import AiWorkspaceOverview from '@/components/AiApi/workspace/AiWorkspaceOverview';
import AiWorkspaceUsage from '@/components/AiApi/workspace/AiWorkspaceUsage';
import { clearAiChats, getAiChats, saveAiChat } from '@/lib/aiChat';
import { getBrowserAiKey, setBrowserAiKey, watchAiKeyDeposits } from '@/lib/aiKeyBrowser';
import { track } from '@/lib/analytics';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

/** What opens behind "Get API key", down to the requests each page sends. */
let mockParams: Record<string, string> = {};
const mockRouter = { replace: jest.fn(), push: jest.fn(), setParams: jest.fn() };
jest.mock('expo-router', () => ({
  Redirect: 'Redirect',
  get router() {
    return mockRouter;
  },
  useLocalSearchParams: () => mockParams,
}));
jest.mock('expo-router/head', () => () => null);
jest.mock('expo-image', () => ({ Image: 'Image' }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock('react-native-qrcode-svg', () => 'QRCode');
jest.mock('react-native-reanimated', () => {
  const entering = { duration: () => entering };
  return {
    __esModule: true,
    default: { View: 'AnimatedView' },
    FadeIn: entering,
    FadeInDown: entering,
    FadeInLeft: entering,
    FadeInRight: entering,
    SlideInLeft: entering,
  };
});
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'SafeAreaView' }));
jest.mock('@/lib/config', () => ({ EXPO_PUBLIC_FLASH_API_BASE_URL: 'https://api.test' }));
jest.mock('@/lib/api/ai-api', () => ({
  aiApiBaseUrl: () => 'https://ai.test',
  aiApiSetupModel: () => 'm',
  fetchAiApiPricing: async () => ({
    models: [mockModel, { ...mockModel, id: 'n', name: 'Model N' }],
  }),
}));
jest.mock('@/lib/aiApiCredits', () => ({ CAN_BUY_AI_API_CREDITS: true }));
jest.mock('@/lib/assets', () => ({ getAsset: () => 1 }));
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
jest.mock('@/lib/gtm', () => ({ pushApiKeyCreated: jest.fn() }));
jest.mock('@/lib/aiApiAttribution', () => ({ campaignForAiKey: () => ({}) }));
jest.mock('@/lib/utils', () => ({
  cn: (...classes: unknown[]) => classes.filter(Boolean).join(' '),
}));
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => String(name) }));
jest.mock('@/components/Card/NewCardDetails/SpendMode/CardBottomSheet', () => ({
  __esModule: true,
  default: ({ children, isOpen }: any) =>
    isOpen ? children({ session: 1, topPadding: 0, presentation: 'sheet' }) : null,
}));
jest.mock('@/components/Card/NewCardDetails/SpendMode/SheetTextInput', () => 'TextInput');
jest.mock('@/components/Support/ReplayMask', () => 'ReplayMask');
jest.mock('@/components/Insights/SpendingBars', () => ({ DailyBars: 'DailyBars' }));
jest.mock('@/components/ui/text', () => ({ Text: 'Text' }));
jest.mock('@/hooks/useDimension', () => ({ useDimension: () => ({ isDesktop: true }) }));
jest.mock('@/hooks/useCashAppDepositAvailability', () => ({
  useCashAppDepositAvailability: () => ({ isAvailable: false, countryCode: null }),
}));
jest.mock('@/lib/api', () => ({ fetchTokenPricesBySymbol: async () => ({}) }));
// Tested with the popup itself, in AiTopUp.test.tsx.
let mockSolidReturn: { amountUsd: number } | null = null;
jest.mock('@/components/AiApi/keyFirst/topUp/PayFromSolid', () => ({
  __esModule: true,
  default: () => 'Pay from Solid',
  forgetSolidLogin: () => undefined,
  solidLoginReturn: () => mockSolidReturn,
  useSolidUsdc: () => ({ signedIn: false, balance: undefined }),
}));
jest.mock('@/components/AiApi/AiApiModelLogo', () => 'AiApiModelLogo');
jest.mock('@/components/AiApi/AiApiSetupGuide', () => 'AiApiSetupGuide');
jest.mock('@/components/AiApi/workspace/AiChatMarkdown', () => ({
  __esModule: true,
  default: ({ value }: { value: string }) => value,
}));
jest.mock('@/components/AiApi/AiApiPrimitives', () => ({
  AiApiBanner: ({ title, body, actionLabel, onAction }: any) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { createElement: element, Fragment } = require('react');
    return element(
      Fragment,
      null,
      `${title} ${body}`,
      actionLabel && element('Button', { onPress: onAction }, actionLabel),
    );
  },
  AiApiChip: ({ label }: { label: string }) => label,
  AiApiCopyField: ({ value, display = value }: { value: string; display?: string }) => display,
  AiApiCopyPill: 'AiApiCopyPill',
}));

const SECRET = 'sk_solid_ai_7Hq2vN9xK4';
const mockModel = {
  id: 'm',
  name: 'Model M',
  provider: null,
  logoUrl: null,
  inputUsdPerMTok: 2,
  outputUsdPerMTok: 10,
  officialInputUsdPerMTok: null,
  officialOutputUsdPerMTok: null,
};
const EMAIL = 'maya@gmail.com';
const overview = {
  balanceUsd: 0,
  minimumUsd: 0.01,
  purchasedUsd: 0,
  email: EMAIL as string | null,
  loggedIn: true,
  paused: false,
  key: { last4: '9xK4', createdAt: '2026-12-29T00:00:00Z', lastUsedAt: null, firstUsedAt: null },
  month: { key: '2026-12', spentUsd: 0, requests: 0 },
  daily: [],
  topModels: [],
};
const main = {
  id: 'k1',
  name: 'API key',
  last4: '9xK4',
  main: true,
  monthlyLimitUsd: null,
  spentThisMonthUsd: 0,
  totalSpentUsd: 0,
  status: 'active',
  createdAt: '2026-12-29T00:00:00Z',
};

/** A key from before one had to log in. */
const GUEST = { ...overview, email: null, loggedIn: false };
const deposit = {
  id: 'd1',
  state: 'confirming',
  networkName: 'Base',
  symbol: 'USDC',
  amount: '10.00',
  addedUsd: null as number | null,
  createdAt: '2026-12-30T00:00:00Z',
};

const globals = globalThis as unknown as { window?: any; fetch: any };
const previous = { window: globals.window, fetch: globals.fetch };
const mockFetch = jest.fn();
let routes: Record<string, () => Response>;
let storage: Record<string, string>;
let client: QueryClient;
let tree: any;

const reply = (body: unknown, status = 200) =>
  new Response(status === 204 ? null : JSON.stringify(body), { status });
const settle = () => act(async () => void (await new Promise(done => setTimeout(done, 25))));
const refetch = async () => {
  await act(async () => void (await client.refetchQueries()));
  await settle();
};
const textOf = (node: any): string =>
  node.children.map((c: any) => (typeof c === 'string' ? c : textOf(c))).join('');
const page = () => textOf(tree.root);
const find = (label: string) =>
  tree.root.findAll(
    (n: any) =>
      typeof n.props.onPress === 'function' &&
      (n.props.accessibilityLabel === label || n.props.label === label || textOf(n) === label),
  );
const press = async (label: string) => {
  const matches = find(label);
  if (!matches.length) throw new Error(`Nothing to press: ${label}`);
  await act(async () => matches.at(-1).props.onPress());
  await settle();
};
const type = (label: string, text: string) =>
  act(async () =>
    tree.root
      .findAll((n: any) => n.props.accessibilityLabel === label && n.props.onChangeText)[0]
      .props.onChangeText(text),
  );
const requests = (method: string, url: string) =>
  mockFetch.mock.calls.filter(
    ([to, options]) => to.endsWith(url) && (options?.method ?? 'GET') === method,
  );

const Chat = () => {
  const [chatId, setChatId] = React.useState<string | null>(null);
  return (
    <AiWorkspace page="chat" chatId={chatId} onChat={setChatId}>
      {(context, notices) => (
        <AiWorkspaceChat {...{ context, notices, chatId }} onChat={setChatId} />
      )}
    </AiWorkspace>
  );
};
const open = async (element: React.ReactElement) => {
  await act(async () => {
    tree = create(<QueryClientProvider client={client}>{element}</QueryClientProvider>);
  });
  await settle();
};
const openOverview = () =>
  open(
    <AiWorkspace page="overview">
      {(context, notices) => <AiWorkspaceOverview {...{ context, notices }} />}
    </AiWorkspace>,
  );

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockSolidReturn = null;
  storage = {};
  client = new QueryClient({
    defaultOptions: { queries: { retryDelay: 0 }, mutations: { gcTime: Infinity } },
  });
  routes = {
    'GET /ai-api/guest/offer': () => reply({ available: true, optionsUsd: [10, 25] }),
    'GET /ai-api/guest/overview': () => reply(overview),
    'GET /ai-api/guest/older-keys': () => reply({ keys: [] }),
    'GET /ai-api/guest/keys': () => reply({ keys: [main], maxKeys: 3, maxMonthlyLimitUsd: 1000 }),
  };
  mockFetch.mockImplementation(async (url: string, options?: { method?: string }) => {
    const to = String(url)
      .replace(/^.*\/accounts\/v1/, '')
      .split('?')[0];
    const route = routes[`${options?.method ?? 'GET'} ${to}`];
    if (!route) throw new Error(`Unexpected request: ${options?.method} ${url}`);
    return route();
  });
  globals.fetch = mockFetch;
  globals.window = {
    location: { assign: jest.fn(), replace: jest.fn(), origin: 'https://app.test' },
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    localStorage: {
      setItem: (key: string, value: string) => void (storage[key] = value),
      getItem: (key: string) => storage[key] ?? null,
      removeItem: (key: string) => void delete storage[key],
    },
  };
  setBrowserAiKey(SECRET);
});
afterEach(async () => {
  await act(async () => tree?.unmount());
  client.clear();
  clearAiChats();
  setBrowserAiKey(null);
  Object.assign(globals, previous);
});

it('sends a browser without a key back to the landing page', async () => {
  setBrowserAiKey(null);
  await openOverview();
  // Loaded, not routed to: the app has no such page.
  expect(globals.window.location.replace.mock.calls).toEqual([['/ai3']]);
  expect(tree.root.findAllByType('Redirect')).toHaveLength(0);
  expect(requests('GET', '/overview')).toHaveLength(0);
});

it('links the logo and the prices to the landing page', async () => {
  await openOverview();
  const hrefs = tree.root
    .findAll((n: any) => typeof n.props.href === 'string')
    .map((n: any) => n.props.href);
  expect(hrefs).toEqual(expect.arrayContaining(['/ai3', '/ai3#models']));
  expect(hrefs.filter((href: string) => href.startsWith('/ai-api-3'))).toEqual([]);
  expect(globals.window.location.replace).not.toHaveBeenCalled();
});

it('hides the key until asked, and asks for a top-up while there is nothing', async () => {
  await openOverview();
  expect(page()).toContain('Top up to switch your key on');
  expect(page()).toContain(EMAIL);
  expect(page()).toContain('Solid account');
  expect(page()).not.toContain(SECRET);
  // Shown the way the key list shows it.
  expect(page()).toContain('sk_solid_ai_…9xK4');
  // Paid for before it is connected: it doesn't work until then.
  expect(page().indexOf('Top up to switch')).toBeLessThan(page().indexOf('Choose your app'));
  await press('Show your API key');
  expect(page()).toContain(SECRET);
  await press('Hide your API key');
  await press('Cline guide');
  expect(page()).toContain('OpenAI Compatible');
  expect(page()).toContain('https://ai.test/v1');
  expect(page()).not.toContain(SECRET);
});

it('renames the guide when another app is picked in it', async () => {
  await openOverview();
  await press('Claude Code guide');
  expect(page()).toContain('Connect Claude Code');
  const guide = tree.root.findByType('AiApiSetupGuide');
  await act(async () => guide.props.onAgent('codex'));
  expect(page()).toContain('Connect Codex');
  expect(page()).not.toContain('Connect Claude Code');
});

it('waits for the payment, and shows only what this one added', async () => {
  mockParams = { credits: 'success' };
  storage['solid-ai-key-top-up'] = JSON.stringify({ purchasedUsd: 10, amountUsd: 25 });
  routes['GET /ai-api/guest/overview'] = () =>
    reply({ ...overview, purchasedUsd: 10, balanceUsd: 0.2 });
  await openOverview();
  expect(page()).toContain('Confirming your payment');
  // Not told to pay again for what was just paid.
  expect(page()).not.toContain('Your keys stopped');

  routes['GET /ai-api/guest/overview'] = () =>
    reply({ ...overview, purchasedUsd: 85, balanceUsd: 78 });
  await refetch();
  expect(page()).toContain('$25.00 added');
  expect(page()).toContain('Your key is on');
  expect(page()).toContain(`We sent your receipt to ${EMAIL}.`);
  expect(storage['solid-ai-key-top-up']).toBeUndefined();
});

it('says what was paid and what was given on top', async () => {
  mockParams = { credits: 'success' };
  storage['solid-ai-key-top-up'] = JSON.stringify({ purchasedUsd: 0, amountUsd: 25, bonusUsd: 0 });
  routes['GET /ai-api/guest/overview'] = () =>
    reply({
      ...{ ...overview, purchasedUsd: 25, balanceUsd: 30 },
      ...{ bonusUsd: 5, firstTopUpBonus: null },
    });
  await openOverview();
  expect(page()).toContain('$30.00 added');
  expect(page()).toContain('$25.00 paid + $5.00 first top-up bonus');
});

it('does not take an earlier bonus for this payment’s', async () => {
  mockParams = { credits: 'success' };
  storage['solid-ai-key-top-up'] = JSON.stringify({ purchasedUsd: 25, amountUsd: 10, bonusUsd: 5 });
  routes['GET /ai-api/guest/overview'] = () =>
    reply({ ...overview, purchasedUsd: 35, balanceUsd: 40, bonusUsd: 5 });
  await openOverview();
  expect(page()).toContain('$10.00 added');
  expect(page()).not.toContain('first top-up bonus');
});

it('does not take the bonus of a payment from another device for this one’s', async () => {
  mockParams = { credits: 'success' };
  storage['solid-ai-key-top-up'] = JSON.stringify({ purchasedUsd: 0, amountUsd: 10, bonusUsd: 0 });
  routes['GET /ai-api/guest/overview'] = () =>
    reply({ ...overview, purchasedUsd: 25, balanceUsd: 30, bonusUsd: 5 });
  await openOverview();
  expect(page()).toContain('$10.00 added');
  expect(page()).not.toContain('first top-up bonus');
});

it('offers the bonus while it can be had', async () => {
  routes['GET /ai-api/guest/overview'] = () =>
    reply({ ...overview, firstTopUpBonus: { bonusUsd: 5, minimumUsd: 25 } });
  await openOverview();
  expect(page()).toContain(
    'Start at $10. Get $5 in extra API credit on your first top-up of $25 or more.',
  );
});

it('still sees the payment land on another page, but never on another key', async () => {
  mockParams = { credits: 'success' };
  storage['solid-ai-key-top-up'] = JSON.stringify({ purchasedUsd: 0, amountUsd: 10 });
  await openOverview();
  await act(async () => tree.unmount());
  mockParams = {};
  await openOverview();
  expect(page()).toContain('Confirming your payment');

  const paid = () => reply({ ...overview, purchasedUsd: 20, balanceUsd: 20 });
  routes['GET /ai-api/guest/overview'] = paid;
  await act(async () => setBrowserAiKey('sk_solid_ai_other'));
  await settle();
  expect(page()).not.toContain('added');
  await act(async () => setBrowserAiKey(SECRET));
  await refetch();
  expect(page()).toContain('$10.00 added');
});

it('says when the key was replaced, instead of waiting for the payment', async () => {
  // Its own key: a payment that never lands is remembered for the next test too.
  setBrowserAiKey('sk_solid_ai_replaced');
  mockParams = { credits: 'success' };
  storage['solid-ai-key-top-up'] = JSON.stringify({ purchasedUsd: 0, amountUsd: 10 });
  routes['GET /ai-api/guest/overview'] = () => reply({ message: 'not valid' }, 401);
  await openOverview();
  expect(page()).toContain('This key no longer works');
  await press('Use another key');
  expect(page()).toContain('Lost your key?');
  await press('Log in with your email');
  expect(mockRouter.push).toHaveBeenCalledWith('/ai-api-3/account');
});

it('opens the popup from a link that asks for it, once', async () => {
  mockParams = { topUp: '1' };
  await openOverview();
  expect(page()).toContain('Continue to Stripe · $10');
  expect(mockRouter.setParams).toHaveBeenCalledWith({ topUp: undefined });
});

it('starts the popup over when another tab goes to another account', async () => {
  await openOverview();
  await press('Top up');
  await press('$25');
  expect(page()).toContain('Continue to Stripe · $25');
  await act(async () => setBrowserAiKey('sk_solid_ai_other'));
  await settle();
  expect(page()).toContain('Continue to Stripe · $10');
});

it('is back in the popup after logging in to Solid', async () => {
  mockSolidReturn = { amountUsd: 25 };
  await openOverview();
  expect(page()).toContain('Pay from Solid');
});

describe('a key from before one had to log in', () => {
  it('has to log in before paying, and only then', async () => {
    routes['GET /ai-api/guest/overview'] = () => reply(GUEST);
    mockParams = { topUp: '1' };
    await openOverview();
    expect(mockRouter.push.mock.calls).toEqual([['/ai-api-3/account']]);
    expect(page()).not.toContain('Continue to Stripe');
    await press('Top up');
    expect(track).toHaveBeenCalledWith('ai_key_top_up_pressed', {
      needs_account: true,
      source: 'overview',
    });
    expect(mockRouter.push).toHaveBeenCalledTimes(2);
    expect(page()).not.toContain('Continue to Stripe');

    await press('Your account');
    expect(page()).toContain('You’re a guest');
    await press('Log in with your email');
    expect(mockRouter.push).toHaveBeenCalledTimes(3);
  });

  it.each([
    ['one paid for by card', { ...GUEST, email: EMAIL }],
    ['one of a backend without log-in links', { ...GUEST, loggedIn: undefined }],
  ])('lets %s pay as it is', async (_, body) => {
    routes['GET /ai-api/guest/overview'] = () => reply(body);
    await openOverview();
    await press('Top up');
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(page()).toContain('Continue to Stripe · $10');
  });
});

it('logs out from the menu, leaving by one redirect', async () => {
  await openOverview();
  await press('Your account');
  expect(page()).toContain('Add a key you already have');
  await press('Log out');
  expect(getBrowserAiKey()).toBe(SECRET);
  await press('Log out');
  expect(getBrowserAiKey()).toBeNull();
  expect(globals.window.location.replace.mock.calls).toEqual([['/ai3']]);
  expect(mockRouter.replace).not.toHaveBeenCalled();
  expect(mockRouter.push).not.toHaveBeenCalled();
});

it('offers the key bought with the email before it had an account', async () => {
  routes['GET /ai-api/guest/older-keys'] = () =>
    reply({
      keys: [
        { last4: 'aaaa', balanceUsd: 0 },
        { last4: 'bbbb', balanceUsd: 7.5 },
      ],
    });
  await openOverview();
  expect(page()).toContain('You already have a key');
  expect(page()).toContain('••••bbbb has $7.50');
  await press('Add key');
  expect(page()).toContain('Add a key you already have');

  // It can't be added once the account has a balance of its own.
  routes['GET /ai-api/guest/overview'] = () =>
    reply({ ...overview, purchasedUsd: 10, balanceUsd: 10 });
  await refetch();
  expect(page()).not.toContain('You already have a key');
});

it('follows a payment to the account’s address, on any page, until it is closed', async () => {
  routes['GET /ai-api/guest/crypto/deposits'] = () => reply({ deposits: [deposit] });
  await openOverview();
  // Nothing is asked for until a payment is awaited.
  expect(mockFetch.mock.calls.filter(([to]) => to.includes('/crypto/deposits'))).toEqual([]);
  expect(page()).not.toContain('Payment found');

  await act(async () => watchAiKeyDeposits());
  await settle();
  expect(page()).toContain('Payment found');
  expect(page()).toContain('We received your 10.00 USDC on Base.');

  routes['GET /ai-api/guest/overview'] = () =>
    reply({ ...overview, purchasedUsd: 9.98, balanceUsd: 9.98 });
  routes['GET /ai-api/guest/crypto/deposits'] = () =>
    reply({ deposits: [{ ...deposit, state: 'added', addedUsd: 9.98 }] });
  await refetch();
  expect(page()).toContain('$9.98 added');
  expect(page()).toContain('Your key is on');
  await press('Close');
  expect(page()).not.toContain('$9.98 added');
  await refetch();
  expect(page()).not.toContain('$9.98 added');
});

it('says what a crypto payment added with the bonus', async () => {
  routes['GET /ai-api/guest/crypto/deposits'] = () =>
    reply({ deposits: [{ ...deposit, state: 'added', addedUsd: 24.97, bonusUsd: 5 }] });
  watchAiKeyDeposits();
  await openOverview();
  expect(page()).toContain('$29.97 added');
  expect(page()).toContain('$24.97 paid + $5.00 first top-up bonus');
});

it.each([
  ['delayed', 'Your 10.00 USDC on Base is taking longer than usual'],
  ['returned', 'We couldn’t add your 10.00 USDC on Base'],
])('says when a payment is %s', async (state, text) => {
  routes['GET /ai-api/guest/crypto/deposits'] = () => reply({ deposits: [{ ...deposit, state }] });
  watchAiKeyDeposits();
  await openOverview();
  expect(page()).toContain(text);
});

it('says when the balance is used up, but not while a payment is on its way', async () => {
  routes['GET /ai-api/guest/overview'] = () => reply({ ...overview, purchasedUsd: 10 });
  routes['GET /ai-api/guest/crypto/deposits'] = () => reply({ deposits: [deposit] });
  await openOverview();
  expect(page()).toContain('Your keys stopped');
  expect(page()).toContain('Your balance is used up.');
  await act(async () => watchAiKeyDeposits());
  await settle();
  expect(page()).not.toContain('Your keys stopped');
});

it('makes a limited key and shows it once, and keeps the main key', async () => {
  const child = { ...main, id: 'k2', name: 'Side project', main: false, monthlyLimitUsd: 25 };
  routes['POST /ai-api/guest/keys'] = () => reply({ key: child, secret: 'sk_solid_ai_new' }, 201);
  routes['DELETE /ai-api/guest/keys/k2'] = () => reply(null, 204);
  await open(
    <AiWorkspace page="keys">
      {(context, notices) => <AiWorkspaceKeys {...{ context, notices }} />}
    </AiWorkspace>,
  );
  expect(page()).toContain('Needs balance');
  expect(find('Delete API key')).toHaveLength(0);

  await press('Create key');
  await type('Key name', ' Side project ');
  await press('Custom');
  await type('Monthly limit in dollars', '1.50');
  expect(page()).toContain('Enter whole dollars');
  await press('$25');
  await press('Create key');
  const [[, request]] = requests('POST', '/keys');
  expect(JSON.parse(request.body)).toEqual({ name: 'Side project', monthlyLimitUsd: 25 });
  expect(request.headers.Authorization).toBe(`Bearer ${SECRET}`);
  expect(page()).toContain('sk_solid_ai_new');

  routes['GET /ai-api/guest/keys'] = () =>
    reply({ keys: [main, child], maxKeys: 3, maxMonthlyLimitUsd: 1000 });
  await press('I’ve saved it');
  await refetch();
  expect(page()).not.toContain('sk_solid_ai_new');
  expect(page()).toContain('Spent / monthly limit');
  expect(page()).toContain('$0.00 / $25');
  await press('Delete Side project');
  await press('Delete key');
  expect(requests('DELETE', '/keys/k2')).toHaveLength(1);
});

it('lists payments and money taken back', async () => {
  routes['GET /ai-api/guest/payments'] = () =>
    reply({
      payments: [
        {
          id: 'r',
          type: 'refund',
          amountUsd: -4,
          createdAt: '2026-12-30T00:00:00Z',
          receiptId: null,
        },
        {
          id: 'p',
          type: 'top_up',
          amountUsd: 10,
          createdAt: '2026-12-29T00:00:00Z',
          receiptId: 'pi_1',
        },
        {
          id: 'c',
          type: 'top_up',
          amountUsd: 9.98,
          createdAt: '2026-12-28T00:00:00Z',
          receiptId: null,
          description: 'USDC on Base',
          url: 'https://basescan.org/tx/0x1',
        },
      ],
    });
  await open(
    <AiWorkspace page="usage">
      {(context, notices) => <AiWorkspaceUsage {...{ context, notices }} />}
    </AiWorkspace>,
  );
  expect(page()).toContain('−$4.00');
  expect(page()).toContain('+$10.00');
  expect(find('Receipt for $10.00').length).toBeGreaterThan(0);
  expect(page()).toContain('Top up · USDC on Base');
  const [receipt] = tree.root.findAll(
    (n: any) => n.props.accessibilityLabel === 'Receipt for $9.98',
  );
  expect(receipt.props.href).toBe('https://basescan.org/tx/0x1');
  expect(page()).not.toContain('Total added');
});

it('lists the bonus, and what it all came to', async () => {
  const row = { createdAt: '2026-12-30T00:00:00Z', receiptId: null };
  const payments = [
    { ...row, id: 'b', type: 'bonus', amountUsd: 5 },
    { ...row, id: 'p', type: 'top_up', amountUsd: 25 },
  ];
  routes['GET /ai-api/guest/payments'] = () => reply({ payments });
  await open(
    <AiWorkspace page="usage">
      {(context, notices) => <AiWorkspaceUsage {...{ context, notices }} />}
    </AiWorkspace>,
  );
  expect(page()).toContain('First top-up bonusAPI credit');
  expect(page()).toContain('+$5.00');
  expect(page()).toContain('Total added$30.00');

  payments.unshift({ ...row, id: 'b2', type: 'bonus', amountUsd: -5 });
  await refetch();
  expect(page()).toContain('First top-up bonus taken back');
});

describe('chat', () => {
  const answered = () =>
    new Response(
      [
        { choices: [{ delta: { content: 'Double the delay.' } }] },
        { choices: [{ delta: {}, finish_reason: 'stop' }] },
        { choices: [], usage: { prompt_tokens: 100, completion_tokens: 400 } },
      ]
        .map(body => `data: ${JSON.stringify(body)}\n\n`)
        .join('') + 'data: [DONE]\n\n',
    );
  const funded = () => reply({ ...overview, balanceUsd: 10, purchasedUsd: 10 });

  it('keeps a question asked with nothing, and sends it once there is money', async () => {
    await open(<Chat />);
    await type('Your message', 'How do I retry?');
    await press('Send');
    expect(page()).toContain('Top up to get your answer');
    expect(requests('POST', '/v1/chat/completions')).toHaveLength(0);
    expect(JSON.parse(storage['solid-ai-chats'])[0]).toMatchObject({ waiting: true });

    routes['POST https://ai.test/v1/chat/completions'] = answered;
    routes['GET /ai-api/guest/overview'] = funded;
    await refetch();
    await settle();
    expect(requests('POST', '/v1/chat/completions')).toHaveLength(1);
    expect(page()).toContain('Double the delay.');
    expect(page()).toContain('Model M · About $0.0042');
    const [chat] = getAiChats();
    expect(chat).toMatchObject({ title: 'How do I retry?', waiting: false });
    expect(chat.messages).toHaveLength(2);
  });

  it('asks a refused question again only when told to', async () => {
    routes['GET /ai-api/guest/overview'] = funded;
    routes['POST https://ai.test/v1/chat/completions'] = () =>
      reply({ error: { code: 'seller_price_changed', message: 'The price went up.' } }, 409);
    await open(<Chat />);
    await type('Your message', 'Hello');
    await press('Send');
    expect(page()).toContain('The price went up.');
    await refetch();
    expect(requests('POST', '/v1/chat/completions')).toHaveLength(1);

    routes['POST https://ai.test/v1/chat/completions'] = answered;
    await press('Try again');
    expect(page()).toContain('Double the delay.');
    expect(page()).not.toContain('The price went up.');
  });

  it('does not repeat a question the balance turned out too low for', async () => {
    routes['GET /ai-api/guest/overview'] = funded;
    routes['POST https://ai.test/v1/chat/completions'] = () =>
      reply({ error: { code: 'credits_low', message: 'x' } }, 402);
    await open(<Chat />);
    await type('Your message', 'Hello');
    await press('Send');
    await refetch();
    await refetch();
    expect(requests('POST', '/v1/chat/completions')).toHaveLength(1);
    expect(page()).toContain('balance is too low');
  });

  it('sends a waiting question to the model picked since', async () => {
    await open(<Chat />);
    await type('Your message', 'Hello');
    await press('Send');
    await press('Model: Model M. Change');
    await press('Model N$2.00 in · $10.00 out');
    routes['POST https://ai.test/v1/chat/completions'] = answered;
    routes['GET /ai-api/guest/overview'] = funded;
    await refetch();
    await settle();
    const [[, request]] = requests('POST', '/v1/chat/completions');
    expect(JSON.parse(request.body).model).toBe('n');
  });

  it('leaves a waiting question to the tab that sent it first', async () => {
    await open(<Chat />);
    await type('Your message', 'Hello');
    await press('Send');
    // Another tab took it; this one has not heard yet.
    storage['solid-ai-chats'] = storage['solid-ai-chats'].replace(
      '"waiting":true',
      '"waiting":false',
    );
    routes['GET /ai-api/guest/overview'] = funded;
    await refetch();
    await settle();
    expect(requests('POST', '/v1/chat/completions')).toHaveLength(0);
  });

  it('finds a chat by its words', async () => {
    const chat = (id: string, content: string) => ({
      ...{ id, title: id, modelId: 'm', updatedAt: Date.now() },
      messages: [{ role: 'user' as const, content }],
    });
    saveAiChat(chat('Retries', 'in Node'));
    saveAiChat(chat('Prices', 'of models'));
    await open(<Chat />);
    expect(page()).toContain('Today');
    await press('Search chats');
    await type('Search chats', 'node');
    expect(find('Retries').length).toBeGreaterThan(0);
    expect(find('Prices')).toHaveLength(0);
    await type('Search chats', 'nothing like it');
    expect(page()).toContain('No chat with those words.');
    await press('Close the search');
    expect(find('Prices').length).toBeGreaterThan(0);
  });

  it('writes nothing back once the chats are deleted', async () => {
    routes['GET /ai-api/guest/overview'] = funded;
    let finish: (response: Response) => void = () => undefined;
    routes['POST https://ai.test/v1/chat/completions'] = () =>
      new Promise<Response>(done => (finish = done)) as unknown as Response;
    await open(<Chat />);
    await type('Your message', 'Secret');
    await press('Send');
    await act(async () => clearAiChats());
    await act(async () => finish(answered()));
    await settle();
    expect(storage['solid-ai-chats']).toBeUndefined();
    expect(getAiChats()).toEqual([]);
  });
});
