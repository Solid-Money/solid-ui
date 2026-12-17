import React from 'react';

import { QrPayStatus } from '@/components/Send/QrPay/QrPayStatus';
import { useQrPayStore } from '@/store/useQrPayStore';

import type { QrPayPayment } from '@/lib/types';
import type { PendingQrPayFunding } from '@/store/usePendingQrPayFundingStore';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

jest.mock('@/components/ui/text', () => ({ Text: 'Text' }));
jest.mock('@/components/ui/button', () => ({ Button: 'Button' }));
jest.mock('@/components/DepositStepper', () => ({ __esModule: true, default: 'DepositStepper' }));
jest.mock('@/components/NeedHelp', () => ({ __esModule: true, default: 'NeedHelp' }));
jest.mock('lucide-react-native', () => ({ Check: 'Check', Clock: 'Clock', XCircle: 'XCircle' }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@/components/Send/QrPay/QrPayRail', () => ({ RailLabel: 'RailLabel' }));
jest.mock('@/constants/chains', () => ({ CHAIN_NAMES: { 8453: 'Base', 122: 'Fuse' } }));
jest.mock('@/constants/path', () => ({ path: { ACTIVITY: '/activity' } }));
jest.mock('@/lib/utils', () => ({
  cn: (...classes: unknown[]) => classes.filter(Boolean).join(' '),
}));
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
jest.mock('@/hooks/useQrPay', () => ({
  settleQrPayFunding: (...args: unknown[]) => mockState.settle(...args),
  useApplyQrPayment: () => mockState.apply,
  useQrPayment: () => ({ data: mockState.polled }),
  useQrPayScanAgain: () => jest.fn(),
}));
jest.mock('@/store/useSendStore', () => ({
  useSendStore: (selector: (state: any) => unknown) => selector({ setModal: jest.fn() }),
}));
jest.mock('@/store/usePendingQrPayFundingStore', () => ({
  usePendingQrPayFundingStore: Object.assign(
    (selector: (state: any) => unknown) =>
      selector({ fundings: mockState.fundings, settled: mockState.settled }),
    { getState: () => ({ forget: mockState.forget, dismissSettled: mockState.dismissSettled }) },
  ),
}));

const TX_HASH = `0x${'ab'.repeat(32)}`;
const USER_OP_HASH = `0x${'cd'.repeat(32)}`;

const mockState: {
  polled?: QrPayPayment;
  fundings: Record<string, PendingQrPayFunding>;
  settled: Record<string, unknown>;
  settle: jest.Mock;
  apply: jest.Mock;
  forget: jest.Mock;
  dismissSettled: jest.Mock;
} = {
  fundings: {},
  settled: {},
  settle: jest.fn(),
  apply: jest.fn(),
  forget: jest.fn(),
  dismissSettled: jest.fn(),
};

/** What the phone remembers about a transfer it sent for pay-1. */
const pendingFor = (overrides: Partial<PendingQrPayFunding> = {}) => {
  mockState.fundings = {
    'pay-1': {
      paymentId: 'pay-1',
      txHash: TX_HASH,
      userId: 'user-1',
      chainId: 8453,
      sentAt: Date.now(),
      ...overrides,
    },
  };
};

const payment = (overrides: Partial<QrPayPayment> = {}): QrPayPayment => ({
  paymentId: 'pay-1',
  phase: 'awaiting_funds',
  currency: 'IDR',
  localAmount: '50000',
  merchantName: 'Warung Bu Sri',
  usdcAmount: '3.123456',
  chainId: 8453,
  tokenAddress: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
  collectAddress: '0x52908400098527886E0F7030069857D2E4169EE7',
  fundingDeadline: new Date(Date.now() + 15 * 60_000).toISOString(),
  createdAt: new Date().toISOString(),
  ...overrides,
});

let root: any;

const render = () => {
  act(() => {
    root = create(<QrPayStatus />);
  });
};

const texts = (): string[] =>
  root.root
    .findAll((node: any) => node.type === 'Text')
    .map((node: any) => [node.props.children].flat().join(''));

const stepper = () => root.root.find((node: any) => node.type === 'DepositStepper').props.rows;

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
  mockState.settle.mockResolvedValue(undefined);
  mockState.polled = undefined;
  mockState.fundings = {};
  mockState.settled = {};
  const store = useQrPayStore.getState();
  store.reset();
  store.setDecode({
    decodeId: 'dec-1',
    currency: 'IDR',
    rail: 'QRIS',
    merchantName: 'Warung Bu Sri',
  });
  store.setPayment(payment());
});

afterEach(() => {
  act(() => root?.unmount());
});

it('shows Paying… while the merchant isn’t paid yet', () => {
  useQrPayStore.getState().setFundingTxHash(TX_HASH);
  mockState.polled = payment({ phase: 'paying', fundingTxHash: TX_HASH });
  render();
  expect(texts()).toEqual(
    expect.arrayContaining(['Paying Warung Bu Sri', 'Keep this screen open to show the cashier.']),
  );
  expect(stepper().map((row: { state: string }) => row.state)).toEqual([
    'complete',
    'active',
    'pending',
  ]);
});

it('reports the transfer again when the backend hasn’t got it', () => {
  useQrPayStore.getState().setFundingTxHash(TX_HASH);
  pendingFor();
  mockState.polled = payment({ phase: 'awaiting_funds' });
  render();
  expect(mockState.settle).toHaveBeenCalledWith(mockState.fundings['pay-1']);
});

it('puts what the backend answers into the polled payment, so a timed-out one moves on', async () => {
  useQrPayStore.getState().setFundingTxHash(TX_HASH);
  pendingFor();
  mockState.polled = payment({ phase: 'expired' });
  mockState.settle.mockResolvedValue(payment({ phase: 'funded', fundingTxHash: TX_HASH }));
  await act(async () => {
    root = create(<QrPayStatus />);
  });
  expect(mockState.apply).toHaveBeenCalledWith(
    expect.objectContaining({ phase: 'funded', fundingTxHash: TX_HASH }),
  );
});

it('follows a transfer whose receipt never came, from its user operation', () => {
  pendingFor({ txHash: undefined, userOpHash: USER_OP_HASH });
  mockState.polled = payment({ phase: 'awaiting_funds' });
  render();
  expect(texts()).toContain('Paying Warung Bu Sri');
  expect(mockState.settle).toHaveBeenCalledWith(
    expect.objectContaining({ userOpHash: USER_OP_HASH }),
  );
});

it('forgets the pending report once the backend has the transfer', () => {
  useQrPayStore.getState().setFundingTxHash(TX_HASH);
  pendingFor();
  mockState.polled = payment({ phase: 'funded', fundingTxHash: TX_HASH });
  render();
  expect(mockState.settle).not.toHaveBeenCalled();
  expect(mockState.forget).toHaveBeenCalledWith('pay-1');
});

it('takes a payment settled away from it as shown', () => {
  mockState.settled = { 'pay-1': { paymentId: 'pay-1' } };
  mockState.polled = payment({ phase: 'funded', fundingTxHash: TX_HASH });
  render();
  expect(mockState.dismissSettled).toHaveBeenCalledWith('pay-1');
});

it('shows a receipt the cashier can check once paid', () => {
  useQrPayStore.getState().setFundingTxHash(TX_HASH);
  mockState.polled = payment({
    phase: 'paid',
    fundingTxHash: TX_HASH,
    orderId: 'OR-2412-ABCD',
    paidAt: '2026-12-10T14:32:07Z',
  });
  render();
  const shown = texts();
  expect(shown).toEqual(
    expect.arrayContaining(['Paid to Warung Bu Sri', 'OR-2412-ABCD', '3.123456 USDC']),
  );
  expect(shown.some(text => /^Rp\s?50\.000$/.test(text))).toBe(true);
  expect(shown.some(text => /^10 Dec 2026 · \d{2}:32:07$/.test(text))).toBe(true);
});

it('says the USDC is on its way back when the merchant’s bank declines', () => {
  useQrPayStore.getState().setFundingTxHash(TX_HASH);
  mockState.polled = payment({ phase: 'refunding', fundingTxHash: TX_HASH });
  render();
  const shown = texts();
  expect(shown).toContain('Payment didn’t go through');
  expect(shown.some(text => text.includes('3.123456 USDC is being returned'))).toBe(true);
  expect(stepper().map((row: { state: string }) => row.state)).toEqual([
    'complete',
    'failed',
    'active',
  ]);
});

it('names USDT, not USDC, for a payment sent in USDT', () => {
  useQrPayStore.getState().setFundingTxHash(TX_HASH);
  mockState.polled = payment({
    phase: 'refunding',
    fundingTxHash: TX_HASH,
    tokenSymbol: 'USDT',
    tokenAddress: '0xfde4C96c8593536E31F229EA8f37b2ADa2699bb2',
  });
  render();
  const shown = texts();
  expect(shown.some(text => text.includes('3.123456 USDT is being returned'))).toBe(true);
  expect(shown.some(text => text.includes('USDC'))).toBe(false);
  expect(stepper().map((row: { label: string }) => row.label)).toEqual([
    'USDT sent',
    'Warung Bu Sri wasn’t paid',
    'Returning your USDT',
  ]);
});

it('says nothing was taken when a payment times out unfunded', () => {
  mockState.polled = payment({ phase: 'expired' });
  render();
  expect(texts()).toEqual(
    expect.arrayContaining([
      'Payment timed out',
      'Warung Bu Sri wasn’t paid. Nothing was taken from your balance.',
    ]),
  );
});

it('keeps showing Paying… for an expired payment the USDC was sent for', () => {
  useQrPayStore.getState().setFundingTxHash(TX_HASH);
  mockState.polled = payment({ phase: 'expired' });
  render();
  expect(texts()).toContain('Paying Warung Bu Sri');
  expect(texts()).not.toContain('Payment timed out');
});
