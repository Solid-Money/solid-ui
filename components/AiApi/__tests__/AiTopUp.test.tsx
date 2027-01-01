import React from 'react';
import { Linking } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { firstTopUpBonusOnSent } from '@/components/AiApi/keyFirst/FirstTopUpBonus';
import TopUpSheet from '@/components/AiApi/keyFirst/topUp/TopUpSheet';
import { useAiKeyDepositNotice } from '@/components/AiApi/keyFirst/useAiKeyDeposits';
import { useAiKeyOverview } from '@/components/AiApi/keyFirst/useAiKeyOverview';
import { logAiFirebaseEvent } from '@/lib/aiFirebase';
import { readAiKeyDepositWatch, setBrowserAiKey } from '@/lib/aiKeyBrowser';
import { pushApiKeyCreated } from '@/lib/gtm';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

/** The top up popup, down to the requests it sends and the payment it waits for. */
const mockGeo = { isAvailable: false, countryCode: 'IN' };
const mockSend = jest.fn();
const mockLogin = jest.fn();
const mockSetRedirectFrom = jest.fn();
const mockBalance = jest.fn();
let mockUsers: { selected: boolean; safeAddress: string }[] = [];
jest.mock('@/lib/config', () => ({
  EXPO_PUBLIC_FLASH_API_BASE_URL: 'https://api.test',
  ADDRESSES: { base: { usdc: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913' } },
}));
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
jest.mock('@/lib/aiFirebase', () => ({ logAiFirebaseEvent: jest.fn() }));
jest.mock('@/lib/gtm', () => ({ pushApiKeyCreated: jest.fn() }));
jest.mock('@/lib/aiApiAttribution', () => ({ campaignForAiKey: () => ({}) }));
jest.mock('@/lib/assets', () => ({ getAsset: () => 1 }));
jest.mock('@/lib/api', () => ({ fetchTokenPricesBySymbol: async () => ({ ETH: 4000 }) }));
jest.mock('@/lib/utils', () => ({
  cn: (...classes: unknown[]) => classes.filter(Boolean).join(' '),
  eclipseAddress: (address: string) => `${address.slice(0, 6)}...${address.slice(-4)}`,
}));
jest.mock('@/lib/types', () => ({
  TokenType: { ERC20: 'ERC-20' },
  TransactionType: { SEND: 'send' },
}));
jest.mock('@/lib/wagmi', () => ({ publicClient: () => ({ readContract: mockBalance }) }));
jest.mock('@/lib/execute', () => ({ UserOperationRevertedError: class extends Error {} }));
jest.mock('@/constants/errors', () => ({ loginErrorMessage: () => 'User cancelled login' }));
jest.mock('@/hooks/useSend', () => ({
  __esModule: true,
  default: () => ({ send: mockSend, totpModal: null }),
}));
jest.mock('@/hooks/useUser', () => ({
  __esModule: true,
  default: () => ({ handleLogin: mockLogin }),
}));
jest.mock('@/hooks/useCashAppDepositAvailability', () => ({
  useCashAppDepositAvailability: () => mockGeo,
}));
let mockDesktop = true;
jest.mock('@/hooks/useDimension', () => ({ useDimension: () => ({ isDesktop: mockDesktop }) }));
jest.mock('@/store/useUserStore', () => {
  const useUserStore: any = (select: any) => select({ users: mockUsers });
  useUserStore.getState = () => ({ setRedirectFrom: mockSetRedirectFrom });
  return { useUserStore };
});
jest.mock('react-native-reanimated', () => {
  const entering = { duration: () => entering };
  return {
    __esModule: true,
    default: { View: 'AnimatedView' },
    FadeIn: entering,
    FadeInLeft: entering,
    FadeInRight: entering,
  };
});
jest.mock('react-native-qrcode-svg', () => 'QRCode');
jest.mock('expo-image', () => ({ Image: 'Image' }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => String(name) }));
jest.mock('@/assets/images/login_key_icon', () => 'LoginKeyIcon');
jest.mock('@/components/Card/NewCardDetails/SpendMode/CardBottomSheet', () => ({
  __esModule: true,
  default: ({ children, isOpen }: any) =>
    isOpen ? children({ session: 1, topPadding: 0, presentation: 'sheet' }) : null,
}));
jest.mock('@/components/Card/NewCardDetails/SpendMode/SheetTextInput', () => 'TextInput');
jest.mock('@/components/Support/ReplayMask', () => 'ReplayMask');
jest.mock('@/components/ui/text', () => ({ Text: 'Text' }));
jest.mock('@/components/AiApi/AiApiPrimitives', () => ({}));

const SECRET = 'sk_solid_ai_1';
const EMAIL = 'maya@gmail.com';
const ADDRESS = '0x7a3f00000000000000000000000000000000000c1';
const ALL = { card: true, crypto: true, cashApp: true };
const overview = {
  balanceUsd: 0,
  minimumUsd: 0.01,
  purchasedUsd: 0,
  email: EMAIL,
  loggedIn: true,
  paused: false,
  key: { last4: '5dJ0', createdAt: '2026-12-29T00:00:00Z', lastUsedAt: null, firstUsedAt: null },
  month: { key: '2026-12', spentUsd: 0, requests: 0 },
  daily: [],
  topModels: [],
};
const NETWORKS = [
  { chain: 'BASE', name: 'Base', minimumUsd: 1 },
  { chain: 'ETHEREUM', name: 'Ethereum', minimumUsd: 10 },
];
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
const assign = jest.fn();
let routes: Record<string, () => Response | Promise<Response>>;
let storage: Record<string, string>;
let client: QueryClient;
let tree: any;
let onClose: jest.Mock;

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
/** An answer that comes when it is told to. */
const later = (response: () => Response) => {
  let answer: () => void = () => undefined;
  const waiting = new Promise<Response>(done => (answer = () => done(response())));
  return { route: () => waiting, answer: () => answer() };
};
const settle = () => act(async () => void (await new Promise(done => setTimeout(done, 25))));
/** What the page behind the popup does with a payment. */
const Behind = () => {
  const { data } = useAiKeyOverview(SECRET);
  const { deposit: shown } = useAiKeyDepositNotice(SECRET, data);
  return <>{`[${shown?.state ?? 'nothing'}]`}</>;
};
const popup = (methods: typeof ALL) => (
  <QueryClientProvider client={client}>
    <Behind />
    <TopUpSheet
      isOpen
      onClose={onClose}
      secret={SECRET}
      optionsUsd={[10, 25, 50, 100]}
      methods={methods}
    />
  </QueryClientProvider>
);
const open = async (methods = ALL) => {
  await act(async () => {
    tree = create(popup(methods));
  });
  await settle();
};
const textOf = (node: any): string =>
  node.children.map((c: any) => (typeof c === 'string' ? c : textOf(c))).join('');
const page = () => textOf(tree.root);
const find = (label: string) =>
  tree.root.findAll(
    (n: any) =>
      typeof n.props.onPress === 'function' &&
      (n.props.accessibilityLabel === label ||
        n.props.accessibilityLabel?.startsWith(`${label},`) ||
        textOf(n) === label),
  );
const press = async (label: string) => {
  const [found] = find(label);
  if (!found) throw new Error(`Nothing to press: ${label}`);
  await act(async () => found.props.onPress());
  await settle();
};
const refetch = async () => {
  await act(async () => void (await client.refetchQueries()));
  await settle();
};
const sent = (path: string) =>
  mockFetch.mock.calls
    .filter(([url]) => url.includes(path))
    .map(([, { body }]) => body && JSON.parse(body));

beforeEach(() => {
  jest.clearAllMocks();
  storage = {};
  onClose = jest.fn();
  mockUsers = [];
  mockDesktop = true;
  Object.assign(mockGeo, { isAvailable: false, countryCode: 'IN' });
  client = new QueryClient({
    defaultOptions: { queries: { retryDelay: 0 }, mutations: { gcTime: Infinity } },
  });
  routes = {
    '/overview': () => reply(overview),
    '/crypto': () =>
      reply({
        coins: [
          { symbol: 'USDC', networks: NETWORKS },
          { symbol: 'ETH', networks: NETWORKS },
        ],
      }),
    '/crypto/address': () =>
      reply({
        ...{ address: ADDRESS, chain: 'BASE', networkName: 'Base', symbol: 'USDC' },
        ...{ minimumUsd: 1, chainId: 8453, tokenAddress: '0x8335' },
      }),
    '/crypto/deposits': () => reply({ deposits: [] }),
  };
  mockFetch.mockImplementation(async (url: string) => {
    const path = url.replace('https://api.test/accounts/v1/ai-api/guest', '').split('?')[0];
    if (!routes[path]) throw new Error(`Unexpected request: ${url}`);
    return routes[path]();
  });
  globals.fetch = mockFetch;
  globals.window = {
    location: { assign, pathname: '/ai-api-3/chat', search: '?credits=cancelled&utm_source=x' },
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
  setBrowserAiKey(null);
  Object.assign(globals, previous);
});

describe('by card', () => {
  it('sends the amount and the page to come back to, then leaves for Stripe', async () => {
    routes['/overview'] = () => reply({ ...overview, purchasedUsd: 10 });
    routes['/checkout'] = () => reply({ url: 'https://stripe.test/pay' });
    await open();
    await press('$25');
    await press('Continue to Stripe · $25');
    expect(sent('/checkout')).toEqual([{ amountUsd: 25, page: 'ai-api-3' }]);
    expect(JSON.parse(storage['solid-ai-key-top-up'])).toEqual({ purchasedUsd: 10, amountUsd: 25 });
    expect(assign).toHaveBeenCalledWith('https://stripe.test/pay');
  });

  it('stays when Stripe can’t be opened, and says why', async () => {
    routes['/checkout'] = () => reply({ message: 'You can buy up to $200 of credits a day.' }, 400);
    await open();
    await press('Continue to Stripe · $10');
    expect(page()).toContain('up to $200');
    expect(assign).not.toHaveBeenCalled();
  });

  it('stays off Stripe when the browser would lose the key', async () => {
    globals.window.localStorage.setItem = () => {
      throw new Error('blocked');
    };
    await open();
    await press('Continue to Stripe · $10');
    expect(page()).toContain('blocking storage');
    expect(assign).not.toHaveBeenCalled();
  });

  it('keeps to what was picked while Stripe is opening', async () => {
    const checkout = later(() => reply({ url: 'https://stripe.test/pay' }));
    routes['/checkout'] = checkout.route;
    await open();
    await press('Continue to Stripe · $10');
    expect(find('$25')[0].props.disabled).toBe(true);
    expect(find('Crypto')[0].props.disabled).toBe(true);
    checkout.answer();
    await settle();
    expect(assign).toHaveBeenCalledWith('https://stripe.test/pay');
  });

  it('does not leave for Stripe once the popup is closed', async () => {
    const checkout = later(() => reply({ url: 'https://stripe.test/pay' }));
    routes['/checkout'] = checkout.route;
    await open();
    await press('Continue to Stripe · $10');
    await act(async () => tree.unmount());
    checkout.answer();
    await settle();
    expect(assign).not.toHaveBeenCalled();
  });

  it('is the only way while the others are off', async () => {
    await open({ card: true, crypto: false, cashApp: false });
    expect(page()).toContain('Card, Apple Pay or Google Pay');
    expect(page()).not.toContain('Crypto');
    expect(page()).not.toContain('Solid balance');
    expect(page()).not.toContain('Cash App');
    expect(sent('/crypto')).toHaveLength(0);
  });
});

describe('with the first top-up bonus on', () => {
  const offered = {
    ...overview,
    bonusUsd: 0,
    firstTopUpBonus: { bonusUsd: 5, minimumUsd: 25 },
  };
  beforeEach(() => {
    routes['/overview'] = () => reply(offered);
  });

  it('starts at the least that earns it, and says what it comes to', async () => {
    routes['/checkout'] = () => reply({ url: 'https://stripe.test/pay' });
    await open();
    expect(page()).toContain('Get $5 extra on your first top-up of $25 or more.');
    expect(page()).toContain('Total API credit$30.00');
    await press('$10');
    expect(page()).not.toContain('Total API credit');
    await press('$50');
    expect(page()).toContain('Total API credit$55.00');
    await press('Continue to Stripe · $50');
    expect(JSON.parse(storage['solid-ai-key-top-up'])).toEqual({
      purchasedUsd: 0,
      amountUsd: 50,
      bonusUsd: 0,
    });
  });

  it('uses the amounts it is given, cents and all', async () => {
    routes['/overview'] = () =>
      reply({ ...offered, firstTopUpBonus: { bonusUsd: 7.5, minimumUsd: 40 } });
    await open();
    expect(page()).toContain('Get $7.50 extra on your first top-up of $40 or more.');
    expect(page()).toContain('Total API credit$57.50');
  });

  it('tells it along a crypto payment, and keeps the amount once it is gone', async () => {
    await open();
    await press('Crypto');
    expect(page()).toContain('Get $5 extra when your first deposit clears at $25 or more.');
    await press('Show address');
    expect(page()).toContain('The $5 bonus is added separately after confirmation.');
    expect(page()).toContain('25.00 USDC');

    const paid = { ...deposit, amount: '25.00' };
    routes['/crypto/deposits'] = () => reply({ deposits: [paid] });
    await refetch();
    expect(page()).toContain('Payment found');
    expect(page()).toContain('First top-up bonus+$5.00');

    routes['/crypto/deposits'] = () => reply({ deposits: [{ ...paid, addedUsd: 24.97 }] });
    await refetch();
    expect(page()).toContain('$29.97 will be added after confirmation.');

    // Taken up, so no longer offered.
    routes['/overview'] = () =>
      reply({ ...overview, purchasedUsd: 24.97, bonusUsd: 5, firstTopUpBonus: null });
    routes['/crypto/deposits'] = () =>
      reply({ deposits: [{ ...paid, state: 'added', addedUsd: 24.97, bonusUsd: 5 }] });
    await refetch();
    expect(page()).toContain('$29.97 added');
    expect(page()).toContain('Total API credit$29.97');
  });

  it.each([
    ['USDC', '25', 5],
    ['USDT', '25.000000000000000000', 5],
    // As a number this is 25.
    ['USDC', '24.999999999999999999', 0],
    ['ETH', '25', 0],
    ['USDC', 'unknown', 0],
    ['USDC', null, 0],
  ])('measures what was sent to the last digit: %s %s', (symbol, amount, bonusUsd) => {
    expect(firstTopUpBonusOnSent(offered.firstTopUpBonus, { symbol, amount })).toBe(bonusUsd);
  });

  it('does not change what is being sent when the offer ends meanwhile', async () => {
    await open();
    await press('Crypto');
    await press('Show address');
    routes['/overview'] = () => reply({ ...offered, firstTopUpBonus: null });
    await refetch();
    expect(page()).toContain('25.00 USDC');
    expect(page()).not.toContain('bonus');
  });

  it('is part of what a Solid balance payment adds', async () => {
    mockUsers = [{ selected: true, safeAddress: '0x5afe' }];
    mockBalance.mockResolvedValue(124_500_000n);
    await open();
    await press('Solid balance');
    expect(page()).toContain('First top-up bonus+$5.00');
    expect(page()).toContain('About $30.00');
    expect(page()).toContain('$99.50');
  });
});

describe('with crypto', () => {
  it('shows the address, sees the payment, and tells how it ends', async () => {
    await open();
    await press('Crypto');
    expect(page()).toContain('From $10, higher network fees');
    await press('Show address');
    expect(sent('/crypto/address')).toEqual([{ chain: 'BASE', symbol: 'USDC' }]);
    expect(page()).toContain('Send USDC on Base');
    expect(tree.root.findByType('QRCode').props.value).toBe(ADDRESS);
    expect(page()).toContain('10.00 USDC');
    expect(page()).toContain('Waiting for your payment');

    routes['/crypto/deposits'] = () => reply({ deposits: [deposit] });
    await refetch();
    expect(page()).toContain('Payment found');
    expect(page()).toContain('10.00 USDC received on Base');
    expect(page()).toContain(`We’ll email ${EMAIL}`);

    routes['/crypto/deposits'] = () =>
      reply({ deposits: [{ ...deposit, state: 'added', addedUsd: 9.98 }] });
    await refetch();
    expect(page()).toContain('$9.98 added');
    expect(pushApiKeyCreated).toHaveBeenCalledTimes(1);
    expect((logAiFirebaseEvent as jest.Mock).mock.calls).toEqual([['ai_topup']]);
    expect(page()).toContain('[added]');
    await press('Done');
    expect(onClose).toHaveBeenCalled();
    // Said once: not again on the page behind.
    expect(page()).toContain('[nothing]');
  });

  it('does not take an earlier payment for this one', async () => {
    routes['/crypto/deposits'] = () =>
      reply({ deposits: [{ ...deposit, id: 'old', state: 'added', addedUsd: 5 }] });
    await open();
    await press('Crypto');
    await press('Show address');
    await refetch();
    expect(page()).toContain('Waiting for your payment');
    expect(page()).toContain('[nothing]');
    expect(pushApiKeyCreated).not.toHaveBeenCalled();
    expect(logAiFirebaseEvent).not.toHaveBeenCalled();
  });

  it('keeps an earlier payment that is still on its way in sight', async () => {
    await open();
    await press('Crypto');
    await press('Show address');
    const { since } = readAiKeyDepositWatch()!;
    routes['/crypto/deposits'] = () => reply({ deposits: [deposit] });
    await refetch();
    await act(async () => tree.unmount());
    await open();
    await press('Crypto');
    await press('Show address');
    expect(readAiKeyDepositWatch()!.since).toBe(since);
    expect(page()).toContain('[confirming]');
    // It is not the one this popup waits for.
    expect(page()).toContain('Waiting for your payment');
  });

  it('asks a little more than the price of a coin that moves', async () => {
    routes['/crypto/address'] = () =>
      reply({
        ...{ address: ADDRESS, chain: 'BASE', networkName: 'Base', symbol: 'ETH' },
        ...{ minimumUsd: 1, chainId: 8453, tokenAddress: null },
      });
    await open();
    await press('Crypto');
    await press('ETH');
    await press('Show address');
    // 10 × 1.02 / 4000
    expect(page()).toContain('0.00255 ETH');
  });

  it('stays where the user went back to, when the address comes late', async () => {
    const address = later(() =>
      reply({
        ...{ address: ADDRESS, chain: 'BASE', networkName: 'Base', symbol: 'USDC' },
        ...{ minimumUsd: 1, chainId: 8453, tokenAddress: '0x8335' },
      }),
    );
    routes['/crypto/address'] = address.route;
    await open();
    await press('Crypto');
    await press('Show address');
    await press('Back');
    address.answer();
    await settle();
    expect(page()).toContain('Pay with');
    expect(page()).not.toContain('Send USDC on Base');
  });

  it('says so when the address could not be copied', async () => {
    jest.mocked(Clipboard.setStringAsync).mockResolvedValueOnce(false);
    await open();
    await press('Crypto');
    await press('Show address');
    await press('Copy the address');
    expect(find('Couldn’t copy. Try again')).not.toHaveLength(0);
    await press('Couldn’t copy. Try again');
    expect(find('Copied')).not.toHaveLength(0);
  });

  it('goes back a step at a time, and stays when an address can’t be had', async () => {
    routes['/crypto/address'] = () => reply({ message: 'Crypto payments are paused.' }, 503);
    await open();
    await press('Crypto');
    await press('Show address');
    expect(page()).toContain('Crypto payments are paused.');
    await press('Back');
    expect(page()).toContain('Pay with');
    await press('Continue with crypto');
    expect(page()).toContain('Pay with crypto');
    expect(page()).not.toContain('paused');
  });
});

describe('from the Solid balance', () => {
  const signIn = (usdc: bigint) => {
    mockUsers = [{ selected: true, safeAddress: '0x5afe' }];
    mockBalance.mockResolvedValue(usdc);
  };

  it('sends USDC to the account’s own address on Base', async () => {
    signIn(124_500_000n);
    mockSend.mockResolvedValue({});
    await open();
    expect(page()).toContain('$124.50 available');
    await press('Solid balance');
    expect(page()).toContain('$114.50');
    await press('Pay 10.00 USDC');
    expect(mockSend.mock.calls[0].slice(0, 2)).toEqual(['10.00', ADDRESS]);
    expect(page()).toContain('Payment sent');
    expect(page()).toContain('10.00 USDC sent on Base');
  });

  it('is not offered to pay more than there is', async () => {
    signIn(4_200_000n);
    await open();
    expect(page()).toContain('$4.20 available, not enough');
    expect(find('Solid balance')[0].props.disabled).toBe(true);
  });

  it('says when the balance could not be read, and reads it again', async () => {
    signIn(124_500_000n);
    mockBalance.mockRejectedValue(new Error('no answer'));
    await open();
    await settle();
    await press('Solid balance');
    expect(page()).toContain('We couldn’t read your Solid balance.');
    expect(find('Pay 10.00 USDC')[0].props.disabled).toBe(true);
    mockBalance.mockResolvedValue(124_500_000n);
    await press('Try again');
    expect(page()).not.toContain('We couldn’t read');
    expect(find('Pay 10.00 USDC')[0].props.disabled).toBe(false);
  });

  it('takes a payment that left as sent, whatever its receipt says', async () => {
    signIn(124_500_000n);
    mockSend.mockImplementation(async (_, __, ___, options) => {
      options.onBeforeBroadcast();
      options.onUserOpHash('0x1', 0n);
      throw new Error('Timed out waiting for the receipt');
    });
    await open();
    await press('Solid balance');
    await press('Pay 10.00 USDC');
    expect(page()).toContain('Payment sent');
  });

  it('says so when it was cancelled, or can’t be told', async () => {
    signIn(124_500_000n);
    mockSend.mockImplementation(async (_, __, ___, options) => {
      options.onBeforeBroadcast();
      throw new Error('User cancelled transaction');
    });
    await open();
    await press('Solid balance');
    await press('Pay 10.00 USDC');
    expect(page()).toContain('You cancelled the payment. Nothing was sent.');

    mockSend.mockImplementation(async (_, __, ___, options) => {
      options.onBeforeBroadcast();
      throw new Error('Network request failed');
    });
    await press('Pay 10.00 USDC');
    expect(page()).toContain('so you don’t pay twice');
  });

  it('comes back to where it was after logging in to Solid', async () => {
    let finish: () => void = () => undefined;
    mockLogin.mockImplementation(() => new Promise<void>(done => (finish = done)));
    await open();
    expect(page()).toContain('Log in to use it');
    await press('$25');
    await press('Solid balance');
    await press('Log in with passkey');
    // Not to the page as Stripe left it, which would say again what it said.
    expect(mockSetRedirectFrom).toHaveBeenCalledWith('/ai-api-3/chat?utm_source=x');

    // Storing the user mounts the whole app anew.
    await act(async () => tree.unmount());
    signIn(124_500_000n);
    finish();
    await open();
    expect(page()).toContain('Pay 25.00 USDC');
    await press('Back');
    expect(page()).toContain('Continue with Solid balance');
    expect(find('$25')[0].props.accessibilityState.checked).toBe(true);
  });

  it('leaves no redirect behind when that login fails', async () => {
    mockLogin.mockRejectedValue(new Error('no'));
    await open();
    await press('Solid balance');
    await press('Log in with passkey');
    expect(page()).toContain('User cancelled login');
    expect(mockSetRedirectFrom).toHaveBeenLastCalledWith(null);
  });
});

describe('with Cash App', () => {
  it('is only for the US', async () => {
    await open();
    expect(page()).not.toContain('Cash App');
  });

  it('shows its code, and sees the payment', async () => {
    Object.assign(mockGeo, { isAvailable: true, countryCode: 'US' });
    routes['/cash-app'] = () =>
      reply({
        invoice: 'lnbc1',
        cashAppUrl: 'https://cash.app/launch/lightning/lnbc1',
        expiresAt: new Date(Date.now() + 600_000).toISOString(),
      });
    await open();
    await press('Cash App');
    expect(sent('/cash-app')).toEqual([{ amountUsd: 10, countryCode: 'US' }]);
    expect(tree.root.findByType('QRCode').props.value).toContain('cash.app');
    routes['/crypto/deposits'] = () => reply({ deposits: [{ ...deposit, symbol: 'BTC' }] });
    await refetch();
    expect(page()).toContain('Payment found');
  });

  it('leaves the address of another way to pay alone, when its code comes late', async () => {
    Object.assign(mockGeo, { isAvailable: true, countryCode: 'US' });
    const invoice = later(() => reply({ invoice: 'lnbc1', cashAppUrl: null, expiresAt: null }));
    routes['/cash-app'] = invoice.route;
    await open();
    await press('Cash App');
    await press('Back');
    await press('Crypto');
    await press('Show address');
    invoice.answer();
    await settle();
    expect(page()).toContain('Send USDC on Base');
  });

  it('gives the link to copy when a phone can’t open Cash App', async () => {
    Object.assign(mockGeo, { isAvailable: true, countryCode: 'US' });
    mockDesktop = false;
    const openURL = jest.spyOn(Linking, 'openURL').mockRejectedValueOnce(new Error('no app'));
    routes['/cash-app'] = () =>
      reply({ invoice: 'lnbc1', cashAppUrl: 'https://cash.app/x', expiresAt: null });
    await open();
    await press('Cash App');
    await press('Open Cash App');
    expect(page()).toContain('We couldn’t open Cash App.');
    await press('Copy the payment link');
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith('https://cash.app/x');
    openURL.mockRestore();
  });

  it('offers another try once the request has expired', async () => {
    Object.assign(mockGeo, { isAvailable: true, countryCode: 'US' });
    routes['/cash-app'] = () =>
      reply({ invoice: 'lnbc1', cashAppUrl: null, expiresAt: '2026-01-01T00:00:00Z' });
    await open();
    await press('Cash App');
    expect(page()).toContain('This payment request has expired.');
    await press('Try again');
    expect(sent('/cash-app')).toHaveLength(2);
  });
});
