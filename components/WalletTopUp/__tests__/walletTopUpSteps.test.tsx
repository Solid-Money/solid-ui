import React from 'react';
import { TextInput } from 'react-native';

import { WalletTopUpAmount } from '@/components/WalletTopUp/WalletTopUpAmount';
import { WalletTopUpReview } from '@/components/WalletTopUp/WalletTopUpReview';
import { DEPOSIT_MODAL } from '@/constants/modals';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { track } from '@/lib/analytics';
import { useWalletTopUpStore } from '@/store/useWalletTopUpStore';

import type {
  WalletTopUpAvailability,
  WalletTopUpQuoteResponse,
  WalletTopUpSdkConfig,
} from '@/lib/types/wallet-topup';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

/**
 * The amount and review steps of the Apple Pay / Google Pay top-up: the amount
 * holds still while it is being priced, and the review never goes blank under a
 * quote it holds.
 */

jest.mock('expo-image', () => ({ Image: 'Image' }));
jest.mock('lucide-react-native', () => ({ ChevronDown: 'ChevronDown' }));
jest.mock('react-native-toast-message', () => ({ __esModule: true, default: { show: jest.fn() } }));
jest.mock('@/components/NeedHelp', () => 'NeedHelp');
jest.mock('@/components/ui/button', () => ({ Button: 'Button' }));
jest.mock('@/components/ui/text', () => ({ Text: 'Text' }));
jest.mock('@/components/WalletTopUp/WalletCheckout', () => 'WalletCheckout');
jest.mock('@/components/WalletTopUp/WalletTopUpNavigation', () => ({
  useWalletTopUpNavigation: () => mockNavigate,
}));
jest.mock('@/hooks/useWalletTopUp', () => ({
  useCreateWalletTopUpQuote: () => mockQuote,
  useWalletTopUpStatuses: (estimationIds: string[]) => {
    mockStatus.watching = estimationIds;
    return {
      statuses: Object.fromEntries(estimationIds.map(id => [id, mockStatus.statuses[id] ?? null])),
      readAfresh: () => mockReadAfresh(estimationIds),
    };
  },
}));
jest.mock('@/hooks/useWalletTopUpAvailability', () => ({
  useWalletTopUpAvailability: () => mockAvailability.current,
}));
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
jest.mock('@/lib/assets', () => ({ getAsset: (path: string) => path }));

const SDK: WalletTopUpSdkConfig = {
  webEnvironment: 'uat',
  mobileEnvironment: 'test',
  clientId: null,
};

const AVAILABILITY: WalletTopUpAvailability = {
  available: true,
  reason: 'ok',
  capabilityStatus: 'Active',
  sdk: SDK,
  provider: 'checkout',
  walletConfig: { apple_pay: {} },
  currencies: ['USD', 'EUR'],
  defaultCurrency: 'USD',
  limits: { USD: { min: '10.00', max: '500.00' }, EUR: { min: '10.00', max: '500.00' } },
  payoutTokens: { USD: 'USDC', EUR: 'EURC' },
};

const QUOTE: WalletTopUpQuoteResponse = {
  estimationId: 'est-1',
  provider: 'checkout',
  walletConfig: { apple_pay: {} },
  checkoutToken: 'token-1',
  checkoutTokenExpiresAt: 1_700_000_000,
  quote: {
    estimationId: 'est-1',
    sourceAmount: { amount: '101.50', currency: 'USD' },
    destinationAmount: { amount: '100.00', currency: 'USDC' },
    fee: null,
    rate: null,
    expiresAtMs: 1_700_000_000_000,
  },
  payout: { token: 'USDC', chainId: 8453, amount: '100.00' },
};

/**
 * What the status hook was last asked to watch, the status it last read for
 * each, and the fresh reads asked of it, each settled by the test.
 */
const mockStatus: {
  watching: string[];
  statuses: Record<string, string | null>;
  fresh: { ids: string[]; settle: (statuses: Record<string, string | null>) => void }[];
} = { watching: [], statuses: {}, fresh: [] };
const mockReadAfresh = jest.fn(
  (ids: string[]) =>
    new Promise<Record<string, string | null>>(resolve => {
      mockStatus.fresh.push({ ids, settle: resolve });
    }),
);

const mockNavigate = jest.fn();
const mockQuote = { mutate: jest.fn(), isPending: false };
const mockRefetch = jest.fn(async () => undefined);
const mockAvailability: { current: ReturnType<typeof availabilityResult> } = {
  current: undefined as any,
};

const availabilityResult = (checkoutSdk: WalletTopUpSdkConfig | undefined) => ({
  availability: checkoutSdk ? AVAILABILITY : undefined,
  isAvailable: !!checkoutSdk,
  isLoading: false,
  checkoutSdk,
  refetch: mockRefetch,
});

let root: any;
const render = (element: React.ReactElement) => {
  act(() => {
    root = create(element);
  });
};

const texts = () =>
  root.root
    .findAll((node: any) => node.type === 'Text' && typeof node.props.children === 'string')
    .map((node: any) => node.props.children);

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
  mockQuote.isPending = false;
  mockStatus.watching = [];
  mockStatus.statuses = {};
  mockStatus.fresh = [];
  mockAvailability.current = availabilityResult(SDK);
  useWalletTopUpStore.getState().reset();
  useWalletTopUpStore.getState().start('apple_pay', 'deposit');
});

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
});

describe('WalletTopUpAmount', () => {
  const amountInput = () => root.root.findByType(TextInput);
  const currencyButton = () =>
    root.root.findAllByProps({ accessibilityLabel: 'Get USDC. Change currency' })[0];

  it('takes an amount and a currency while nothing is being priced', () => {
    useWalletTopUpStore.getState().setAmount('100');
    render(<WalletTopUpAmount />);

    expect(amountInput().props.editable).toBe(true);
    expect(currencyButton().props.disabled).toBe(false);
  });

  it('holds the amount and the currency while the quote is on its way', () => {
    useWalletTopUpStore.getState().setAmount('100');
    mockQuote.isPending = true;
    render(<WalletTopUpAmount />);

    expect(amountInput().props.editable).toBe(false);
    expect(currencyButton().props.disabled).toBe(true);
  });
});

describe('WalletTopUpReview', () => {
  beforeEach(() => {
    useWalletTopUpStore.getState().setCurrency('USD');
    useWalletTopUpStore.getState().setAmount('100');
    useWalletTopUpStore.getState().setQuote(QUOTE);
  });

  it('shows the checkout with the SDK config it was loaded with', () => {
    render(<WalletTopUpReview />);

    expect(root.root.findByType('WalletCheckout').props.sdk).toBe(SDK);
    expect(texts()).toContain('100.00 USDC');
  });

  it("shows Solid's fee and what arrives after it, with the checkout still on the whole top-up", () => {
    const withFee: WalletTopUpQuoteResponse = {
      ...QUOTE,
      quote: {
        ...QUOTE.quote,
        solidFee: {
          amount: '0.50',
          currency: 'USD',
          rate: 0.005,
          tierName: 'core',
          waiveReason: null,
        },
      },
      payout: { ...QUOTE.payout, amount: '99.50' },
    };
    act(() => useWalletTopUpStore.getState().setQuote(withFee));
    render(<WalletTopUpReview />);

    expect(texts()).toEqual(
      expect.arrayContaining(['You get', '99.50 USDC', 'Solid fee', '$0.50']),
    );
    expect(texts()).not.toContain('100.00 USDC');
    expect(root.root.findByType('WalletCheckout').props.checkout).toBe(withFee);
    expect(useWalletTopUpStore.getState().receipt).toEqual({ amount: '99.50', currency: 'USDC' });
  });

  it("shows Solid's fee as free when the tier pays none", () => {
    act(() =>
      useWalletTopUpStore.getState().setQuote({
        ...QUOTE,
        quote: {
          ...QUOTE.quote,
          solidFee: {
            amount: '0.00',
            currency: 'USD',
            rate: 0,
            tierName: 'ultra',
            waiveReason: 'TierFree',
          },
        },
      }),
    );
    render(<WalletTopUpReview />);

    expect(texts()).toEqual(expect.arrayContaining(['Solid fee', 'Free', '100.00 USDC']));
  });

  it('shows no Solid fee row when none is charged', () => {
    render(<WalletTopUpReview />);

    expect(texts()).not.toContain('Solid fee');
  });

  it('says so, with a retry, rather than going blank when there is no SDK config', () => {
    mockAvailability.current = availabilityResult(undefined);
    render(<WalletTopUpReview />);

    expect(root.root.findAllByType('WalletCheckout')).toHaveLength(0);
    expect(texts()).toContain("We couldn't load Apple Pay right now.");

    act(() => root.root.findByType('Button').props.onPress());
    expect(mockRefetch).toHaveBeenCalledTimes(1);
    expect(mockQuote.mutate).toHaveBeenCalledWith(
      expect.objectContaining({ amount: '100.00', currency: 'USD', paymentMethod: 'apple_pay' }),
      expect.anything(),
    );
  });

  it('hides the checkout while a fresh quote is on its way, so the old one cannot be paid', () => {
    mockQuote.isPending = true;
    render(<WalletTopUpReview />);

    expect(root.root.findAllByType('WalletCheckout')).toHaveLength(0);
    expect(texts()).toContain('Getting a new price…');
  });

  it('keeps the error until the new quote is in, then shows the checkout again', () => {
    render(<WalletTopUpReview />);
    act(() => root.root.findByType('WalletCheckout').props.handlers.onLoadFailed('timeout'));
    expect(texts()).toContain("We couldn't load Apple Pay right now.");

    act(() => root.root.findByType('Button').props.onPress());
    // Still on the error, not on a checkout for the old quote.
    expect(texts()).toContain("We couldn't load Apple Pay right now.");
    expect(root.root.findAllByType('WalletCheckout')).toHaveLength(0);

    const [, { onSuccess }] = mockQuote.mutate.mock.calls[0];
    act(() => onSuccess(QUOTE));
    expect(texts()).not.toContain("We couldn't load Apple Pay right now.");
    expect(root.root.findAllByType('WalletCheckout')).toHaveLength(1);
  });

  describe('when the Custom Tab checkout (Android) comes back', () => {
    const launchReturned = (result: { via: 'return_link' | 'closed'; outcome?: string }) =>
      act(() => root.root.findByType('WalletCheckout').props.handlers.onLaunchReturned(result));

    it.each(['completed', 'pending', 'already_executed'])(
      'moves on to the status as executed when the page says %s',
      outcome => {
        useWalletTopUpStore.setState({ statusEntry: 'reconcile' });
        render(<WalletTopUpReview />);
        launchReturned({ via: 'return_link', outcome });

        expect(mockNavigate).toHaveBeenCalledWith(DEPOSIT_MODAL.OPEN_WALLET_TOPUP_STATUS);
        expect(useWalletTopUpStore.getState().statusEntry).toBe('executed');
      },
    );

    it('lets the status decide when the page says it failed, as the card may have been charged', () => {
      render(<WalletTopUpReview />);
      launchReturned({ via: 'return_link', outcome: 'failed' });

      expect(mockNavigate).toHaveBeenCalledWith(DEPOSIT_MODAL.OPEN_WALLET_TOPUP_STATUS);
      expect(useWalletTopUpStore.getState().statusEntry).toBe('reconcile');
    });

    it('stays, watching the status with the button still there, when the tab was just closed', () => {
      render(<WalletTopUpReview />);
      launchReturned({ via: 'closed' });

      expect(mockNavigate).not.toHaveBeenCalled();
      expect(root.root.findAllByType('WalletCheckout')).toHaveLength(1);
      expect(texts().some((text: string) => text.includes('moves on by itself'))).toBe(true);
      expect(track).toHaveBeenCalledWith(
        TRACKING_EVENTS.WALLET_TOPUP_LAUNCH_RETURNED,
        expect.objectContaining({ via: 'closed', estimation_id: 'est-1' }),
      );
      expect(mockStatus.watching).toEqual(['est-1']);
    });

    describe('and the quote has run out by then', () => {
      const QUOTE_2: WalletTopUpQuoteResponse = {
        ...QUOTE,
        estimationId: 'est-2',
        checkoutToken: 'token-2',
        quote: {
          ...QUOTE.quote,
          estimationId: 'est-2',
          destinationAmount: { amount: '99.80', currency: 'USDC' },
        },
        // With no Solid fee, the payout is the whole top-up, as the backend sends it.
        payout: { ...QUOTE.payout, amount: '99.80' },
      };

      const expire = () =>
        act(() => root.root.findByType('WalletCheckout').props.handlers.onEstimationExpired());

      /** A polled read of `estimationId` lands. */
      const land = (estimationId: string, status: string) => {
        mockStatus.statuses[estimationId] = status;
        act(() => root.update(<WalletTopUpReview />));
      };

      /** The latest fresh read settles with these statuses, as the cache now holds them. */
      const hear = async (statuses: Record<string, string>) => {
        const fresh = mockStatus.fresh[mockStatus.fresh.length - 1];
        Object.assign(mockStatus.statuses, statuses);
        await act(async () => fresh.settle(statuses));
        if (root) act(() => root.update(<WalletTopUpReview />));
      };

      /** The first quote's tab was closed, the quote ran out, and est-1 was still unpaid. */
      const repricedPastFirst = async () => {
        render(<WalletTopUpReview />);
        launchReturned({ via: 'closed' });
        expire();
        await hear({ 'est-1': 'quoted' });
        const [, { onSuccess }] = mockQuote.mutate.mock.calls[0];
        act(() => onSuccess(QUOTE_2));
      };

      it('hears from the payment, in a read made after the quote ran out, before a new checkout', async () => {
        render(<WalletTopUpReview />);
        launchReturned({ via: 'closed' });
        expire();

        expect(mockQuote.mutate).not.toHaveBeenCalled();
        expect(mockReadAfresh).toHaveBeenCalledTimes(1);
        expect(mockReadAfresh).toHaveBeenCalledWith(['est-1']);
        expect(root.root.findAllByType('WalletCheckout')).toHaveLength(0);
        expect(texts()).toContain('Getting a new price…');

        // A poll begun before the quote ran out does not count, however it lands.
        land('est-1', 'quoted');
        expect(mockQuote.mutate).not.toHaveBeenCalled();
        expect(texts()).toContain('Getting a new price…');

        await hear({ 'est-1': 'quoted' });
        expect(mockQuote.mutate).toHaveBeenCalledTimes(1);
      });

      it('opens the payment’s status instead when the read says it went through', async () => {
        render(<WalletTopUpReview />);
        launchReturned({ via: 'closed' });
        expire();
        await hear({ 'est-1': 'pending' });

        expect(mockQuote.mutate).not.toHaveBeenCalled();
        expect(mockNavigate).toHaveBeenCalledWith(DEPOSIT_MODAL.OPEN_WALLET_TOPUP_STATUS);
        expect(useWalletTopUpStore.getState()).toMatchObject({
          estimationId: 'est-1',
          statusEntry: 'handoff',
        });
      });

      it('drops the held re-price when the review is left before the read comes back', async () => {
        render(<WalletTopUpReview />);
        launchReturned({ via: 'closed' });
        expire();
        act(() => root.unmount());
        root = undefined;
        await hear({ 'est-1': 'quoted' });

        expect(mockQuote.mutate).not.toHaveBeenCalled();
      });

      it('keeps watching the launched payment after the re-price, and opens its status', async () => {
        await repricedPastFirst();

        // The checkout is the new quote's; the watch is still the launched one's.
        expect(root.root.findByType('WalletCheckout').props.checkout.estimationId).toBe('est-2');
        expect(mockStatus.watching).toEqual(['est-1']);

        land('est-1', 'confirmed');
        expect(mockNavigate).toHaveBeenCalledWith(DEPOSIT_MODAL.OPEN_WALLET_TOPUP_STATUS);
        expect(useWalletTopUpStore.getState()).toMatchObject({
          estimationId: 'est-1',
          receipt: { amount: '100.00', currency: 'USDC' },
          statusEntry: 'handoff',
          quote: null,
        });
      });

      it.each([
        ['completed', 'executed'],
        ['failed', 'reconcile'],
      ])(
        'opens the status for the next payment when its tab comes back %s after the first moved on',
        async (outcome, statusEntry) => {
          await repricedPastFirst();
          const nextHandlers = root.root.findByType('WalletCheckout').props.handlers;

          // The first payment goes through while the next one's tab is open.
          land('est-1', 'pending');
          expect(useWalletTopUpStore.getState().estimationId).toBe('est-1');

          act(() => nextHandlers.onLaunchReturned({ via: 'return_link', outcome }));
          expect(useWalletTopUpStore.getState()).toMatchObject({
            estimationId: 'est-2',
            receipt: { amount: '99.80', currency: 'USDC' },
            statusEntry,
          });
        },
      );

      it('keeps watching the first payment when the next tab is closed too', async () => {
        await repricedPastFirst();
        launchReturned({ via: 'closed' });

        expect(mockStatus.watching).toEqual(['est-1', 'est-2']);

        // The second quote runs out: both are heard from before a third checkout.
        expire();
        expect(mockReadAfresh).toHaveBeenLastCalledWith(['est-1', 'est-2']);
        expect(mockQuote.mutate).toHaveBeenCalledTimes(1);
        await hear({ 'est-1': 'quoted', 'est-2': 'quoted' });
        expect(mockQuote.mutate).toHaveBeenCalledTimes(2);

        // The first payment goes through after all: its status opens.
        land('est-1', 'pending');
        expect(mockNavigate).toHaveBeenCalledWith(DEPOSIT_MODAL.OPEN_WALLET_TOPUP_STATUS);
        expect(useWalletTopUpStore.getState()).toMatchObject({
          estimationId: 'est-1',
          receipt: { amount: '100.00', currency: 'USDC' },
          statusEntry: 'handoff',
        });
      });

      it('stops watching a payment the status says expired unpaid', () => {
        render(<WalletTopUpReview />);
        launchReturned({ via: 'closed' });
        land('est-1', 'expired');

        expect(mockStatus.watching).toEqual([]);
        expect(texts().some((text: string) => text.includes('moves on by itself'))).toBe(false);
        expect(mockNavigate).not.toHaveBeenCalled();
      });
    });

    it('re-prices at once when no payment is being watched', () => {
      render(<WalletTopUpReview />);
      act(() => root.root.findByType('WalletCheckout').props.handlers.onEstimationExpired());

      expect(mockQuote.mutate).toHaveBeenCalledTimes(1);
      expect(mockReadAfresh).not.toHaveBeenCalled();
    });
  });
});
