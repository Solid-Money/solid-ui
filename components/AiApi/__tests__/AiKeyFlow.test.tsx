import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { AiApiIntroSteps } from '@/components/AiApi/AiApiIntroDetails';
import { AiKeyClaimed, AiKeyReplaced } from '@/components/AiApi/AiKeyResult';
import { AiKeyBuySheet, AiKeyManageSheet } from '@/components/AiApi/AiKeySheets';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

/** The standalone key page's sheets and results, down to the requests they send. */
jest.mock('@/lib/config', () => ({ EXPO_PUBLIC_FLASH_API_BASE_URL: 'https://api.test' }));
jest.mock('@/lib/assets', () => ({ getAsset: (path: string) => ({ uri: path }) }));
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
jest.mock('@/lib/gtm', () => ({ pushApiKeyCreated: jest.fn() }));
jest.mock('@/lib/aiApiAttribution', () => ({ campaignForAiKey: () => ({}) }));
jest.mock('@/lib/utils', () => ({
  cn: (...classes: unknown[]) => classes.filter(Boolean).join(' '),
}));
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => String(name) }));
jest.mock('expo-image', () => ({ Image: 'Image' }));
jest.mock('@/components/Card/NewCardDetails/SpendMode/CardBottomSheet', () => ({
  __esModule: true,
  default: ({ children }: any) => children({ session: 1, topPadding: 0, presentation: 'sheet' }),
}));
jest.mock('@/components/Card/NewCardDetails/SpendMode/SheetTextInput', () => 'SheetTextInput');
jest.mock('@/components/Support/ReplayMask', () => 'ReplayMask');
jest.mock('@/components/ui/text', () => ({ Text: 'Text' }));
jest.mock('@/components/ui/button', () => ({ Button: 'Button' }));
jest.mock('@/hooks/useDimension', () => ({ useDimension: () => ({ isDesktop: false }) }));
jest.mock('@/components/AiApi/AiApiKeyReady', () => ({ FirstCall: 'FirstCall' }));
jest.mock('@/components/AiApi/AiApiSetupGuide', () => 'AiApiSetupGuide');
jest.mock('@/components/AiApi/AiApiIntroDisclosure', () => 'AiApiIntroDisclosure');
jest.mock('@/components/AiApi/AiApiPrimitives', () => ({
  AiApiCopyField: 'AiApiCopyField',
  AiApiIconTile: 'AiApiIconTile',
  AiApiIntroChevron: 'AiApiIntroChevron',
}));

const globals = globalThis as unknown as { window?: any; fetch: any };
const previous = { window: globals.window, fetch: globals.fetch };
const mockFetch = jest.fn();
const assign = jest.fn();
let storage: Record<string, string>;
let storageBlocked: boolean;
let client: QueryClient;
let tree: any;

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const wrap = (node: React.ReactNode) => (
  <QueryClientProvider client={client}>{node}</QueryClientProvider>
);
const settle = () => act(async () => void (await new Promise(done => setTimeout(done, 20))));
const show = async (node: React.ReactNode) => {
  await act(async () => {
    if (tree) tree.update(wrap(node));
    else tree = create(wrap(node));
  });
  await settle();
};
const textOf = (node: any): string =>
  node.children.map((c: any) => (typeof c === 'string' ? c : textOf(c))).join('');
const page = () => textOf(tree.root);
const buttons = (label: string) =>
  tree.root.findAll((n: any) => typeof n.props.onPress === 'function' && textOf(n) === label);
const press = async (label: string) => {
  await act(async () => buttons(label)[0].props.onPress());
  await settle();
};
const type = (label: string, text: string) =>
  act(async () =>
    tree.root
      .findAll((n: any) => n.type === 'SheetTextInput' && n.props.accessibilityLabel === label)[0]
      .props.onChangeText(text),
  );

const setup = {
  baseUrl: 'https://ai.test',
  model: 'model',
  models: [],
  onDone: jest.fn(),
  onManage: jest.fn(),
};
const sheet = { isOpen: true, onOpenChange: jest.fn() };

beforeEach(() => {
  jest.clearAllMocks();
  mockFetch.mockReset();
  storage = {};
  storageBlocked = false;
  client = new QueryClient({
    // Leaving for Stripe never settles, and its cleanup timer would keep Jest open.
    defaultOptions: { queries: { retryDelay: 0 }, mutations: { gcTime: Infinity } },
  });
  tree = null;
  globals.fetch = mockFetch;
  globals.window = {
    location: { assign },
    localStorage: {
      setItem: (key: string, value: string) => {
        if (storageBlocked) throw new Error('blocked');
        storage[key] = value;
      },
      getItem: (key: string) => storage[key] ?? null,
    },
  };
});
afterEach(async () => {
  await act(async () => tree?.unmount());
  client.clear();
  Object.assign(globals, previous);
});

describe('buying a key', () => {
  const buy = async () => {
    mockFetch.mockResolvedValue(
      reply({ url: 'https://stripe.test/pay', sessionId: 'cs_1', claimToken: 'claim' }),
    );
    await show(<AiKeyBuySheet {...sheet} optionsUsd={[10, 25]} inviteOnly={false} />);
    await type('Email', 'buyer@example.com');
    await press('Pay $25');
  };

  it('keeps the claim, then goes to Stripe', async () => {
    await buy();
    expect(Object.values(storage)).toEqual(['claim']);
    expect(assign).toHaveBeenCalledWith('https://stripe.test/pay');
  });

  it('stays off Stripe when the claim cannot be kept', async () => {
    storageBlocked = true;
    await buy();
    expect(assign).not.toHaveBeenCalled();
    expect(page()).toContain('Your browser is blocking storage');
  });
});

describe('adding credits', () => {
  const sent = () => JSON.parse(mockFetch.mock.calls[0][1].body);

  beforeEach(async () => {
    mockFetch.mockResolvedValue(reply({ url: 'https://stripe.test/pay' }));
    await show(<AiKeyManageSheet {...sheet} optionsUsd={[]} />);
    await type('API key', 'sk_solid_ai_1');
  });

  it('sends the amount shown when the offer loads after the sheet opens', async () => {
    await show(<AiKeyManageSheet {...sheet} optionsUsd={[10, 25]} />);
    await press('Add $25');
    expect(sent()).toEqual({ amountUsd: 25 });
  });

  it('drops a picked amount that is no longer offered', async () => {
    await show(<AiKeyManageSheet {...sheet} optionsUsd={[10, 25]} />);
    await press('$10');
    expect(buttons('Add $10').length).toBeGreaterThan(0);
    await show(<AiKeyManageSheet {...sheet} optionsUsd={[25, 50]} />);
    await press('Add $25');
    expect(sent()).toEqual({ amountUsd: 25 });
  });
});

describe('claiming a key', () => {
  beforeEach(() => {
    storage['solid-ai-key-claim:cs_1'] = 'claim';
  });

  it('offers another try when the answer makes no sense', async () => {
    mockFetch.mockImplementation(async () => reply({}));
    await show(<AiKeyClaimed {...setup} sessionId="cs_1" />);
    expect(page()).toContain('We couldn’t open your key');
    mockFetch.mockImplementation(async () =>
      reply({ status: 'ready', secret: 'sk_1', balanceUsd: 25 }),
    );
    await press('Try again');
    expect(page()).toContain('Your key is ready');
  });

  it('waits while the payment is pending', async () => {
    mockFetch.mockImplementation(async () => reply({ status: 'pending' }));
    await show(<AiKeyClaimed {...setup} sessionId="cs_1" />);
    expect(page()).toContain('Getting your key ready');
  });
});

describe('replacing a key', () => {
  it('goes back to the question when the request never arrived', async () => {
    mockFetch.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await show(<AiKeyReplaced {...setup} token="token" />);
    await press('Replace my key');
    expect(buttons('Email me a link instead').length).toBeGreaterThan(0);
    await press('Try again');
    mockFetch.mockResolvedValueOnce(reply({ secret: 'sk_2', balanceUsd: 5 }));
    await press('Replace my key');
    expect(page()).toContain('Your key is ready');
  });

  it('offers only a new link when this one was refused', async () => {
    mockFetch.mockResolvedValueOnce(reply({ message: 'This link has expired.' }, 400));
    await show(<AiKeyReplaced {...setup} token="token" />);
    await press('Replace my key');
    expect(page()).toContain('This link has expired.');
    expect(buttons('Try again')).toHaveLength(0);
    expect(buttons('Email me a link instead').length).toBeGreaterThan(0);
  });
});

it.each([
  [true, false],
  [false, true],
])('mentions cashback under AntSeed only in the app (standalone: %s)', async (standalone, says) => {
  await show(<AiApiIntroSteps cashbackRate={0} standalone={standalone} onOpenSetup={jest.fn()} />);
  await act(async () =>
    tree.root
      .findAll((n: any) => n.props['aria-expanded'] === false && n.props.onPress)[0]
      .props.onPress(),
  );
  expect(page()).toContain('what Solid charges');
  expect(/cashback/i.test(page())).toBe(says);
});
