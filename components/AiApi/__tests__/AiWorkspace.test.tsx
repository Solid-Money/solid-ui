import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import AiWorkspace from '@/components/AiApi/workspace/AiWorkspace';
import AiWorkspaceChat from '@/components/AiApi/workspace/AiWorkspaceChat';
import AiWorkspaceKeys from '@/components/AiApi/workspace/AiWorkspaceKeys';
import AiWorkspaceOverview from '@/components/AiApi/workspace/AiWorkspaceOverview';
import AiWorkspaceUsage from '@/components/AiApi/workspace/AiWorkspaceUsage';
import { clearAiChats, getAiChats } from '@/lib/aiChat';
import { setBrowserAiKey } from '@/lib/aiKeyBrowser';
import { aiKeyRegisterHref } from '@/lib/aiKeyRegistration';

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
jest.mock('@/components/AiApi/AiApiModelLogo', () => 'AiApiModelLogo');
jest.mock('@/components/AiApi/AiApiSetupGuide', () => 'AiApiSetupGuide');
jest.mock('@/components/AiApi/workspace/AiChatMarkdown', () => ({
  __esModule: true,
  default: ({ value }: { value: string }) => value,
}));
jest.mock('@/components/AiApi/AiApiPrimitives', () => ({
  AiApiBanner: ({ title }: { title: string }) => title,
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
const overview = {
  balanceUsd: 0,
  minimumUsd: 1,
  purchasedUsd: 0,
  email: null as string | null,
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
      (n.props.accessibilityLabel === label || textOf(n) === label),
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
  storage = {};
  client = new QueryClient({
    defaultOptions: { queries: { retryDelay: 0 }, mutations: { gcTime: Infinity } },
  });
  routes = {
    'GET /ai-api/guest/offer': () => reply({ available: true, optionsUsd: [10, 25] }),
    'GET /ai-api/guest/overview': () => reply(overview),
    'GET /ai-api/guest/keys': () => reply({ keys: [main], maxKeys: 3, maxMonthlyLimitUsd: 1000 }),
  };
  mockFetch.mockImplementation(async (url: string, options?: { method?: string }) => {
    const to = String(url).replace(/^.*\/accounts\/v1/, '');
    const route = routes[`${options?.method ?? 'GET'} ${to}`];
    if (!route) throw new Error(`Unexpected request: ${options?.method} ${url}`);
    return route();
  });
  globals.fetch = mockFetch;
  globals.window = {
    location: { assign: jest.fn(), origin: 'https://app.test' },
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
  expect(tree.root.findByType('Redirect').props.href).toBe('/ai-api-3');
  expect(requests('GET', '/overview')).toHaveLength(0);
});

it('hides the key until asked, and asks for a top-up while there is nothing', async () => {
  await openOverview();
  expect(page()).toContain('Top up to switch your key on');
  expect(page()).toContain('Guest');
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
    reply({ ...overview, purchasedUsd: 85, balanceUsd: 78, email: 'a@example.com' });
  await refetch();
  expect(page()).toContain('$25.00 added');
  expect(page()).toContain('Your key is on');
  expect(page()).toContain('a@example.com');
  expect(storage['solid-ai-key-top-up']).toBeUndefined();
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
  mockParams = { credits: 'success' };
  storage['solid-ai-key-top-up'] = JSON.stringify({ purchasedUsd: 0, amountUsd: 10 });
  routes['GET /ai-api/guest/overview'] = () => reply({ message: 'not valid' }, 401);
  await openOverview();
  expect(page()).toContain('This key no longer works');
  await press('Find my key');
  expect(page()).toContain('Lost your key?');
});

it('opens the amounts when registering sends the guest back', async () => {
  mockParams = { topUp: '1' };
  await openOverview();
  expect(page()).toContain('Continue to Stripe · $10');
  expect(mockRouter.setParams).toHaveBeenCalledWith({ topUp: undefined });
});

it('sends only a key without an account to register', () => {
  expect(aiKeyRegisterHref({ saved: false, email: null })).toBe('/ai-api-3/account');
  expect(aiKeyRegisterHref({ saved: true, email: null })).toBeNull();
  // Paid for before an account was asked for, or an Accounts that can't save one.
  expect(aiKeyRegisterHref({ saved: false, email: 'a@example.com' })).toBeNull();
  expect(aiKeyRegisterHref({ email: null })).toBeNull();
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
  const funded = () =>
    reply({ ...overview, balanceUsd: 10, purchasedUsd: 10, email: 'a@example.com' });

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
