import React from 'react';
import { parseUnits } from 'viem';

import { QrPayReview } from '@/components/Send/QrPay/QrPayReview';
import { SEND_MODAL } from '@/constants/modals';
import { TransactionType } from '@/lib/types';
import { useQrPayStore } from '@/store/useQrPayStore';

import type { QrPayPayment, QrPayQuote } from '@/lib/types';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

jest.mock('@/components/ui/text', () => ({ Text: 'Text' }));
jest.mock('@/components/ui/button', () => ({ Button: 'Button' }));
jest.mock('lucide-react-native', () => ({ Clock: 'Clock', Info: 'Info', Key: 'Key' }));
jest.mock('expo-crypto', () => ({ randomUUID: () => mockState.nextKey }));
jest.mock('@/components/Send/QrPay/QrPayRail', () => ({
  MerchantCard: 'MerchantCard',
  RailLabel: 'RailLabel',
}));
jest.mock('@/constants/chains', () => ({ CHAIN_NAMES: { 8453: 'Base', 122: 'Fuse' } }));
jest.mock('@/lib/utils', () => ({
  cn: (...classes: unknown[]) => classes.filter(Boolean).join(' '),
}));
jest.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ fetchQuery: mockState.fetchQuery }),
}));
jest.mock('@/hooks/useCashout', () => ({ useCashoutKycNavigate: () => jest.fn() }));
jest.mock('@/hooks/useQrPay', () => ({
  isQrPayNonceCurrent: (...args: unknown[]) => mockState.nonceCurrent(...args),
  QrPayNonceMovedError: class QrPayNonceMovedError extends Error {},
  qrPayQuoteQuery: (decodeId: string, amount: string) => ({ queryKey: [decodeId, amount] }),
  settleQrPayFunding: (...args: unknown[]) => mockState.report(...args),
  startQrPayFunding: (...args: unknown[]) => mockState.start(...args),
  useApplyQrPayment: () => mockState.applyPayment,
  useCreateQrPayment: () => ({ mutateAsync: mockState.createPayment }),
  useQrPayConfig: () => ({
    data: {
      currencies: [{ currency: 'IDR', rail: 'QRIS', country: 'Indonesia' }],
      chains: [
        { chainId: 8453, tokenSymbol: 'USDC' },
        { chainId: 122, tokenSymbol: 'USDC' },
      ],
      quoteTtlSeconds: 60,
    },
  }),
  useQrPayEntry: () => ({ startQrPay: mockState.startQrPay }),
  useQrPayScanAgain: () => jest.fn(),
  useQrPaySources: () => mockState.chains,
}));
jest.mock('@/hooks/useSend', () => ({
  __esModule: true,
  default: (props: { chainId: number; tokenAddress: string }) => {
    mockState.sendProps = props;
    return { send: mockState.send, totpModal: null };
  },
}));
jest.mock('@/hooks/useUser', () => ({
  __esModule: true,
  default: () => ({ user: { userId: 'user-1', safeAddress: SAFE } }),
}));
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
jest.mock('@/lib/errors', () => ({
  sanitizeTechnicalMessage: () => 'sanitized',
  showFailureSheet: (...args: unknown[]) => mockState.showFailureSheet(...args),
  toUserError: () => mockState.userError,
}));
jest.mock('@/store/useSendStore', () => ({
  useSendStore: (selector: (state: any) => unknown) => selector({ setModal: mockState.setModal }),
}));
jest.mock('@/store/useDepositStore', () => ({
  useDepositStore: { getState: () => ({ setModal: jest.fn() }) },
}));
jest.mock('@/store/useTransfiStore', () => ({
  useTransfiStore: (selector: (state: any) => unknown) => selector({ setError: jest.fn() }),
}));
jest.mock('@/store/usePendingQrPayFundingStore', () => ({
  usePendingQrPayFundingStore: {
    // The phone's records, as Review leaves them.
    getState: () => ({
      fundings: mockState.fundings,
      remember: (funding: { paymentId: string }) => {
        mockState.remember(funding);
        mockState.fundings[funding.paymentId] = funding;
      },
      forget: (paymentId: string) => {
        mockState.forget(paymentId);
        delete mockState.fundings[paymentId];
      },
      dismissSettled: mockState.dismissSettled,
    }),
  },
}));

const BASE_USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const FUSE_USDC = '0xc6Bc407706B7140EE8Eef2f86F9504651b63e7f9';
const BASE_USDT = '0xfde4C96c8593536E31F229EA8f37b2ADa2699bb2';
const FUSE_USDT = '0x3695Dd1D1D43B794C0B13eb8be8419Eb3ac22bf7';
const COLLECT = '0x52908400098527886E0F7030069857D2E4169EE7';
const SAFE = '0x1111111111111111111111111111111111111111';
const TX_HASH = `0x${'ab'.repeat(32)}`;
const USER_OP_HASH = `0x${'cd'.repeat(32)}`;

const mockState: {
  nextKey: string;
  chains: { chainId: number; symbol: string; tokenAddress: string; balanceWei?: bigint }[];
  fetchQuery: jest.Mock;
  report: jest.Mock;
  start: jest.Mock;
  forget: jest.Mock;
  fundings: Record<string, unknown>;
  nonceCurrent: jest.Mock;
  dismissSettled: jest.Mock;
  applyPayment: jest.Mock;
  createPayment: jest.Mock;
  send: jest.Mock;
  sendProps?: { chainId: number; tokenAddress: string };
  showFailureSheet: jest.Mock;
  setModal: jest.Mock;
  remember: jest.Mock;
  startQrPay: jest.Mock;
  userError: { nothingSent?: boolean; silent: boolean; code: string };
} = {
  nextKey: 'key-1',
  chains: [],
  fetchQuery: jest.fn(),
  report: jest.fn(),
  start: jest.fn(),
  forget: jest.fn(),
  fundings: {},
  nonceCurrent: jest.fn(),
  dismissSettled: jest.fn(),
  applyPayment: jest.fn(),
  createPayment: jest.fn(),
  send: jest.fn(),
  showFailureSheet: jest.fn(),
  setModal: jest.fn(),
  remember: jest.fn(),
  startQrPay: jest.fn(),
  userError: { silent: false, code: 'UNKNOWN' },
};

const quote = (overrides: Partial<QrPayQuote> = {}): QrPayQuote => ({
  quoteId: 'quote-1',
  currency: 'IDR',
  localAmount: '50000',
  usdcAmount: '3.123456',
  totalFee: 1500,
  expiresAt: new Date(Date.now() + 60_000).toISOString(),
  ...overrides,
});

const payment = (overrides: Partial<QrPayPayment> = {}): QrPayPayment => ({
  paymentId: 'pay-1',
  phase: 'awaiting_funds',
  currency: 'IDR',
  localAmount: '50000',
  merchantName: 'Warung Bu Sri',
  usdcAmount: '3.123456',
  chainId: 8453,
  tokenAddress: BASE_USDC,
  collectAddress: COLLECT,
  fundingDeadline: new Date(Date.now() + 15 * 60_000).toISOString(),
  createdAt: new Date().toISOString(),
  ...overrides,
});

let root: any;

const render = () => {
  act(() => {
    root = create(<QrPayReview />);
  });
};

/** Every string rendered inside <Text>. */
const texts = (): string[] =>
  root.root
    .findAll((node: any) => node.type === 'Text')
    .map((node: any) => [node.props.children].flat().join(''));

const payButton = () =>
  root.root.find((node: any) => node.type === 'Button' && node.props.variant === 'brand');

const pressPay = async () => {
  await act(async () => {
    await payButton().props.onPress();
  });
};

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
  mockState.fundings = {};
  mockState.nextKey = 'key-1';
  mockState.userError = { silent: false, code: 'UNKNOWN' };
  mockState.chains = [
    { chainId: 8453, symbol: 'USDC', tokenAddress: BASE_USDC, balanceWei: parseUnits('20', 6) },
    { chainId: 122, symbol: 'USDC', tokenAddress: FUSE_USDC, balanceWei: parseUnits('100', 6) },
  ];
  mockState.report.mockResolvedValue(payment({ phase: 'funded', fundingTxHash: TX_HASH }));
  mockState.send.mockResolvedValue({ transactionHash: TX_HASH });
  mockState.start.mockResolvedValue({
    kind: 'ready',
    block: '1000',
    nonce: 7n,
    elsewhere: [],
    paid: [],
  });
  mockState.nonceCurrent.mockResolvedValue(true);
  const store = useQrPayStore.getState();
  store.reset();
  store.setDecode({
    decodeId: 'dec-1',
    currency: 'IDR',
    rail: 'QRIS',
    merchantName: 'Warung Bu Sri',
    bankName: 'Bank Central Asia',
  });
  store.setLocalAmount('50000');
  store.setQuote(quote());
});

afterEach(() => {
  act(() => root?.unmount());
});

it('shows the merchant’s amount, the USDC it costs and how long the price holds', () => {
  render();
  const shown = texts();
  expect(shown).toEqual(
    expect.arrayContaining(['You pay Warung Bu Sri', '3.123456 USDC from your wallet']),
  );
  expect(shown.some(text => /^Rp\s?50\.000$/.test(text))).toBe(true);
  expect(shown.some(text => /^Price held for (0:5\d|1:00)$/.test(text))).toBe(true);
  expect(shown).toContain('Bank Central Asia');
  expect(shown).toContain('USDC on Base');
});

it('opens the payment, sends exactly the quoted USDC to the address it returns, and reports the tx hash', async () => {
  mockState.createPayment.mockResolvedValue(payment());
  render();
  await pressPay();

  expect(mockState.createPayment).toHaveBeenCalledWith({
    quoteId: 'quote-1',
    chainId: 8453,
    tokenSymbol: 'USDC',
    idempotencyKey: 'key-1',
  });
  expect(mockState.sendProps).toEqual(
    expect.objectContaining({ chainId: 8453, tokenAddress: BASE_USDC }),
  );
  expect(mockState.send).toHaveBeenCalledWith(
    '3.123456',
    COLLECT,
    expect.objectContaining({
      type: TransactionType.QR_PAYMENT,
      title: 'Paid Warung Bu Sri',
      metadata: expect.objectContaining({ paymentId: 'pay-1', currency: 'IDR' }),
    }),
    expect.objectContaining({ onUserOpHash: expect.any(Function) }),
  );
  expect(mockState.remember).toHaveBeenCalledWith(
    expect.objectContaining({ paymentId: 'pay-1', txHash: TX_HASH, userId: 'user-1' }),
  );
  // Through the settlement queue, with the record as kept.
  expect(mockState.report).toHaveBeenCalledWith(
    expect.objectContaining({ paymentId: 'pay-1', txHash: TX_HASH, userId: 'user-1' }),
  );
  expect(mockState.setModal).toHaveBeenCalledWith(SEND_MODAL.OPEN_QR_PAY_STATUS);
  expect(useQrPayStore.getState().fundingTxHash).toBe(TX_HASH);
  // The backend's answer goes where the status screen polls it.
  expect(mockState.applyPayment).toHaveBeenCalledWith(
    expect.objectContaining({ paymentId: 'pay-1', phase: 'funded' }),
  );
});

it('keeps the user operation before the receipt, so a lost receipt can still be found', async () => {
  mockState.createPayment.mockResolvedValue(payment());
  mockState.send.mockImplementation(
    async (_amount: string, _to: string, _activity: unknown, options: any) => {
      options.onUserOpHash(USER_OP_HASH, 7n);
      throw new Error('receipt wait failed');
    },
  );
  mockState.userError = { silent: false, code: 'RECEIPT_TIMEOUT', nothingSent: false };
  render();
  await pressPay();

  // With what settling it by the Safe's nonce takes, should the receipt never come.
  expect(mockState.remember).toHaveBeenCalledWith(
    expect.objectContaining({
      paymentId: 'pay-1',
      userOpHash: USER_OP_HASH,
      userId: 'user-1',
      sender: SAFE,
      nonce: '7',
      block: '1000',
    }),
  );
  // It may land: the status screen follows it, and Pay is never offered again.
  expect(mockState.setModal).toHaveBeenCalledWith(SEND_MODAL.OPEN_QR_PAY_STATUS);
  expect(mockState.showFailureSheet).not.toHaveBeenCalled();
  expect(mockState.send).toHaveBeenCalledTimes(1);
});

/** A send that fails after the transfer was handed to the bundler. */
const failsAfterHandover = (error: Error) =>
  mockState.send.mockImplementation(
    async (_amount: string, _to: string, _activity: unknown, options: any) => {
      options.onBeforeBroadcast();
      throw error;
    },
  );

it('records the transfer before the bundler can have it, so a lost answer still leaves it', async () => {
  mockState.createPayment.mockResolvedValue(payment());
  failsAfterHandover(new Error('Network request failed'));
  mockState.userError = { silent: false, code: 'NETWORK_OFFLINE', nothingSent: undefined };
  render();
  await pressPay();

  expect(mockState.start).toHaveBeenCalledWith(8453, SAFE);
  // Sent with the nonce it was recorded with.
  expect(mockState.send.mock.calls[0][3]).toEqual(expect.objectContaining({ nonce: 7n }));
  expect(mockState.remember).toHaveBeenCalledWith(
    expect.objectContaining({ paymentId: 'pay-1', sender: SAFE, nonce: '7', block: '1000' }),
  );
  expect(mockState.remember.mock.calls[0][0].userOpHash).toBeUndefined();
  // It may have gone out: kept for the reconciler, and Pay stays off.
  expect(mockState.forget).not.toHaveBeenCalled();
  expect(payButton().props.disabled).toBe(true);
});

it('holds a new payment while an earlier one may still be going through', async () => {
  mockState.createPayment.mockResolvedValue(payment());
  mockState.start.mockResolvedValue({ kind: 'held', paid: [] });
  render();
  await pressPay();
  expect(mockState.send).not.toHaveBeenCalled();
  expect(mockState.showFailureSheet).toHaveBeenCalledWith(
    expect.objectContaining({ message: expect.stringContaining('earlier payment') }),
    expect.objectContaining({ title: 'Payment not sent', onRetry: expect.any(Function) }),
  );
});

it('shows an earlier payment that turned out to have gone through, before sending anything', async () => {
  mockState.createPayment.mockResolvedValue(payment());
  const earlier = payment({ paymentId: 'pay-0', merchantName: 'Toko Lama', phase: 'funded' });
  mockState.start.mockResolvedValue({ kind: 'held', paid: [earlier] });
  render();
  await pressPay();
  expect(mockState.send).not.toHaveBeenCalled();
  expect(mockState.applyPayment).toHaveBeenCalledWith(earlier);
  // Funded, not paid yet: the merchant is still being paid.
  expect(mockState.showFailureSheet).toHaveBeenCalledWith(
    expect.objectContaining({
      message: expect.stringContaining('Toko Lama was sent and is being paid to the merchant.'),
    }),
    expect.objectContaining({ title: 'Earlier payment sent', onRetry: expect.any(Function) }),
  );
  expect(mockState.showFailureSheet.mock.calls[0][0].message).not.toContain('went through');
  // Shown even while another earlier one holds Pay, and only once.
  expect(mockState.showFailureSheet.mock.calls[0][0].message).toContain(
    'Another earlier payment is still being confirmed.',
  );
  expect(mockState.dismissSettled).toHaveBeenCalledWith('pay-0');
  // The flow keeps its own payment.
  expect(useQrPayStore.getState().payment?.paymentId).toBe('pay-1');
});

it('says an earlier payment went through only once the merchant is paid', async () => {
  mockState.createPayment.mockResolvedValue(payment());
  const earlier = payment({ paymentId: 'pay-0', merchantName: 'Toko Lama', phase: 'paid' });
  mockState.start.mockResolvedValue({
    kind: 'ready',
    block: '1000',
    nonce: 7n,
    elsewhere: [],
    paid: [earlier],
  });
  render();
  await pressPay();
  expect(mockState.send).not.toHaveBeenCalled();
  expect(mockState.showFailureSheet).toHaveBeenCalledWith(
    expect.objectContaining({ message: expect.stringContaining('Toko Lama went through.') }),
    expect.objectContaining({ title: 'Earlier payment went through' }),
  );
});

it('follows this payment when its own earlier transfer turns out to have paid it', async () => {
  mockState.createPayment.mockResolvedValue(payment());
  mockState.start.mockResolvedValue({
    kind: 'ready',
    block: '1000',
    nonce: 7n,
    elsewhere: [],
    paid: [payment({ phase: 'funded' }), payment({ paymentId: 'pay-0', phase: 'paid' })],
  });
  render();
  await pressPay();
  expect(mockState.send).not.toHaveBeenCalled();
  expect(useQrPayStore.getState().payment?.phase).toBe('funded');
  expect(mockState.setModal).toHaveBeenCalledWith(SEND_MODAL.OPEN_QR_PAY_STATUS);
  // Status shows this one only: the other earlier payment is kept for the
  // next press to show.
  expect(mockState.dismissSettled).toHaveBeenCalledWith('pay-1');
  expect(mockState.dismissSettled).not.toHaveBeenCalledWith('pay-0');
});

it('tells the user of an unsettled payment on another network, and pays only if they choose to', async () => {
  mockState.createPayment.mockResolvedValue(payment());
  mockState.start.mockResolvedValue({
    kind: 'ready',
    block: '1000',
    nonce: 7n,
    elsewhere: [122],
    paid: [],
  });
  render();
  await pressPay();
  expect(mockState.send).not.toHaveBeenCalled();
  const [error, context] = mockState.showFailureSheet.mock.calls[0];
  expect(error.message).toContain('An earlier payment on Fuse');
  expect(context.retryLabel).toBe('Pay anyway');

  await act(async () => {
    context.onRetry();
    await new Promise(resolve => setTimeout(resolve, 0));
  });
  expect(mockState.send).toHaveBeenCalledTimes(1);
});

it('opens no payment from “Pay anyway” once Review was discarded', async () => {
  mockState.createPayment.mockResolvedValue(payment());
  mockState.start.mockResolvedValue({
    kind: 'ready',
    block: '1000',
    nonce: 7n,
    elsewhere: [122],
    paid: [],
  });
  render();
  await pressPay();
  const [, context] = mockState.showFailureSheet.mock.calls[0];
  // The drawer is closed while the sheet animates out.
  act(() => useQrPayStore.getState().reset());
  await act(async () => {
    context.onRetry();
    await new Promise(resolve => setTimeout(resolve, 0));
  });
  expect(mockState.createPayment).toHaveBeenCalledTimes(1);
  expect(mockState.send).not.toHaveBeenCalled();
});

it('signs nothing when Review is discarded while the nonce is checked', async () => {
  let current: (value: boolean) => void = () => undefined;
  mockState.createPayment.mockResolvedValue(payment());
  mockState.nonceCurrent.mockReturnValue(new Promise(resolve => (current = resolve)));
  let signed = false;
  mockState.send.mockImplementation(
    async (_amount: string, _to: string, _activity: unknown, options: any) => {
      await options.onBeforeBroadcast();
      signed = true;
      return { transactionHash: TX_HASH };
    },
  );
  render();
  let pressed: Promise<void> | undefined;
  await act(async () => {
    pressed = payButton().props.onPress();
    await new Promise(resolve => setTimeout(resolve, 0));
  });
  act(() => useQrPayStore.getState().reset());
  await act(async () => {
    current(true);
    await pressed;
  });
  expect(signed).toBe(false);
  expect(mockState.remember).not.toHaveBeenCalled();
  expect(mockState.showFailureSheet).not.toHaveBeenCalled();
  expect(mockState.setModal).not.toHaveBeenCalledWith(SEND_MODAL.OPEN_QR_PAY_STATUS);
});

it('runs the checks again, sending nothing, when the nonce moved before broadcast', async () => {
  mockState.createPayment.mockResolvedValue(payment());
  mockState.nonceCurrent.mockResolvedValueOnce(false);
  // The checks run again read the nonce the earlier transfer moved it to.
  mockState.start
    .mockResolvedValueOnce({ kind: 'ready', block: '1000', nonce: 7n, elsewhere: [], paid: [] })
    .mockResolvedValueOnce({ kind: 'ready', block: '1001', nonce: 8n, elsewhere: [], paid: [] });
  const { QrPayNonceMovedError } = jest.requireMock('@/hooks/useQrPay');
  mockState.send.mockImplementationOnce(
    async (_amount: string, _to: string, _activity: unknown, options: any) => {
      await options.onBeforeBroadcast();
      return { transactionHash: TX_HASH };
    },
  );
  mockState.send.mockImplementationOnce(
    async (_amount: string, _to: string, _activity: unknown, options: any) => {
      await options.onBeforeBroadcast();
      return { transactionHash: TX_HASH };
    },
  );
  render();
  await act(async () => {
    await payButton().props.onPress();
    await new Promise(resolve => setTimeout(resolve, 0));
  });
  // The first try stopped before broadcast, recording nothing; the checks ran
  // again and the second went out.
  expect(QrPayNonceMovedError).toBeDefined();
  expect(mockState.start).toHaveBeenCalledTimes(2);
  expect(mockState.send).toHaveBeenCalledTimes(2);
  expect(mockState.nonceCurrent).toHaveBeenNthCalledWith(1, 8453, SAFE, 7n);
  expect(mockState.nonceCurrent).toHaveBeenNthCalledWith(2, 8453, SAFE, 8n);
  expect(mockState.send.mock.calls[1][3]).toEqual(expect.objectContaining({ nonce: 8n }));
  expect(mockState.remember).toHaveBeenCalledTimes(2);
  expect(mockState.showFailureSheet).not.toHaveBeenCalled();
});

it('sends nothing, and offers a retry, when the nonce can’t be confirmed before broadcast', async () => {
  mockState.createPayment.mockResolvedValue(payment());
  mockState.nonceCurrent.mockResolvedValue(undefined);
  mockState.send.mockImplementation(
    async (_amount: string, _to: string, _activity: unknown, options: any) => {
      await options.onBeforeBroadcast();
      return { transactionHash: TX_HASH };
    },
  );
  render();
  await pressPay();
  expect(mockState.remember).not.toHaveBeenCalled();
  expect(mockState.start).toHaveBeenCalledTimes(1);
  const [error, context] = mockState.showFailureSheet.mock.calls[0];
  expect(error.message).toContain('Nothing was sent');
  expect(context).toEqual(
    expect.objectContaining({ title: 'Payment not sent', onRetry: expect.any(Function) }),
  );
  expect(payButton().props.disabled).toBe(false);
});

it('offers a retry for a failure before the transfer was handed over', async () => {
  mockState.createPayment.mockResolvedValue(payment());
  mockState.send.mockRejectedValue(new Error('TOTP verification failed'));
  mockState.userError = { silent: false, code: 'UNKNOWN', nothingSent: undefined };
  render();
  await pressPay();
  expect(mockState.remember).not.toHaveBeenCalled();
  expect(payButton().props.disabled).toBe(false);
  expect(mockState.showFailureSheet).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({ title: 'Payment not sent', onRetry: expect.any(Function) }),
  );
});

it('sends nothing when the network can’t be read first, and offers a retry', async () => {
  mockState.createPayment.mockResolvedValue(payment());
  mockState.start.mockResolvedValue({ kind: 'unreachable', paid: [] });
  render();
  await pressPay();
  expect(mockState.send).not.toHaveBeenCalled();
  expect(mockState.showFailureSheet).toHaveBeenCalledWith(
    expect.objectContaining({ message: expect.stringContaining('Nothing was sent') }),
    expect.objectContaining({ title: 'Payment not sent', onRetry: expect.any(Function) }),
  );
});

it('doesn’t reopen Status when Review was discarded while the transfer went out', async () => {
  let land: (value: { transactionHash: string }) => void = () => undefined;
  mockState.createPayment.mockResolvedValue(payment());
  mockState.send.mockReturnValue(new Promise(resolve => (land = resolve)));
  render();
  let pressed: Promise<void> | undefined;
  await act(async () => {
    pressed = payButton().props.onPress();
    await new Promise(resolve => setTimeout(resolve, 0));
  });
  act(() => useQrPayStore.getState().reset());
  await act(async () => {
    land({ transactionHash: TX_HASH });
    await pressed;
  });
  // Still recorded and reported — through the settlement queue, which keeps
  // the answer for the next payment to show — but no screen is reopened for a
  // flow that is gone.
  expect(mockState.remember).toHaveBeenCalledWith(expect.objectContaining({ txHash: TX_HASH }));
  expect(mockState.report).toHaveBeenCalledWith(
    expect.objectContaining({ paymentId: 'pay-1', txHash: TX_HASH }),
  );
  expect(mockState.setModal).not.toHaveBeenCalledWith(SEND_MODAL.OPEN_QR_PAY_STATUS);
  expect(useQrPayStore.getState().fundingTxHash).toBeUndefined();
});

it('leaves a newer payment alone when an earlier one’s report comes back late', async () => {
  let answer: (value: QrPayPayment) => void = () => undefined;
  mockState.createPayment.mockResolvedValue(payment());
  mockState.report.mockReturnValue(new Promise(resolve => (answer = resolve)));
  render();
  await pressPay();
  // Another payment has started by the time the first report returns.
  act(() => useQrPayStore.getState().setPayment(payment({ paymentId: 'pay-2' })));
  await act(async () => {
    answer(payment({ phase: 'funded', fundingTxHash: TX_HASH }));
    await new Promise(resolve => setTimeout(resolve, 0));
  });
  expect(mockState.applyPayment).toHaveBeenCalledWith(
    expect.objectContaining({ paymentId: 'pay-1', phase: 'funded' }),
  );
  expect(useQrPayStore.getState().payment?.paymentId).toBe('pay-2');
});

it('drops a refreshed price for a code that is no longer on Review', async () => {
  let price: (value: QrPayQuote) => void = () => undefined;
  mockState.fetchQuery.mockReturnValue(new Promise(resolve => (price = resolve)));
  useQrPayStore
    .getState()
    .setQuote(quote({ expiresAt: new Date(Date.now() - 1000).toISOString() }));
  render();
  // Review is left and another code scanned while the refresh is out.
  act(() =>
    useQrPayStore.getState().setDecode({
      decodeId: 'dec-2',
      currency: 'IDR',
      rail: 'QRIS',
      merchantName: 'Toko Lain',
    }),
  );
  await act(async () => {
    price(quote({ quoteId: 'quote-old' }));
    await new Promise(resolve => setTimeout(resolve, 0));
  });
  expect(useQrPayStore.getState().quote).toBeNull();
});

it('signs nothing for a payment opened after Review was discarded', async () => {
  let open: (value: QrPayPayment) => void = () => undefined;
  mockState.createPayment.mockReturnValue(new Promise<QrPayPayment>(resolve => (open = resolve)));
  render();
  let pressed: Promise<void> | undefined;
  act(() => {
    pressed = payButton().props.onPress();
  });
  // The drawer is closed while the payment is being opened.
  act(() => useQrPayStore.getState().reset());
  await act(async () => {
    open(payment());
    await pressed;
  });
  expect(mockState.send).not.toHaveBeenCalled();
  expect(useQrPayStore.getState().payment).toBeNull();
});

it('pays from Fuse when only Fuse covers the amount', async () => {
  mockState.chains[0].balanceWei = parseUnits('1', 6);
  mockState.createPayment.mockResolvedValue(payment({ chainId: 122, tokenAddress: FUSE_USDC }));
  render();
  await pressPay();
  expect(mockState.createPayment).toHaveBeenCalledWith(expect.objectContaining({ chainId: 122 }));
  expect(mockState.send).toHaveBeenCalled();
});

it('retries a dropped request with the same idempotency key', async () => {
  mockState.createPayment.mockRejectedValueOnce(new TypeError('Network request failed'));
  render();
  await pressPay();
  expect(mockState.send).not.toHaveBeenCalled();
  const [, context] = mockState.showFailureSheet.mock.calls[0];
  expect(context).toEqual(expect.objectContaining({ action: 'qr_pay', title: 'Payment not sent' }));

  mockState.nextKey = 'key-2';
  mockState.createPayment.mockResolvedValue(payment());
  await act(async () => {
    context.onRetry();
    await new Promise(resolve => setTimeout(resolve, 0));
  });
  expect(mockState.createPayment).toHaveBeenLastCalledWith(
    expect.objectContaining({ idempotencyKey: 'key-1' }),
  );
  expect(mockState.send).toHaveBeenCalledTimes(1);
});

it('sends nothing when the payment asks for a different amount than the quote', async () => {
  mockState.createPayment.mockResolvedValue(payment({ usdcAmount: '3.2' }));
  render();
  await pressPay();
  expect(mockState.send).not.toHaveBeenCalled();
  expect(mockState.showFailureSheet).toHaveBeenCalledWith(
    expect.objectContaining({ message: expect.stringContaining('Nothing was sent') }),
    expect.objectContaining({ title: 'Payment not sent' }),
  );
});

it('never sends twice for a payment that is already funded', async () => {
  mockState.createPayment.mockResolvedValue(payment({ phase: 'funded', fundingTxHash: TX_HASH }));
  render();
  await pressPay();
  expect(mockState.send).not.toHaveBeenCalled();
  expect(mockState.setModal).toHaveBeenCalledWith(SEND_MODAL.OPEN_QR_PAY_STATUS);
});

it('offers a retry only when nothing left the wallet', async () => {
  mockState.createPayment.mockResolvedValue(payment());
  failsAfterHandover(new Error('bundler timeout'));
  mockState.userError = { silent: false, code: 'TIMEOUT', nothingSent: undefined };
  render();
  await pressPay();
  const [, context] = mockState.showFailureSheet.mock.calls[0];
  expect(context.onRetry).toBeUndefined();
  expect(context.title).toBeUndefined();
  expect(mockState.report).not.toHaveBeenCalled();
});

it('keeps Pay off after a send that may have gone out', async () => {
  mockState.createPayment.mockResolvedValue(payment());
  failsAfterHandover(new Error('Network request failed'));
  mockState.userError = { silent: false, code: 'NETWORK_OFFLINE', nothingSent: undefined };
  render();
  await pressPay();

  expect(payButton().props.disabled).toBe(true);
  expect(texts()).toContain(
    'We can’t tell yet whether this payment went out. Check Activity before you pay again.',
  );
  // A new price doesn't clear it.
  act(() => useQrPayStore.getState().setQuote(quote({ quoteId: 'quote-2' })));
  await pressPay();
  expect(mockState.send).toHaveBeenCalledTimes(1);
});

it('lets the user pay again when nothing was sent', async () => {
  mockState.createPayment.mockResolvedValue(payment());
  failsAfterHandover(new Error('insufficient funds'));
  mockState.userError = { silent: false, code: 'INSUFFICIENT_FUNDS', nothingSent: true };
  render();
  await pressPay();
  expect(payButton().props.disabled).toBe(false);
  // Its record goes with it: nothing is left to settle.
  expect(mockState.forget).toHaveBeenCalledWith('pay-1');
  expect(mockState.showFailureSheet).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({ title: 'Payment not sent', onRetry: expect.any(Function) }),
  );
});

it('asks for more USDC, without splitting across networks, when no one chain covers it', () => {
  mockState.chains = [
    { chainId: 8453, symbol: 'USDC', tokenAddress: BASE_USDC, balanceWei: parseUnits('2', 6) },
    { chainId: 122, symbol: 'USDC', tokenAddress: FUSE_USDC, balanceWei: parseUnits('2', 6) },
  ];
  render();
  const shown = texts();
  // Both lack the same; Base is tried first.
  expect(shown).toContain('You need 1.123456 USDC more on Base');
  expect(
    shown.some(text => text.startsWith('Your balance is 4.00 USDC across Base and Fuse')),
  ).toBe(true);
  expect(payButton().props.disabled).toBe(true);
});

it('sends the user to verification when TransFi needs KYC first', async () => {
  const { TransfiError } = jest.requireActual('@/lib/transfiErrors');
  mockState.createPayment.mockRejectedValue(
    new TransfiError(
      'TRANSFI_KYC_REQUIRED',
      'complete_kyc',
      'Verify your identity to continue.',
      412,
    ),
  );
  render();
  await pressPay();
  expect(mockState.startQrPay).toHaveBeenCalled();
  expect(mockState.send).not.toHaveBeenCalled();
});

describe('paying in USDT', () => {
  const usdtFirst = () => {
    mockState.chains = [
      { chainId: 8453, symbol: 'USDC', tokenAddress: BASE_USDC, balanceWei: parseUnits('1', 6) },
      { chainId: 8453, symbol: 'USDT', tokenAddress: BASE_USDT, balanceWei: parseUnits('10', 6) },
      { chainId: 122, symbol: 'USDC', tokenAddress: FUSE_USDC, balanceWei: parseUnits('50', 6) },
      { chainId: 122, symbol: 'USDT', tokenAddress: FUSE_USDT, balanceWei: parseUnits('0', 6) },
    ];
  };

  it('pays in USDT on Base when Base USDC doesn’t cover it, before trying Fuse', async () => {
    usdtFirst();
    mockState.createPayment.mockResolvedValue(
      payment({ tokenSymbol: 'USDT', tokenAddress: BASE_USDT }),
    );
    render();
    const shown = texts();
    expect(shown).toEqual(
      expect.arrayContaining(['3.123456 USDT from your wallet', 'USDT on Base']),
    );
    expect(shown.some(text => text.startsWith('Your USDT goes to our payment partner'))).toBe(true);

    await pressPay();
    expect(mockState.createPayment).toHaveBeenCalledWith({
      quoteId: 'quote-1',
      chainId: 8453,
      tokenSymbol: 'USDT',
      idempotencyKey: 'key-1',
    });
    expect(mockState.sendProps).toEqual(
      expect.objectContaining({ chainId: 8453, tokenAddress: BASE_USDT, tokenSymbol: 'USDT' }),
    );
    expect(mockState.send).toHaveBeenCalledWith(
      '3.123456',
      COLLECT,
      expect.anything(),
      expect.anything(),
    );
  });

  it('sends nothing when the payment comes back in another coin than the one picked', async () => {
    usdtFirst();
    mockState.createPayment.mockResolvedValue(payment());
    render();
    await pressPay();
    expect(mockState.send).not.toHaveBeenCalled();
    expect(mockState.showFailureSheet).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'This payment asked for a token other than USDT. Nothing was sent.',
      }),
      expect.objectContaining({
        title: 'Payment not sent',
        details: expect.objectContaining({ token: 'USDT' }),
      }),
    );
  });

  it('opens a new payment, not the last one, when the coin picked changes', async () => {
    usdtFirst();
    useQrPayStore
      .getState()
      .setAttempt({ idempotencyKey: 'key-usdc', chainId: 8453, tokenSymbol: 'USDC' });
    mockState.createPayment.mockResolvedValue(
      payment({ tokenSymbol: 'USDT', tokenAddress: BASE_USDT }),
    );
    render();
    await pressPay();
    expect(mockState.createPayment).toHaveBeenCalledWith(
      expect.objectContaining({ tokenSymbol: 'USDT', idempotencyKey: 'key-1' }),
    );
  });

  it('counts USDC and USDT together, but asks for more when no one coin covers it', () => {
    mockState.chains = [
      { chainId: 8453, symbol: 'USDC', tokenAddress: BASE_USDC, balanceWei: parseUnits('1', 6) },
      { chainId: 8453, symbol: 'USDT', tokenAddress: BASE_USDT, balanceWei: parseUnits('2', 6) },
      { chainId: 122, symbol: 'USDC', tokenAddress: FUSE_USDC, balanceWei: parseUnits('1', 6) },
      { chainId: 122, symbol: 'USDT', tokenAddress: FUSE_USDT, balanceWei: parseUnits('0', 6) },
    ];
    render();
    const shown = texts();
    // The 2 USDT on Base lacks least: 1.12 more of anything else would not be enough.
    expect(shown).toContain('You need 1.123456 USDT more on Base');
    expect(shown).toContain(
      'Your balance is 4.00 USDC and USDT across Base and Fuse. A payment is sent in one coin from one network.',
    );
    expect(payButton().props.disabled).toBe(true);
  });

  it('names USDT when an earlier USDT payment is being returned', async () => {
    mockState.createPayment.mockResolvedValue(payment());
    const earlier = payment({
      paymentId: 'pay-0',
      merchantName: 'Toko Lama',
      phase: 'refunding',
      tokenSymbol: 'USDT',
      tokenAddress: BASE_USDT,
    });
    mockState.start.mockResolvedValue({ kind: 'held', paid: [earlier] });
    render();
    await pressPay();
    expect(mockState.showFailureSheet).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining('Its USDT is on its way back to you.'),
      }),
      expect.anything(),
    );
  });
});
