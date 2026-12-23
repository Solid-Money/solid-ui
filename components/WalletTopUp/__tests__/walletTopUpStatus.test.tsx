import React from 'react';

import { WalletTopUpStatus } from '@/components/WalletTopUp/WalletTopUpStatus';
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
  useWalletTopUpNavigation: () => jest.fn(),
}));
jest.mock('@/hooks/useUser', () => ({ __esModule: true, default: () => ({ user: undefined }) }));
jest.mock('@/hooks/useWalletTopUp', () => ({
  useWalletTopUpStatus: () => ({ data: mockRecord.current }),
}));
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
jest.mock('@/lib/refreshAccountQueries', () => ({ refreshAccountQueries: jest.fn() }));
jest.mock('@/lib/refreshWalletActivity', () => ({ refreshWalletActivity: jest.fn() }));

const mockRecord: { current: WalletTopUpRecord | undefined } = { current: undefined };

const record = (status: WalletTopUpRecord['status']): WalletTopUpRecord => ({
  estimationId: 'est-1',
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

it('keeps an expired price to a new price, with no card tips', () => {
  mockRecord.current = record('expired');
  render();

  expect(texts()).toContain('Price expired');
  expect(texts()).not.toContain('What you can try');
  expect(root.root.findAllByType('NeedHelp')).toHaveLength(0);
});
