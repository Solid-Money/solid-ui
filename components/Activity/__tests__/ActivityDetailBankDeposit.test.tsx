import React from 'react';

import ActivityDetail from '@/app/(protected)/activity/[clientTxId]';
import { TransactionStatus, TransactionType } from '@/lib/types';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

/**
 * The activity detail screen for a Wirex bank deposit, as the bank deposit push
 * opens it: the Pending row says the user will be notified, and a lookup that
 * fails ends on "Transaction not found" rather than a spinner that never stops.
 *
 * Mocks are named `mock*` because jest.mock factories are hoisted above every
 * other binding and may only close over identifiers with that prefix.
 */
const CLIENT_TX_ID = 'wirex_bank_deposit_ea6fbc2c-b8da-4a7b-99d1-6a2220352d02';
const NOTE = "We'll notify you when it's in your balance";

let mockCachedActivities: Record<string, unknown>[] = [];
let mockBackendQuery: { data?: unknown; isLoading: boolean; isError: boolean } = {
  isLoading: false,
  isError: false,
};

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ clientTxId: CLIENT_TX_ID }),
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    dismissTo: jest.fn(),
    canGoBack: () => true,
  }),
}));
jest.mock('@tanstack/react-query', () => ({
  // Only the screen's own read of this activity is controlled; the card and
  // savings-sibling reads are disabled for a bank deposit.
  useQuery: (options: { queryKey: unknown[] }) =>
    options.queryKey[0] === 'activity-event' && options.queryKey[1] === CLIENT_TX_ID
      ? mockBackendQuery
      : { data: undefined, isLoading: false, isError: false },
}));
jest.mock('@sentry/react-native', () => ({ captureException: jest.fn() }));
jest.mock('react-native-toast-message', () => ({ show: jest.fn() }));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock(
  'lucide-react-native',
  () => new Proxy({}, { get: (_target, name) => (name === '__esModule' ? false : () => null) }),
);
jest.mock('@/assets/images/support-svg', () => () => null);
jest.mock('@/lib/assets', () => ({ getAsset: () => 1 }));
jest.mock('@/lib/getTokenIcon', () => ({ __esModule: true, default: () => undefined }));
// wagmi ships ESM only; its chains are viem's, which loads as CommonJS. The
// screen reaches the rest of wagmi only through the app's client setup.
jest.mock('wagmi/chains', () => jest.requireActual('viem/chains'));
jest.mock('@/lib/wagmi', () => ({ config: {} }));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@/lib/mmvkStorage', () => ({
  __esModule: true,
  default: () => ({ getItem: () => null, setItem: () => undefined, removeItem: () => undefined }),
}));
// Cross-chain sends only; it reaches the app's auth and storage at load.
jest.mock('@/lib/utils/cross-chain-send', () => ({ CROSS_CHAIN_NETWORKS: {}, NETWORK_ICONS: {} }));
jest.mock('@/components/Activity/ActivityStatusPill', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/components/Activity/ActivityTokenIcon', () => ({
  __esModule: true,
  default: () => null,
  getActivityBadge: () => undefined,
}));
jest.mock('@/components/Activity/CardActivityIcon', () => () => null);
jest.mock('@/components/Activity/CardCreditDetailsCard', () => () => null);
jest.mock('@/components/Activity/CashbackDetailsCard', () => () => null);
jest.mock('@/components/Activity/NotEnoughToPayCard', () => () => null);
jest.mock('@/components/Activity/SaveContactButton', () => () => null);
jest.mock('@/components/AiApi/AiApiChargeDetail', () => () => null);
jest.mock('@/components/Card/NewCardDetails/icons', () => ({ CashbackDiamondIcon: () => null }));
jest.mock('@/components/CopyToClipboard', () => () => null);
jest.mock('@/components/DepositStepper', () => () => null);
jest.mock('@/components/EstimatedTime', () => () => null);
jest.mock('@/components/Insights/CategoryIcon', () => () => null);
jest.mock('@/components/RenderTokenIcon', () => () => null);
jest.mock('@/components/ui/back-button', () => ({ BackButton: () => null }));
jest.mock('@/components/ui/button', () => ({ Button: () => null }));
jest.mock('@/components/ui/underline', () => ({ Underline: () => null }));
// The layout's own spinner is what "loading" looks like here.
jest.mock('@/components/PageLayout', () => {
  const { Text } = jest.requireActual('react-native');
  return function PageLayout({
    isLoading,
    children,
  }: {
    isLoading?: boolean;
    children: React.ReactNode;
  }) {
    return isLoading ? <Text>loading</Text> : children;
  };
});
jest.mock('@/hooks/useActivity', () => ({
  useActivity: () => ({ cachedActivities: mockCachedActivities, isLoading: false }),
}));
jest.mock('@/hooks/useCancelOnchainWithdraw', () => ({
  __esModule: true,
  default: () => ({ cancelOnchainWithdraw: jest.fn() }),
  getCancelWithdrawTarget: () => null,
}));
jest.mock('@/hooks/useCardDetails', () => ({ useCardDetails: () => ({ data: undefined }) }));
jest.mock('@/hooks/useCardProvider', () => ({ useCardProvider: () => ({ provider: undefined }) }));
jest.mock('@/hooks/useCardTransactions', () => ({
  cardTransactionQueryKey: (id: string | null) => ['card-transaction', id],
  useCardTransactionFromList: () => ({ transaction: undefined, isFetching: false }),
}));
jest.mock('@/hooks/useCashbacks', () => ({ useCashbacks: () => ({ data: [] }) }));
jest.mock('@/hooks/useContactNames', () => ({
  useContactNames: () => ({ contacts: new Map(), nameFor: () => undefined }),
}));
jest.mock('@/hooks/useTransactionReceiptPolling', () => ({
  useTransactionReceiptPolling: () => undefined,
}));
jest.mock('@/lib/api', () => ({ fetchActivityEvent: jest.fn(), getCardTransaction: jest.fn() }));
// The barrel reaches wagmi, AsyncStorage and the API client at load; the screen needs five helpers.
jest.mock('@/lib/utils', () => ({
  cn: (...classes: unknown[]) => classes.filter(value => typeof value === 'string').join(' '),
  eclipseAddress: (value: string) => value,
  formatNumber: (value: number) => String(value),
  toTitleCase: (word: string) => word.charAt(0).toUpperCase() + word.slice(1),
  withRefreshToken: (call: () => unknown) => call(),
}));
jest.mock('@/store/useSupportDrawerStore', () => ({ openSupportDrawer: jest.fn() }));

/** The bank deposit's feed row, waiting on Solid's payout wallet. */
const pendingBankDeposit = (overrides: Record<string, unknown> = {}) => ({
  clientTxId: CLIENT_TX_ID,
  title: 'Bank deposit',
  shortTitle: 'Bank deposit',
  type: TransactionType.WIREX_BANK_DEPOSIT,
  status: TransactionStatus.PROCESSING,
  amount: '500',
  symbol: 'EUR',
  timestamp: '1796059330',
  metadata: {
    source: 'wirex_bank',
    rail: 'SEPA',
    direction: 'inbound',
    payout: { state: 'awaiting_funds', since: '2026-12-02T10:00:00.000Z' },
  },
  ...overrides,
});

/** Every string the rendered screen shows. */
const shownText = (tree: { root: { findAll: (test: (node: unknown) => boolean) => unknown[] } }) =>
  tree.root
    .findAll(
      node => typeof (node as { props?: { children?: unknown } }).props?.children === 'string',
    )
    .map(node => (node as { props: { children: string } }).props.children);

async function renderScreen() {
  let tree: ReturnType<typeof create>;
  await act(async () => {
    tree = create(<ActivityDetail />);
  });
  return tree!;
}

beforeEach(() => {
  mockCachedActivities = [];
  mockBackendQuery = { isLoading: false, isError: false };
});

describe('activity detail for a Wirex bank deposit', () => {
  it('says the user will be notified while the deposit waits on the payout wallet', async () => {
    mockCachedActivities = [pendingBankDeposit()];

    const shown = shownText(await renderScreen());

    expect(shown).toContain('Pending');
    expect(shown).toContain(NOTE);
  });

  it('says nothing of a notification once the deposit is complete', async () => {
    mockCachedActivities = [
      pendingBankDeposit({ status: TransactionStatus.SUCCESS, metadata: { source: 'wirex_bank' } }),
    ];

    expect(shownText(await renderScreen())).not.toContain(NOTE);
  });

  it('shows the deposit fetched for a push that opened it with nothing cached', async () => {
    mockBackendQuery = { data: pendingBankDeposit(), isLoading: false, isError: false };

    expect(shownText(await renderScreen())).toContain(NOTE);
  });

  it('ends on "Transaction not found" when that lookup fails, not on a spinner', async () => {
    mockBackendQuery = { data: undefined, isLoading: false, isError: true };

    const shown = shownText(await renderScreen());

    expect(shown).not.toContain('loading');
    expect(shown.some(text => text.startsWith('We could not load this transaction'))).toBe(true);
  });

  it('keeps the spinner while the lookup is still running', async () => {
    mockBackendQuery = { data: undefined, isLoading: true, isError: false };

    // Each string is found twice: on the Text component and on the native node it renders.
    expect([...new Set(shownText(await renderScreen()))]).toEqual(['loading']);
  });
});

/**
 * Solid's fee on an Apple Pay / Google Pay top-up sits with the bank deposit's
 * fee rows, read the same way: same screen, same mocks.
 */
describe('activity detail for an Apple Pay / Google Pay top-up', () => {
  const topUp = (metadata: Record<string, unknown>) => ({
    clientTxId: CLIENT_TX_ID,
    title: 'Apple Pay top-up',
    shortTitle: 'Apple Pay',
    type: TransactionType.WIREX_WALLET_TOPUP,
    status: TransactionStatus.SUCCESS,
    // What arrived: the top-up less Solid's fee.
    amount: '99.5',
    symbol: 'USDC',
    timestamp: '1796059330',
    metadata: { source: 'wirex_wallet_topup', payoutToken: 'USDC', ...metadata },
  });

  it("shows the whole top-up and Solid's fee taken from it", async () => {
    mockCachedActivities = [
      topUp({
        topupAmount: '100.00',
        solidFeeAmount: '0.50',
        solidFeeCurrency: 'USD',
        solidFeeRate: 0.005,
      }),
    ];
    const text = shownText(await renderScreen());

    expect(text).toEqual(expect.arrayContaining(['Top-up', '$100.00', 'Fee', '$0.50']));
  });

  it('says a fee the tier does not pay is free on the plan', async () => {
    mockCachedActivities = [
      topUp({
        topupAmount: '100.00',
        solidFeeAmount: '0.00',
        solidFeeCurrency: 'USD',
        solidFeeWaiveReason: 'TierFree',
      }),
    ];
    const text = shownText(await renderScreen());

    expect(text).toEqual(expect.arrayContaining(['Fee', 'Free on your plan']));
  });

  it('shows no fee rows for a top-up made before the fee, or with none', async () => {
    mockCachedActivities = [topUp({})];
    const text = shownText(await renderScreen());

    expect(text).not.toContain('Fee');
    expect(text).not.toContain('Top-up');
  });
});
