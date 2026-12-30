import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import AiKeyFirstSheet from '@/components/AiApi/keyFirst/AiKeyFirstSheet';
import { getBrowserAiKey, setBrowserAiKey, useBrowserAiKey } from '@/lib/aiKeyBrowser';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

/** `/ai-api-3`'s steps, down to the requests they send and what the browser keeps. */
jest.mock('@/lib/config', () => ({ EXPO_PUBLIC_FLASH_API_BASE_URL: 'https://api.test' }));
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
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
jest.mock('@/components/AiApi/AiApiPrimitives', () => ({
  AiApiCopyField: 'AiApiCopyField',
  AiApiIconTile: 'AiApiIconTile',
}));

const globals = globalThis as unknown as { window?: any; fetch: any };
const previous = { window: globals.window, fetch: globals.fetch };
const mockFetch = jest.fn();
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
  await show('log-out');
  expect(page()).toContain('can’t send it to you again');
  storage['solid-ai-chats'] = '[]';
  await press('Remove key');
  // The next person at this browser finds neither the key nor what was asked.
  expect(storage['solid-ai-chats']).toBeUndefined();
  expect(getBrowserAiKey()).toBeNull();
  expect(props.onView).toHaveBeenCalledWith(null);
});

it('logs out of an account, saying how to come back', async () => {
  setBrowserAiKey('sk_solid_ai_1');
  answer({ '/overview': () => reply({ ...overview, email: 'a@example.com', loggedIn: true }) });
  await show('log-out');
  expect(page()).toContain('log in with a@example.com to come back');
  await press('Log out');
  expect(getBrowserAiKey()).toBeNull();
});

it('adds an older key to the account, which this browser then holds', async () => {
  setBrowserAiKey('sk_solid_ai_1');
  const account = () => reply({ ...overview, email: 'a@example.com', loggedIn: true });
  answer({
    '/overview': account,
    '/existing-key': () => reply({ message: 'We couldn’t find that key' }, 404),
  });
  await show('add-key');
  await type('API key', ' sk_solid_ai_old ');
  await press('Add key');
  expect(page()).toContain('We couldn’t find that key');
  expect(getBrowserAiKey()).toBe('sk_solid_ai_1');

  answer({ '/overview': account, '/existing-key': () => reply({ added: true }) });
  await press('Add key');
  const [, request] = mockFetch.mock.calls.findLast(([url]) => url.endsWith('/existing-key'))!;
  expect(JSON.parse(request.body)).toEqual({ key: 'sk_solid_ai_old' });
  expect(request.headers.Authorization).toBe('Bearer sk_solid_ai_1');
  expect(getBrowserAiKey()).toBe('sk_solid_ai_old');
  expect(props.onView).toHaveBeenCalledWith(null);
});

it('stays logged out when a key is added too late', async () => {
  setBrowserAiKey('sk_solid_ai_1');
  let answer: () => void = () => undefined;
  const added = new Promise<Response>(done => (answer = () => done(reply({ added: true }))));
  mockFetch.mockImplementation(async (url: string) =>
    url.endsWith('/existing-key') ? added : reply({ ...overview, loggedIn: true }),
  );
  await show('add-key');
  await type('API key', 'sk_solid_ai_old');
  await press('Add key');
  await act(async () => setBrowserAiKey(null));
  answer();
  await settle();
  expect(getBrowserAiKey()).toBeNull();
  expect(props.onView).not.toHaveBeenCalled();
});
