import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import AiApi3Authorize from '@/app/ai-api-3/authorize';
import AiApi3Connect from '@/app/ai-api-3/connect';
import { readAiKeyReturn } from '@/lib/aiAgentSignIn';
import { setBrowserAiKey } from '@/lib/aiKeyBrowser';
import { forgetAiLoginToken } from '@/lib/aiKeyLink';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

/**
 * `/ai-api-3/connect` and `/ai-api-3/authorize`: the account in this browser
 * gives an agent, or a chat app's connector, a key with a limit of its own.
 * The network is this file's `routes`; nothing leaves the test.
 *
 * Mocks are named `mock*` because jest.mock factories are hoisted above every
 * other line of this file.
 */
const mockRouter = { push: jest.fn(), replace: jest.fn(), setParams: jest.fn() };
let mockParams: Record<string, string | string[]> = {};
jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
  useLocalSearchParams: () => mockParams,
  Redirect: 'Redirect',
  Link: 'Link',
}));
jest.mock('expo-router/head', () => () => null);
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => String(name) }));
jest.mock('@/lib/config', () => ({ EXPO_PUBLIC_FLASH_API_BASE_URL: 'https://api.test' }));
jest.mock('@/lib/aiApiCredits', () => ({ CAN_BUY_AI_API_CREDITS: true }));
jest.mock('@/lib/aiApiAttribution', () => ({ campaignForAiKey: () => ({ utmSource: 'ad' }) }));
const mockTrack = jest.fn();
jest.mock('@/lib/analytics', () => ({ track: (...args: unknown[]) => mockTrack(...args) }));
jest.mock('@/lib/gtm', () => ({ pushApiKeyCreated: jest.fn() }));
jest.mock('@/lib/assets', () => ({ getAsset: () => 1 }));
jest.mock('expo-image', () => ({ Image: 'Image' }));
jest.mock('@/lib/utils', () => ({
  cn: (...classes: unknown[]) => classes.filter(Boolean).join(' '),
}));
jest.mock('@/hooks/useDimension', () => ({ useDimension: () => ({ isDesktop: true }) }));
jest.mock('@/components/AiApi/AiApiPrimitives', () => ({
  AI_API_BRAND: '#94F27F',
  AI_API_AMBER: '#F5A524',
  AI_API_DANGER: '#FF6B6B',
  AiApiBanner: (props: any) => mockBanner(props),
}));
jest.mock('@/components/AiApi/AiApiAgentLogo', () => ({
  __esModule: true,
  default: ({ agent }: any) => `[logo:${agent.id}:${agent.label}]`,
  aiApiAgentLogoFor: (id: string, label: string) => ({ id: id || 'own', label }),
}));
jest.mock('@/components/AiApi/keyFirst/AiKeyAccountLayout', () => ({
  __esModule: true,
  default: (props: any) => mockLayout(props),
  AiKeyBadge: ({ children }: any) => children,
  AiKeyTitle: (props: any) => mockTitle(props),
}));
jest.mock('@/components/AiApi/keyFirst/topUp/TopUpSheet', () => 'TopUpSheet');
let mockSolidReturn: { amountUsd: number } | null = null;
jest.mock('@/components/AiApi/keyFirst/topUp/PayFromSolid', () => ({
  __esModule: true,
  solidLoginReturn: () => mockSolidReturn,
}));
jest.mock('@/components/AiApi/keyFirst/useAiKeyFirstPage', () => ({
  useAiKeyFirstPage: () => ({
    optionsUsd: [10, 25],
    methods: { card: true, crypto: false },
    isLoading: false,
  }),
}));
jest.mock('@/components/Card/NewCardDetails/SpendMode/CardBottomSheet', () => () => null);
jest.mock('@/components/Card/NewCardDetails/SpendMode/SheetTextInput', () => 'TextInput');
jest.mock('@/components/Support/ReplayMask', () => 'ReplayMask');
jest.mock('@/components/ui/text', () => ({ Text: 'Text' }));

// Outside the factories, which may not use what JSX compiles to here.
const mockBanner = ({ title, body, actionLabel, onAction }: any) => (
  <>
    {`${title} ${body}`}
    {actionLabel ? <Action onPress={onAction}>{actionLabel}</Action> : null}
  </>
);
const mockLayout = ({ step, name, children }: any) => (
  <>
    {`[${step}:${name}]`}
    {children}
  </>
);
const mockTitle = ({ title, children }: any) => (
  <>
    {`${title} `}
    {children}
  </>
);
const Action = 'Action' as unknown as React.ComponentType<{
  onPress: () => void;
  children: string;
}>;

const KEY = 'sk_solid_ai_account';
const CODE = 'ABCD-EFGH';
const GUEST = 'https://api.test/accounts/v1/ai-api/guest';
const budget = {
  budgetPresetsUsd: [10, 25, 50],
  defaultBudgetUsd: 25,
  maxMonthlyLimitUsd: 1000,
  balanceUsd: 12,
  minimumUsd: 1,
};
const signIn = {
  userCode: CODE,
  agent: 'claude-code',
  agentLabel: 'Claude Code',
  status: 'pending',
  expiresAt: '2099-01-01T00:00:00Z',
  ...budget,
};
const overview = {
  balanceUsd: 12,
  minimumUsd: 1,
  purchasedUsd: 12,
  email: 'maya@gmail.com',
  loggedIn: true,
  paused: false,
  key: { last4: '9xK4', createdAt: '2026-12-29T00:00:00Z', lastUsedAt: null, firstUsedAt: null },
  month: { key: '2026-12', spentUsd: 0, requests: 0 },
  daily: [],
  topModels: [],
};
const OAUTH = {
  client_id: 'chatgpt',
  redirect_uri: 'https://chatgpt.com/connector_platform_oauth_redirect',
  response_type: 'code',
  code_challenge: 'abc',
  code_challenge_method: 'S256',
  state: 'xyz',
};
const connector = {
  clientName: 'ChatGPT connector',
  app: 'ChatGPT',
  redirectHost: 'chatgpt.com',
  ...budget,
};

const globals = globalThis as unknown as { window?: any; fetch: any };
const previous = { window: globals.window, fetch: globals.fetch };
const mockFetch = jest.fn();
let routes: Record<string, () => Response | Promise<Response>>;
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
const open = async (Page: () => React.ReactElement) => {
  await act(async () => {
    tree = create(
      <QueryClientProvider client={client}>
        <Page />
      </QueryClientProvider>,
    );
  });
  await settle();
};
const textOf = (node: any): string =>
  node.children.map((c: any) => (typeof c === 'string' ? c : textOf(c))).join('');
const page = () => textOf(tree.root);
const press = async (label: string) => {
  const [found] = tree.root.findAll(
    (n: any) => typeof n.props.onPress === 'function' && textOf(n) === label,
  );
  if (!found) throw new Error(`Nothing to press: ${label}`);
  await act(async () => found.props.onPress());
  await settle();
};
const type = (label: string, text: string) =>
  act(async () =>
    tree.root
      .findAll((n: any) => n.type === 'TextInput' && n.props.accessibilityLabel === label)[0]
      .props.onChangeText(text),
  );
const sent = (path: string) =>
  mockFetch.mock.calls
    .filter(([url]) => url === `${GUEST}${path}`)
    .map(([, init]) => (init?.body ? JSON.parse(init.body) : null));

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = { code: CODE };
  mockSolidReturn = null;
  client = new QueryClient({
    defaultOptions: { queries: { retryDelay: 0 }, mutations: { gcTime: Infinity } },
  });
  routes = {
    '/overview': () => reply(overview),
    [`/agent/sign-ins/${CODE}`]: () => reply(signIn),
    [`/agent/sign-ins/${CODE}/approve`]: () =>
      reply({ status: 'approved', agentLabel: 'Claude Code' }),
    [`/agent/sign-ins/${CODE}/deny`]: () => reply({ status: 'denied' }),
    '/connector/describe': () => reply(connector),
    '/connector/decide': () => reply({ redirectTo: 'https://chatgpt.com/cb?code=c&state=xyz' }),
    '/offer': () =>
      reply({
        available: true,
        optionsUsd: [10, 25],
        firstTopUpBonus: { bonusUsd: 5, minimumUsd: 25 },
      }),
  };
  mockFetch.mockImplementation(async (url: string) => {
    const route = url.startsWith(GUEST) ? routes[url.slice(GUEST.length)] : undefined;
    if (!route) throw new Error(`Unexpected request: ${url}`);
    return route();
  });
  globals.fetch = mockFetch;
  globals.window = {
    location: {
      href: `https://app.test/ai-api-3/connect?code=${CODE}`,
      pathname: '/ai-api-3/connect',
      search: `?code=${CODE}`,
      hash: '',
      assign: jest.fn(),
      replace: jest.fn(),
    },
    history: { state: null, replaceState: jest.fn() },
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    localStorage: storageOf(),
    sessionStorage: storageOf(),
  };
  setBrowserAiKey(KEY);
});
afterEach(async () => {
  await act(async () => tree?.unmount());
  client.clear();
  forgetAiLoginToken();
  setBrowserAiKey(null);
  Object.assign(globals, previous);
});

describe('/ai-api-3/connect', () => {
  it('asks for the account first, without a key in this browser', async () => {
    setBrowserAiKey(null);
    await open(AiApi3Connect);
    expect(page()).toContain('[1:email]');
    expect(page()).toContain('Connect your agent');
    expect(sent(`/agent/sign-ins/${CODE}`)).toEqual([]);
    // Who may be new hears of the first top-up bonus before signing up.
    expect(page()).toContain('New customers get $5 extra on a first $25+ top-up.');
  });

  it('offers adding credits first when the balance is short, and approving after', async () => {
    routes['/overview'] = () => reply({ ...overview, balanceUsd: 0 });
    routes[`/agent/sign-ins/${CODE}`] = () => reply({ ...signIn, balanceUsd: 0, topUpFirst: true });
    await open(AiApi3Connect);
    expect(page()).toContain(
      'Add credits first Your balance is $0.00. Claude Code needs at least $1.00 in it to make requests, free models too. Add them now, or approve and add them later.',
    );
    // The banner's own Top up gives way to the main button.
    expect(page()).not.toContain('Top up');
    await press('Add credits');
    expect(tree.root.findByType('TopUpSheet').props).toMatchObject({ isOpen: true, secret: KEY });
    expect(mockTrack).toHaveBeenCalledWith('ai_key_top_up_pressed', {
      needs_account: false,
      source: 'connect',
      first: true,
    });
    await act(async () => tree.root.findByType('TopUpSheet').props.onClose());

    await press('Approve, add credits later');
    expect(sent(`/agent/sign-ins/${CODE}/approve`)).toEqual([{ monthlyLimitUsd: 25 }]);
  });

  it('approves first as before once there are credits, or when not asked to wait', async () => {
    routes[`/agent/sign-ins/${CODE}`] = () => reply({ ...signIn, topUpFirst: true });
    await open(AiApi3Connect);
    expect(page()).not.toContain('Add credits');
    await press('Approve');
    expect(sent(`/agent/sign-ins/${CODE}/approve`)).toHaveLength(1);
  });

  it('shows the agent and its code, and approves it with the limit chosen', async () => {
    await open(AiApi3Connect);
    expect(page()).toContain('[2:pending]');
    expect(page()).toContain('[logo:claude-code:Claude Code]');
    expect(page()).toContain('Claude Code wants to use your Solid AI API');
    expect(page()).toContain(`shows the code ${CODE}`);
    expect(page()).toContain('Claude Code’s key stops at $25 a month.');
    // Funded: nothing to top up.
    expect(page()).not.toContain('Top up to use it');

    await press('$50');
    await press('Approve');
    expect(sent(`/agent/sign-ins/${CODE}/approve`)).toEqual([{ monthlyLimitUsd: 50 }]);
    expect(page()).toContain('[2:approved]');
    expect(page()).toContain('Done Go back to Claude Code, it will finish the setup.');
    expect(mockTrack).toHaveBeenCalledWith('ai_key_agent_approved', {
      agent: 'claude-code',
      limited: true,
    });
  });

  it('approves with no limit', async () => {
    await open(AiApi3Connect);
    await press('No limit');
    expect(page()).toContain('Claude Code’s key can use your whole balance.');
    await press('Approve');
    expect(sent(`/agent/sign-ins/${CODE}/approve`)).toEqual([{ monthlyLimitUsd: null }]);
  });

  it('denies it', async () => {
    await open(AiApi3Connect);
    await press('Deny');
    expect(sent(`/agent/sign-ins/${CODE}/deny`)).toEqual([null]);
    expect(page()).toContain('[2:denied]');
    expect(page()).toContain('Sign-in denied');
    expect(mockTrack).toHaveBeenCalledWith('ai_key_agent_denied', { agent: 'claude-code' });
  });

  it.each([
    ['expired', 'This sign-in has expired'],
    ['claimed', 'Claude Code is set up'],
    ['approved', 'Go back to Claude Code, it will finish the setup.'],
    ['denied', 'Sign-in denied'],
  ])('says what became of a sign-in that is %s', async (status, says) => {
    routes[`/agent/sign-ins/${CODE}`] = () => reply({ ...signIn, status });
    await open(AiApi3Connect);
    expect(page()).toContain(`[2:${status}]`);
    expect(page()).toContain(says);
    expect(page()).not.toContain('Approve');
  });

  it('asks for the code when the address has none, or one that isn’t there', async () => {
    mockParams = {};
    await open(AiApi3Connect);
    expect(page()).toContain('[2:code]');
    expect(page()).toContain('Enter your agent’s code');
    await type('Code', 'wxyz1234');
    routes['/agent/sign-ins/WXYZ-1234'] = () => reply({ message: 'Not found' }, 404);
    await press('Continue');
    expect(mockRouter.setParams).toHaveBeenCalledWith({ code: 'WXYZ-1234' });
    expect(page()).toContain('[2:unknown-code]');
    expect(page()).toContain('We couldn’t find WXYZ-1234.');

    await type('Code', CODE);
    await press('Continue');
    expect(page()).toContain('Claude Code wants to use your Solid AI API');
  });

  it('offers a top up below the minimum, and comes back here from Stripe', async () => {
    routes['/overview'] = () => reply({ ...overview, balanceUsd: 0 });
    await open(AiApi3Connect);
    expect(page()).toContain(
      'Top up to use it Your balance is $0.00. Claude Code needs at least $1.00 in it to make requests, free models too.',
    );
    expect(tree.root.findAllByType('TopUpSheet')).toHaveLength(0);
    await press('Top up');
    expect(tree.root.findByType('TopUpSheet').props).toMatchObject({
      isOpen: true,
      secret: KEY,
      optionsUsd: [10, 25],
    });
    expect(readAiKeyReturn()).toBe(`/ai-api-3/connect?code=${CODE}`);
    await act(async () => tree.root.findByType('TopUpSheet').props.onClose());
    expect(readAiKeyReturn()).toBeNull();
  });

  it('opens the top up again when back from logging in to Solid from it', async () => {
    routes['/overview'] = () => reply({ ...overview, balanceUsd: 0 });
    mockSolidReturn = { amountUsd: 25 };
    await open(AiApi3Connect);
    expect(tree.root.findByType('TopUpSheet').props).toMatchObject({ isOpen: true, secret: KEY });
    expect(readAiKeyReturn()).toBe(`/ai-api-3/connect?code=${CODE}`);
  });

  it('reads the first code of a link that repeats it', async () => {
    mockParams = { code: [CODE, 'ZZZZ-ZZZZ'] };
    await open(AiApi3Connect);
    expect(page()).toContain('Claude Code wants to use your Solid AI API');
  });

  it('shows the code screen, not a crash, for a repeated code that isn’t whole', async () => {
    mockParams = { code: ['wxyz', 'abcd'] };
    await open(AiApi3Connect);
    expect(page()).toContain('[2:code]');
  });

  it('shows only the reason of the last answer pressed', async () => {
    routes[`/agent/sign-ins/${CODE}/approve`] = () =>
      reply({ message: 'Your account is paused' }, 403);
    routes[`/agent/sign-ins/${CODE}/deny`] = () => reply({ message: 'Try again later' }, 503);
    await open(AiApi3Connect);
    await press('Approve');
    expect(page()).toContain('Your account is paused');
    await press('Deny');
    expect(page()).toContain('Try again later');
    expect(page()).not.toContain('Your account is paused');
  });

  it('asks to log in again when the key no longer works', async () => {
    routes[`/agent/sign-ins/${CODE}`] = () => reply({ message: 'Invalid key' }, 401);
    await open(AiApi3Connect);
    expect(page()).toContain('[1:email]');
    expect(page()).toContain('Log in again');
    // An account that had a key already: no new-customer offer.
    expect(page()).not.toContain('New customers get');
  });

  it('asks to log in again when an answer is refused for the key, even offline', async () => {
    routes[`/agent/sign-ins/${CODE}/approve`] = () => reply({ message: 'Invalid key' }, 401);
    await open(AiApi3Connect);
    // The sign-in can't be read again either: the gate doesn't wait for it.
    routes[`/agent/sign-ins/${CODE}`] = () => reply({ message: 'Unavailable' }, 503);
    await press('Approve');
    expect(page()).toContain('[1:email]');
    expect(page()).toContain('Log in again');
  });

  it('offers to try again, not to approve, once an expired sign-in can’t be checked', async () => {
    jest.useFakeTimers({ doNotFake: ['setTimeout', 'clearTimeout', 'queueMicrotask'] });
    try {
      await open(AiApi3Connect);
      expect(page()).toContain('[2:pending]');
      routes[`/agent/sign-ins/${CODE}`] = () => reply({ message: 'Unavailable' }, 503);
      jest.setSystemTime(Date.parse(signIn.expiresAt) + 2_000);
      await act(async () => void (await client.refetchQueries()));
      await settle();
      expect(page()).toContain('[2:failed]');
      expect(page()).not.toContain('Approve');
      routes[`/agent/sign-ins/${CODE}`] = () => reply({ ...signIn, status: 'expired' });
      await press('Try again');
      expect(page()).not.toContain('[2:failed]');
    } finally {
      jest.useRealTimers();
    }
  });

  it('keeps the answer when a read that started before it ends after', async () => {
    await open(AiApi3Connect);
    let finish: (response: Response) => void = () => undefined;
    routes[`/agent/sign-ins/${CODE}`] = () => new Promise<Response>(done => (finish = done));
    await act(async () => void client.refetchQueries());
    await press('Approve');
    await act(async () => finish(reply(signIn)));
    await settle();
    expect(page()).not.toContain('[2:pending]');
    expect(page()).not.toContain('Approve');
  });

  it('shows the backend’s reason when approving fails, and stays', async () => {
    routes[`/agent/sign-ins/${CODE}/approve`] = () =>
      reply({ message: 'Your account is paused' }, 403);
    await open(AiApi3Connect);
    await press('Approve');
    expect(page()).toContain('[2:pending]');
    expect(page()).toContain('Your account is paused');
  });
});

describe('/ai-api-3/authorize', () => {
  beforeEach(() => {
    mockParams = { ...OAUTH, credits: 'cancelled' };
  });

  it('describes the request it was sent with, and allows it with the limit chosen', async () => {
    await open(AiApi3Authorize);
    expect(sent('/connector/describe')).toEqual([{ request: OAUTH }]);
    expect(page()).toContain('[2:consent]');
    expect(page()).toContain('[logo:chatgpt:ChatGPT]');
    expect(page()).toContain('ChatGPT wants to use your Solid AI API');
    expect(page()).toContain('you go back to chatgpt.com');
    expect(page()).toContain('Payment cancelled.');

    await press('Allow');
    expect(sent('/connector/decide')).toEqual([
      { request: OAUTH, allow: true, monthlyLimitUsd: 25 },
    ]);
    expect(globals.window.location.assign).toHaveBeenCalledWith(
      'https://chatgpt.com/cb?code=c&state=xyz',
    );
    expect(mockTrack).toHaveBeenCalledWith('ai_key_connector_decided', {
      app: 'ChatGPT',
      allowed: true,
      limited: true,
    });
  });

  it('tells the app no, at the address it gave', async () => {
    await open(AiApi3Authorize);
    await press('Cancel');
    expect(sent('/connector/decide')).toEqual([{ request: OAUTH, allow: false }]);
    expect(globals.window.location.assign).toHaveBeenCalledWith(
      'https://chatgpt.com/cb?code=c&state=xyz',
    );
  });

  it('names an app it doesn’t know by the name it gave', async () => {
    routes['/connector/describe'] = () => reply({ ...connector, app: null, clientName: 'Zed' });
    await open(AiApi3Authorize);
    expect(page()).toContain('[logo:own:Zed]');
    expect(page()).toContain('Zed wants to use your Solid AI API');
  });

  it('says why a request isn’t valid, with nowhere to send it back', async () => {
    routes['/connector/describe'] = () => reply({ message: 'Unknown client_id.' }, 400);
    await open(AiApi3Authorize);
    expect(page()).toContain('[2:invalid]');
    expect(page()).toContain('Unknown client_id. Start again from the app you were connecting.');
    expect(page()).not.toContain('Allow');
  });

  it('stops offering Allow once the backend refuses a request it described before', async () => {
    await open(AiApi3Authorize);
    expect(page()).toContain('[2:consent]');
    routes['/connector/describe'] = () => reply({ message: 'Unknown client_id.' }, 400);
    await act(async () => client.invalidateQueries());
    await settle();
    expect(page()).toContain('[2:invalid]');
    expect(page()).not.toContain('Allow');
  });

  it('asks to log in again when a decision is refused for the key, even offline', async () => {
    routes['/connector/decide'] = () => reply({ message: 'Invalid key' }, 401);
    await open(AiApi3Authorize);
    // The description can't be read again either: the gate doesn't wait for it.
    routes['/connector/describe'] = () => reply({ message: 'Unavailable' }, 503);
    await press('Allow');
    expect(page()).toContain('[1:email]');
    expect(page()).toContain('Log in again');
  });

  it('asks for the account first, without a key in this browser', async () => {
    setBrowserAiKey(null);
    await open(AiApi3Authorize);
    expect(page()).toContain('[1:email]');
    expect(page()).toContain('Connect to Solid AI API');
    expect(sent('/connector/describe')).toEqual([]);
    expect(page()).toContain('New customers get $5 extra on a first $25+ top-up.');
  });

  it('offers adding credits before allowing a chat app while the balance is short', async () => {
    routes['/overview'] = () => reply({ ...overview, balanceUsd: 0.5 });
    routes['/connector/describe'] = () =>
      reply({ ...connector, balanceUsd: 0.5, topUpFirst: true });
    await open(AiApi3Authorize);
    expect(page()).toContain('Add credits first');
    await press('Add credits');
    expect(tree.root.findByType('TopUpSheet').props.isOpen).toBe(true);
    await press('Allow, add credits later');
    expect(sent('/connector/decide')).toEqual([
      { request: OAUTH, allow: true, monthlyLimitUsd: 25 },
    ]);
  });
});
