import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import AiKeyFirstSheet from '@/components/AiApi/keyFirst/AiKeyFirstSheet';
import { getBrowserAiKey, setBrowserAiKey, useBrowserAiKey } from '@/lib/aiKeyBrowser';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

/** `/ai-api-3`'s steps, down to the requests they send and what the browser keeps. */
jest.mock('@/lib/config', () => ({ EXPO_PUBLIC_FLASH_API_BASE_URL: 'https://api.test' }));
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
jest.mock('@/components/Card/NewCardDetails/SpendMode/SheetTextInput', () => 'SheetTextInput');
jest.mock('@/components/Support/ReplayMask', () => 'ReplayMask');
jest.mock('@/components/ui/text', () => ({ Text: 'Text' }));
jest.mock('@/hooks/useDimension', () => ({ useDimension: () => ({ isDesktop: false }) }));
jest.mock('@/components/AiApi/AiApiSetupGuide', () => 'AiApiSetupGuide');
jest.mock('@/components/AiApi/AiApiPrimitives', () => ({
  AiApiCopyField: 'AiApiCopyField',
  AiApiIconTile: 'AiApiIconTile',
}));

const globals = globalThis as unknown as { window?: any; fetch: any };
const previous = { window: globals.window, fetch: globals.fetch };
const mockFetch = jest.fn();
const assign = jest.fn();
let storage: Record<string, string>;
let client: QueryClient;
let tree: any;

const overview = {
  balanceUsd: 0,
  minimumUsd: 1,
  purchasedUsd: 0,
  email: null as string | null,
  paused: false,
  key: { last4: '5dJ0', createdAt: '2026-12-29T00:00:00Z', lastUsedAt: null, firstUsedAt: null },
  month: { key: '2026-12', spentUsd: 0, requests: 0 },
  daily: [],
  topModels: [],
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const answer = (routes: Record<string, () => Response>) =>
  mockFetch.mockImplementation(async (url: string) =>
    routes[url.replace('https://api.test/accounts/v1/ai-api/guest', '')](),
  );
const settle = () => act(async () => void (await new Promise(done => setTimeout(done, 20))));
const props = {
  onView: jest.fn(),
  onDashboard: jest.fn(),
  onRemoved: jest.fn(),
  optionsUsd: [10, 25, 50],
  setup: { baseUrl: 'https://ai.test', model: 'm', models: [] },
};
const show = async (view: any, secret: string | null = 'sk_solid_ai_1') => {
  await act(async () => {
    tree = create(
      <QueryClientProvider client={client}>
        <AiKeyFirstSheet {...props} view={view} secret={secret} />
      </QueryClientProvider>,
    );
  });
  await settle();
};
const textOf = (node: any): string =>
  node.children.map((c: any) => (typeof c === 'string' ? c : textOf(c))).join('');
const page = () => textOf(tree.root);
const press = async (label: string) => {
  await act(async () =>
    tree.root
      .findAll((n: any) => typeof n.props.onPress === 'function' && textOf(n) === label)[0]
      .props.onPress(),
  );
  await settle();
};
const type = (label: string, text: string) =>
  act(async () =>
    tree.root
      .findAll((n: any) => n.type === 'SheetTextInput' && n.props.accessibilityLabel === label)[0]
      .props.onChangeText(text),
  );

beforeEach(() => {
  jest.clearAllMocks();
  mockFetch.mockReset();
  storage = {};
  client = new QueryClient({
    defaultOptions: { queries: { retryDelay: 0 }, mutations: { gcTime: Infinity } },
  });
  globals.fetch = mockFetch;
  globals.window = {
    location: { assign },
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    localStorage: {
      setItem: (key: string, value: string) => void (storage[key] = value),
      getItem: (key: string) => storage[key] ?? null,
      removeItem: (key: string) => void delete storage[key],
    },
  };
});
afterEach(async () => {
  await act(async () => tree?.unmount());
  client.clear();
  setBrowserAiKey(null);
  Object.assign(globals, previous);
});

it('shows the key with nothing paid, and goes on to topping up', async () => {
  await show('ready');
  expect(page()).toContain('Balance: $0.00');
  expect(mockFetch).not.toHaveBeenCalled();
  await press('Top up');
  expect(props.onView).toHaveBeenCalledWith('top-up');
});

it('sends the amount and the page to come back to, then leaves for Stripe', async () => {
  answer({
    '/overview': () => reply({ ...overview, purchasedUsd: 10 }),
    '/checkout': () => reply({ url: 'https://stripe.test/pay' }),
  });
  setBrowserAiKey('sk_solid_ai_1');
  await show('top-up');
  await press('$25');
  await press('Continue to Stripe · $25');
  const [, request] = mockFetch.mock.calls.find(([url]) => url.endsWith('/checkout'))!;
  expect(JSON.parse(request.body)).toEqual({ amountUsd: 25, page: 'ai-api-3' });
  expect(request.headers.Authorization).toBe('Bearer sk_solid_ai_1');
  expect(JSON.parse(storage['solid-ai-key-top-up'])).toEqual({ purchasedUsd: 10, amountUsd: 25 });
  expect(assign).toHaveBeenCalledWith('https://stripe.test/pay');
});

it('stays when Stripe can’t be opened, and says why', async () => {
  answer({
    '/overview': () => reply(overview),
    '/checkout': () => reply({ message: 'You can buy up to $200 of credits a day.' }, 400),
  });
  setBrowserAiKey('sk_solid_ai_1');
  await show('top-up');
  await press('Continue to Stripe · $10');
  expect(page()).toContain('up to $200');
  expect(assign).not.toHaveBeenCalled();
});

it('waits for the payment, and shows only what this one added', async () => {
  storage['solid-ai-key-top-up'] = JSON.stringify({ purchasedUsd: 10, amountUsd: 25 });
  answer({ '/overview': () => reply({ ...overview, purchasedUsd: 10, balanceUsd: 3 }) });
  await show('paid');
  expect(page()).toContain('Confirming your payment');

  answer({
    '/overview': () =>
      reply({ ...overview, purchasedUsd: 35, balanceUsd: 28, email: 'a@example.com' }),
  });
  await act(async () => void (await client.refetchQueries()));
  await settle();
  expect(page()).toContain('$25.00 added');
  expect(page()).toContain('a@example.com');
  expect(storage['solid-ai-key-top-up']).toBeUndefined();

  // Topped up from another device too: this one still says what it paid.
  answer({ '/overview': () => reply({ ...overview, purchasedUsd: 85, balanceUsd: 78 }) });
  await act(async () => void (await client.refetchQueries()));
  await settle();
  expect(page()).toContain('$25.00 added');
});

it('says when the payment can’t be checked, and how to go on', async () => {
  storage['solid-ai-key-top-up'] = JSON.stringify({ purchasedUsd: 0, amountUsd: 10 });
  answer({ '/overview': () => reply({ message: 'That API key is not valid' }, 401) });
  await show('paid');
  expect(page()).toContain('This key no longer works');
  await press('Find my key');
  expect(props.onView).toHaveBeenCalledWith('find');
});

it('offers another try when the answer makes no sense', async () => {
  storage['solid-ai-key-top-up'] = JSON.stringify({ purchasedUsd: 0, amountUsd: 10 });
  answer({ '/overview': () => reply({ ...overview, purchasedUsd: 10, key: null }) });
  await show('paid');
  expect(page()).toContain('We couldn’t check your payment');
});

it('stays off Stripe when the browser would lose the key', async () => {
  globals.window.localStorage.setItem = () => {
    throw new Error('blocked');
  };
  setBrowserAiKey('sk_solid_ai_1');
  answer({ '/overview': () => reply(overview) });
  await show('top-up');
  await press('Continue to Stripe · $10');
  expect(page()).toContain('blocking storage');
  expect(assign).not.toHaveBeenCalled();
});

it('lets go of the key when another tab signs out', async () => {
  const Holder = () => <>{useBrowserAiKey() ?? 'none'}</>;
  setBrowserAiKey('sk_solid_ai_1');
  await act(async () => {
    tree = create(<Holder />);
  });
  expect(tree.toJSON()).toBe('sk_solid_ai_1');
  delete storage['solid-ai-key'];
  const [, follow] = globals.window.addEventListener.mock.calls.find(
    ([name]: [string]) => name === 'storage',
  );
  await act(async () => follow({ key: 'solid-ai-key' }));
  expect(tree.toJSON()).toBe('none');
});

it('keeps a pasted key only once the backend knows it', async () => {
  answer({ '/overview': () => reply({ message: 'That API key is not valid' }, 401) });
  await show('find', null);
  await type('API key', ' sk_solid_ai_2 ');
  await press('Open dashboard');
  expect(page()).toContain('not valid');
  expect(getBrowserAiKey()).toBeNull();

  answer({ '/overview': () => reply(overview) });
  await press('Open dashboard');
  expect(getBrowserAiKey()).toBe('sk_solid_ai_2');
  expect(props.onDashboard).toHaveBeenCalled();
});

it('warns before letting go of a key nobody can send again', async () => {
  setBrowserAiKey('sk_solid_ai_1');
  answer({ '/overview': () => reply(overview) });
  await show('remove');
  expect(page()).toContain('can’t send it to you again');
  await press('Sign out');
  expect(getBrowserAiKey()).toBeNull();
  expect(props.onRemoved).toHaveBeenCalled();
});
