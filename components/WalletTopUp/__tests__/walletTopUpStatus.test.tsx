import React from 'react';

import { WalletTopUpStatus } from '@/components/WalletTopUp/WalletTopUpStatus';
import { DEPOSIT_MODAL } from '@/constants/modals';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { track } from '@/lib/analytics';
import { refreshAccountQueries } from '@/lib/refreshAccountQueries';
import { refreshWalletActivity } from '@/lib/refreshWalletActivity';
import { WALLET_TOPUP_ENTRY } from '@/lib/walletTopUp';
import { useWalletTopUpStore } from '@/store/useWalletTopUpStore';

import type { WalletTopUpRecord } from '@/lib/types/wallet-topup';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

/**
 * The status step's failure screens: a failed payment says what to try, an
 * expired price does not.
 */

jest.mock('lucide-react-native', () => ({ Check: 'Check', Clock: 'Clock', XCircle: 'XCircle' }));
jest.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({}) }));
jest.mock('@/components/DepositStepper', () => 'DepositStepper');
jest.mock('@/components/NeedHelp', () => 'NeedHelp');
jest.mock('@/components/ui/button', () => ({ Button: 'Button' }));
jest.mock('@/components/ui/text', () => ({ Text: 'Text' }));
jest.mock('@/components/WalletTopUp/WalletTopUpNavigation', () => ({
  useWalletTopUpNavigation: () => mockNavigate,
}));
jest.mock('@/hooks/useUser', () => ({
  __esModule: true,
  default: () => ({ user: mockUser.current }),
}));
jest.mock('@/hooks/useWalletTopUp', () => ({
  useWalletTopUpStatus: (estimationId: string | null) => ({
    data: (estimationId && mockRecord.byId[estimationId]) || mockRecord.current,
  }),
}));
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
jest.mock('@/lib/refreshAccountQueries', () => ({
  refreshAccountQueries: jest.fn(() => Promise.resolve()),
}));
jest.mock('@/lib/refreshWalletActivity', () => ({
  refreshWalletActivity: jest.fn(() => Promise.resolve()),
}));

const mockNavigate = jest.fn();

/** The record the status hook answers: by estimation when given, else `current`. */
const mockRecord: {
  current: WalletTopUpRecord | undefined;
  byId: Record<string, WalletTopUpRecord>;
} = { current: undefined, byId: {} };
const mockUser: { current: { userId: string; safeAddress: string } | undefined } = {
  current: undefined,
};

const record = (
  status: WalletTopUpRecord['status'],
  estimationId = 'est-1',
): WalletTopUpRecord => ({
  estimationId,
  status,
  wirexStatus: null,
  payoutStatus: 'none',
  payoutTxHash: null,
  amount: '10.00',
  currency: 'USD',
  token: 'USDC',
  sourceAmount: '10.50',
  sourceCurrency: 'USD',
  paymentMethod: 'apple_pay',
  createdAt: '2026-12-23T00:00:00.000Z',
  updatedAt: '2026-12-23T00:00:00.000Z',
});

let root: any;
const render = () => {
  act(() => {
    root = create(<WalletTopUpStatus />);
  });
};

const texts = (): string[] =>
  root.root
    .findAll((node: any) => node.type === 'Text' && typeof node.props.children === 'string')
    .map((node: any) => node.props.children as string);

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
  mockRecord.current = undefined;
  mockRecord.byId = {};
  mockUser.current = undefined;
  useWalletTopUpStore.getState().reset();
  useWalletTopUpStore.getState().start('apple_pay', 'deposit');
});

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
});

it('says the payment was not approved, what to try, and where to get help', () => {
  mockRecord.current = record('failed');
  render();

  expect(texts()).toContain("Top-up didn't go through");
  expect(texts()).toContain('What you can try');
  expect(texts().some(text => text.includes('a card issued in the country you live in'))).toBe(
    true,
  );
  expect(texts().some(text => text.includes('You can change the card in Apple Pay'))).toBe(true);
  expect(root.root.findAllByType('NeedHelp')).toHaveLength(1);
});

/** The label of each button, top to bottom. */
const buttons = (): string[] =>
  root.root
    .findAllByType('Button')
    .map((button: any) => button.findByType('Text').props.children as string);
const button = (label: string) =>
  root.root
    .findAllByType('Button')
    .find((node: any) => node.findByType('Text').props.children === label);

it('leads a declined payment to another way to deposit, with trying again second', () => {
  mockRecord.current = record('failed');
  render();

  expect(buttons()).toEqual(['Deposit another way', 'Try again', 'Close']);
  expect(texts().some(text => text.includes('in a few minutes'))).toBe(false);
});

it('goes back to where the row was for another way to deposit, done with this top-up', () => {
  mockRecord.current = record('failed');
  useWalletTopUpStore.setState({ estimationId: 'est-1' });
  render();

  act(() => button('Deposit another way').props.onPress());
  expect(track).toHaveBeenCalledWith(TRACKING_EVENTS.WALLET_TOPUP_DEPOSIT_ANOTHER_WAY, {
    estimation_id: 'est-1',
    payment_method: 'apple_pay',
    source: 'deposit',
  });
  expect(mockNavigate).toHaveBeenCalledWith(WALLET_TOPUP_ENTRY);
  expect(useWalletTopUpStore.getState().estimationId).toBeNull();
});

it('takes the card again to a new amount from "Try again"', () => {
  mockRecord.current = record('failed');
  useWalletTopUpStore.setState({ estimationId: 'est-1' });
  render();

  act(() => button('Try again').props.onPress());
  expect(track).toHaveBeenCalledWith(TRACKING_EVENTS.WALLET_TOPUP_TRY_AGAIN, {
    estimation_id: 'est-1',
    payment_method: 'apple_pay',
    source: 'deposit',
  });
  expect(mockNavigate).toHaveBeenCalledWith(DEPOSIT_MODAL.OPEN_WALLET_TOPUP_AMOUNT);
});

it('keeps an expired price to a new price, with no card tips', () => {
  mockRecord.current = record('expired');
  render();

  expect(texts()).toContain('Price expired');
  expect(texts()).not.toContain('What you can try');
  expect(buttons()).toEqual(['Start again', 'Close']);
  expect(root.root.findAllByType('NeedHelp')).toHaveLength(0);
});

describe('reporting the outcome', () => {
  const RECEIPT = { amount: '10.00', currency: 'USDC' };
  const show = (estimationId: string) =>
    act(() => {
      useWalletTopUpStore.getState().endCheckout('executed', { estimationId, receipt: RECEIPT });
    });

  beforeEach(() => {
    mockUser.current = { userId: 'user-1', safeAddress: '0xsafe' };
  });

  it('reports each top-up once, also when a late checkout moves the screen on to another', () => {
    mockRecord.byId = { 'est-1': record('failed', 'est-1'), 'est-2': record('pending', 'est-2') };
    show('est-1');
    render();

    expect(track).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith(
      TRACKING_EVENTS.WALLET_TOPUP_FAILED,
      expect.objectContaining({ estimation_id: 'est-1' }),
    );

    // The next payment's tab comes back: the same screen now reads est-2.
    show('est-2');
    expect(track).toHaveBeenCalledTimes(1);

    mockRecord.byId['est-2'] = record('completed', 'est-2');
    act(() => root.update(<WalletTopUpStatus />));

    expect(track).toHaveBeenCalledTimes(2);
    expect(track).toHaveBeenLastCalledWith(
      TRACKING_EVENTS.WALLET_TOPUP_COMPLETED,
      expect.objectContaining({ estimation_id: 'est-2' }),
    );
    expect(refreshAccountQueries).toHaveBeenCalledTimes(1);
    expect(refreshWalletActivity).toHaveBeenCalledTimes(1);

    // Polls that say the same again, or a look back at est-1, report nothing more.
    act(() => root.update(<WalletTopUpStatus />));
    show('est-1');
    expect(track).toHaveBeenCalledTimes(2);
    expect(refreshAccountQueries).toHaveBeenCalledTimes(1);
  });
});
