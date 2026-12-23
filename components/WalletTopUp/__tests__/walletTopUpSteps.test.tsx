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
      reads: Object.fromEntries(
        estimationIds.map(id => [
          id,
          mockStatus.reads[id] ?? { status: null, readAt: 0, failedAt: 0 },
        ]),
      ),
      refetch: mockStatusRefetch,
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

/** What the status hook was last asked to watch, and what it answers for each. */
const mockStatus: {
  watching: string[];
  reads: Record<string, { status: string | null; readAt: number; failedAt: number }>;
} = { watching: [], reads: {} };
const mockStatusRefetch = jest.fn(async () => undefined);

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
  mockStatus.reads = {};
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
      };

      /** A clock that moves a second on each event, so "since the hold" is exact. */
      let clock = 1_000_000;
      let now: jest.SpyInstance;
      beforeEach(() => {
        clock = 1_000_000;
        now = jest.spyOn(Date, 'now').mockImplementation(() => clock);
      });
      afterEach(() => now.mockRestore());

      const expire = () => {
        clock += 1_000;
        act(() => root.root.findByType('WalletCheckout').props.handlers.onEstimationExpired());
      };

      /** A status read of `estimationId` lands (or fails), after the hold. */
      const read = (estimationId: string, status: string | null) => {
        clock += 1_000;
        const at = clock;
        const last = mockStatus.reads[estimationId] ?? { status: null, readAt: 0, failedAt: 0 };
        mockStatus.reads[estimationId] = status
          ? { status, readAt: at, failedAt: last.failedAt }
          : { ...last, failedAt: at };
        act(() => root.update(<WalletTopUpReview />));
      };

      it('hears from the payment once before showing a new checkout', () => {
        render(<WalletTopUpReview />);
        launchReturned({ via: 'closed' });
        expire();

        expect(mockQuote.mutate).not.toHaveBeenCalled();
        expect(mockStatusRefetch).toHaveBeenCalledTimes(1);
        expect(root.root.findAllByType('WalletCheckout')).toHaveLength(0);
        expect(texts()).toContain('Getting a new price…');

        read('est-1', 'quoted');
        expect(mockQuote.mutate).toHaveBeenCalledTimes(1);
      });

      it('opens the payment’s status instead when the read says it went through', () => {
        render(<WalletTopUpReview />);
        launchReturned({ via: 'closed' });
        expire();
        read('est-1', 'pending');

        expect(mockQuote.mutate).not.toHaveBeenCalled();
        expect(mockNavigate).toHaveBeenCalledWith(DEPOSIT_MODAL.OPEN_WALLET_TOPUP_STATUS);
        expect(useWalletTopUpStore.getState()).toMatchObject({
          estimationId: 'est-1',
          statusEntry: 'handoff',
        });
      });

      it('keeps watching the launched payment after the re-price, and opens its status', () => {
        render(<WalletTopUpReview />);
        launchReturned({ via: 'closed' });
        expire();
        read('est-1', 'quoted');
        const [, { onSuccess }] = mockQuote.mutate.mock.calls[0];
        act(() => onSuccess(QUOTE_2));

        // The checkout is the new quote's; the watch is still the launched one's.
        expect(root.root.findByType('WalletCheckout').props.checkout.estimationId).toBe('est-2');
        expect(mockStatus.watching).toEqual(['est-1']);

        read('est-1', 'confirmed');
        expect(mockNavigate).toHaveBeenCalledWith(DEPOSIT_MODAL.OPEN_WALLET_TOPUP_STATUS);
        expect(useWalletTopUpStore.getState()).toMatchObject({
          estimationId: 'est-1',
          receipt: { amount: '100.00', currency: 'USDC' },
          statusEntry: 'handoff',
          quote: null,
        });
      });

      it('keeps watching the first payment when the next tab is closed too', () => {
        render(<WalletTopUpReview />);
        launchReturned({ via: 'closed' });
        expire();
        read('est-1', 'quoted');
        const [, { onSuccess }] = mockQuote.mutate.mock.calls[0];
        act(() => onSuccess(QUOTE_2));
        launchReturned({ via: 'closed' });

        expect(mockStatus.watching).toEqual(['est-1', 'est-2']);

        // The second quote runs out: both are heard from before a third checkout.
        expire();
        read('est-2', 'quoted');
        expect(mockQuote.mutate).toHaveBeenCalledTimes(1);
        read('est-1', 'quoted');
        expect(mockQuote.mutate).toHaveBeenCalledTimes(2);

        // The first payment goes through after all: its status opens.
        read('est-1', 'pending');
        expect(mockNavigate).toHaveBeenCalledWith(DEPOSIT_MODAL.OPEN_WALLET_TOPUP_STATUS);
        expect(useWalletTopUpStore.getState()).toMatchObject({
          estimationId: 'est-1',
          receipt: { amount: '100.00', currency: 'USDC' },
          statusEntry: 'handoff',
        });
      });

      it('goes ahead with the re-price when the read fails', () => {
        render(<WalletTopUpReview />);
        launchReturned({ via: 'closed' });
        expire();
        read('est-1', null);

        expect(mockQuote.mutate).toHaveBeenCalledTimes(1);
      });

      it('stops watching a payment the status says expired unpaid', () => {
        render(<WalletTopUpReview />);
        launchReturned({ via: 'closed' });
        read('est-1', 'expired');

        expect(mockStatus.watching).toEqual([]);
        expect(texts().some((text: string) => text.includes('moves on by itself'))).toBe(false);
        expect(mockNavigate).not.toHaveBeenCalled();
      });
    });

    it('re-prices at once when no payment is being watched', () => {
      render(<WalletTopUpReview />);
      act(() => root.root.findByType('WalletCheckout').props.handlers.onEstimationExpired());

      expect(mockQuote.mutate).toHaveBeenCalledTimes(1);
      expect(mockStatusRefetch).not.toHaveBeenCalled();
    });
  });
});
