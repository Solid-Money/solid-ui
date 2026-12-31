import React from 'react';

import { WalletCheckout } from '@/components/WalletTopUp/WalletCheckout.android';
import {
  captureWalletTopUpReturn,
  resetWalletTopUpReturnForTests,
  WALLET_TOPUP_RETURN_URL,
} from '@/lib/walletTopUpReturn';

import type { WalletCheckoutHandlers } from '@/components/WalletTopUp/WalletCheckout.types';
import type { WalletTopUpQuoteResponse, WalletTopUpSdkConfig } from '@/lib/types/wallet-topup';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

/**
 * Android: Wirex's checkout opens in a Chrome Custom Tab, where Google Pay can
 * run, and the review hears how the tab came back.
 */

const mockBuildUrl = jest.fn(
  (..._args: unknown[]) => 'https://frames.example/wallet-checkout.html#t=secret',
);
const mockCanLoad = jest.fn((_environment: string) => true);
const mockOpenAuthSession = jest.fn();

jest.mock('expo-web-browser', () => ({
  openAuthSessionAsync: (...args: unknown[]) => mockOpenAuthSession(...args),
}));
jest.mock('@/components/ui/button', () => ({ Button: 'Button' }));
jest.mock('@/components/ui/text', () => ({ Text: 'Text' }));
jest.mock('@/components/WalletTopUp/WalletTopUpIcon', () => 'WalletTopUpIcon');
jest.mock('@/lib/wirexMobileWallet', () => ({
  canLoadWirexWallet: (environment: string) => mockCanLoad(environment),
  loadWirexMobileSdk: () => ({ buildWalletLaunchUrl: mockBuildUrl }),
  toWirexMobileConfig: ({ mobileEnvironment, clientId }: WalletTopUpSdkConfig) => ({
    environment: mobileEnvironment,
    clientId: clientId ?? undefined,
  }),
}));

const SDK: WalletTopUpSdkConfig = {
  webEnvironment: 'uat',
  mobileEnvironment: 'test',
  clientId: 'client-1',
};

const CHECKOUT: WalletTopUpQuoteResponse = {
  estimationId: 'est-1',
  provider: 'nuvei',
  walletConfig: { google_pay: {} },
  checkoutToken: 'token-1',
  checkoutTokenExpiresAt: 1_700_000_000,
  quote: {
    estimationId: 'est-1',
    sourceAmount: { amount: '10.50', currency: 'USD' },
    destinationAmount: { amount: '10.00', currency: 'USDC' },
    fee: { amount: '0.50', currency: 'USD' },
    rate: null,
    expiresAtMs: Date.now() + 10 * 60_000,
  },
  payout: { token: 'USDC', chainId: 8453, amount: '10.00' },
};

const makeHandlers = (): jest.Mocked<WalletCheckoutHandlers> => ({
  onSheetOpen: jest.fn(),
  onCancel: jest.fn(),
  onAttemptFailed: jest.fn(),
  onEstimationExpired: jest.fn(),
  onExecuted: jest.fn(),
  onExecuteFailed: jest.fn(),
  onLoadFailed: jest.fn(),
  onHandoffPending: jest.fn(),
  onLaunch: jest.fn(),
  onLaunchReturned: jest.fn(),
});

let root: any;
let handlers: jest.Mocked<WalletCheckoutHandlers>;

const render = (checkout = CHECKOUT) => {
  act(() => {
    root = create(<WalletCheckout sdk={SDK} checkout={checkout} handlers={handlers} />);
  });
};

const press = async () => {
  await act(async () => {
    await root.root.findByType('Button').props.onPress();
  });
};

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
  mockCanLoad.mockReturnValue(true);
  resetWalletTopUpReturnForTests();
  handlers = makeHandlers();
});

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
});

it('opens the checkout built by the SDK in a Custom Tab, with our return link', async () => {
  mockOpenAuthSession.mockResolvedValue({ type: 'dismiss' });
  render();
  await press();

  expect(mockBuildUrl).toHaveBeenCalledWith(
    { environment: 'test', clientId: 'client-1' },
    {
      checkoutToken: 'token-1',
      quote: {
        estimationId: 'est-1',
        sourceAmount: { amount: '10.50', currency: 'USD' },
        destinationAmount: { amount: '10.00', currency: 'USDC' },
        fee: { amount: '0.50', currency: 'USD' },
        rate: undefined,
        expiresAtMs: CHECKOUT.quote.expiresAtMs,
      },
      provider: 'nuvei',
      returnUrl: WALLET_TOPUP_RETURN_URL,
    },
  );
  expect(mockOpenAuthSession).toHaveBeenCalledWith(
    'https://frames.example/wallet-checkout.html#t=secret',
    WALLET_TOPUP_RETURN_URL,
    expect.objectContaining({ createTask: false }),
  );
  expect(handlers.onLaunch).toHaveBeenCalledTimes(1);
});

it('passes on what the page said when it sent the user back', async () => {
  mockOpenAuthSession.mockResolvedValue({
    type: 'success',
    url: `${WALLET_TOPUP_RETURN_URL}?estimation_id=est-1&outcome=completed`,
  });
  render();
  await press();

  expect(handlers.onLaunchReturned).toHaveBeenCalledTimes(1);
  expect(handlers.onLaunchReturned).toHaveBeenCalledWith({
    via: 'return_link',
    outcome: 'completed',
  });
});

it('says closed when the tab came back without the link, then the link when it arrives', async () => {
  mockOpenAuthSession.mockResolvedValue({ type: 'dismiss' });
  render();
  await press();
  expect(handlers.onLaunchReturned).toHaveBeenLastCalledWith({ via: 'closed' });

  act(() =>
    captureWalletTopUpReturn(`${WALLET_TOPUP_RETURN_URL}?estimation_id=est-1&outcome=pending`),
  );
  expect(handlers.onLaunchReturned).toHaveBeenLastCalledWith({
    via: 'return_link',
    outcome: 'pending',
  });

  // A second copy of the same link says nothing new.
  act(() =>
    captureWalletTopUpReturn(`${WALLET_TOPUP_RETURN_URL}?estimation_id=est-1&outcome=pending`),
  );
  expect(handlers.onLaunchReturned).toHaveBeenCalledTimes(2);
});

it('uses the link the system handed over while the tab was closing', async () => {
  mockOpenAuthSession.mockImplementation(async () => {
    captureWalletTopUpReturn(`${WALLET_TOPUP_RETURN_URL}?estimation_id=est-1&outcome=failed`);
    return { type: 'dismiss' };
  });
  render();
  await press();

  expect(handlers.onLaunchReturned).toHaveBeenCalledTimes(1);
  expect(handlers.onLaunchReturned).toHaveBeenCalledWith({ via: 'return_link', outcome: 'failed' });
});

it('ignores a return link for another top-up', async () => {
  mockOpenAuthSession.mockResolvedValue({ type: 'dismiss' });
  render();
  await press();
  act(() =>
    captureWalletTopUpReturn(`${WALLET_TOPUP_RETURN_URL}?estimation_id=est-9&outcome=completed`),
  );

  expect(handlers.onLaunchReturned).toHaveBeenCalledTimes(1);
  expect(handlers.onLaunchReturned).toHaveBeenCalledWith({ via: 'closed' });
});

it('reports a tab that would not open as a load failure', async () => {
  mockOpenAuthSession.mockRejectedValue(new Error('no browser'));
  render();
  await press();

  expect(handlers.onLoadFailed).toHaveBeenCalledWith('launch_failed');
  expect(handlers.onLaunchReturned).not.toHaveBeenCalled();
});

it('says it cannot load on a binary without the SDK, and shows no button', () => {
  mockCanLoad.mockReturnValue(false);
  render();

  expect(handlers.onLoadFailed).toHaveBeenCalledWith('not_loadable');
  expect(root.root.findAllByType('Button')).toHaveLength(0);
});

it('holds the re-price while the tab is open, and re-prices once it is back', async () => {
  jest.useFakeTimers();
  try {
    let close: (result: unknown) => void = () => undefined;
    mockOpenAuthSession.mockReturnValue(
      new Promise(resolve => {
        close = resolve;
      }),
    );
    render({ ...CHECKOUT, quote: { ...CHECKOUT.quote, expiresAtMs: Date.now() + 1_000 } });
    await act(async () => {
      root.root.findByType('Button').props.onPress();
    });

    // The quote runs out with the tab still open: the page is counting it down.
    act(() => {
      jest.advanceTimersByTime(5_000);
    });
    expect(handlers.onEstimationExpired).not.toHaveBeenCalled();

    await act(async () => {
      close({ type: 'dismiss' });
    });
    act(() => {
      jest.advanceTimersByTime(0);
    });
    expect(handlers.onLaunchReturned).toHaveBeenCalledWith({ via: 'closed' });
    expect(handlers.onEstimationExpired).toHaveBeenCalledTimes(1);
  } finally {
    jest.useRealTimers();
  }
});

it('re-prices a quote that runs out while the tab is closed', () => {
  jest.useFakeTimers();
  try {
    render({ ...CHECKOUT, quote: { ...CHECKOUT.quote, expiresAtMs: Date.now() + 1_000 } });
    act(() => {
      jest.advanceTimersByTime(1_000);
    });
    expect(handlers.onEstimationExpired).toHaveBeenCalledTimes(1);
  } finally {
    jest.useRealTimers();
  }
});
