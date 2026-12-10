import { reportQrPayFunding, settleQrPayFunding } from '@/lib/qrPayFunding';
import { TRANSFI_ERROR_CODE, TransfiError } from '@/lib/transfiErrors';
import {
  PENDING_QR_PAY_USER_OP_TTL_MS,
  PendingQrPayFunding,
  usePendingQrPayFundingStore,
} from '@/store/usePendingQrPayFundingStore';

jest.mock('@/lib/mmvkStorage', () => {
  const memory = new Map<string, string>();
  return {
    __esModule: true,
    default: () => ({
      setItem: (key: string, value: string) => memory.set(key, value),
      getItem: (key: string) => memory.get(key) ?? null,
      removeItem: (key: string) => memory.delete(key),
    }),
  };
});

const mockGetUserOperationReceipt = jest.fn();
jest.mock('@/lib/pimlico', () => ({
  pimlicoClient: () => ({ getUserOperationReceipt: mockGetUserOperationReceipt }),
}));

const mockSubmit = jest.fn();
jest.mock('@/lib/api', () => ({
  submitQrPayFunding: (...args: unknown[]) => mockSubmit(...args),
}));
jest.mock('@/lib/utils', () => ({
  withRefreshToken: <T>(call: () => Promise<T>) => call(),
}));

// The account whose session a request built now would carry.
const mockSelected = { userId: 'user-1' };
jest.mock('@/store/useUserStore', () => ({
  useUserStore: {
    getState: () => ({ users: [{ userId: mockSelected.userId, selected: true }] }),
  },
}));

const mockTrack = jest.fn();
jest.mock('@/lib/analytics', () => ({
  track: (...args: unknown[]) => mockTrack(...args),
}));

const TX_HASH = `0x${'ab'.repeat(32)}`;
const USER_OP_HASH = `0x${'cd'.repeat(32)}`;

const funding = (overrides: Partial<PendingQrPayFunding> = {}): PendingQrPayFunding => ({
  paymentId: 'pay-1',
  txHash: TX_HASH,
  userId: 'user-1',
  chainId: 8453,
  sentAt: Date.now(),
  ...overrides,
});

const remember = (record: PendingQrPayFunding) =>
  usePendingQrPayFundingStore.getState().remember(record);
const stored = () => usePendingQrPayFundingStore.getState().fundings['pay-1'];

const refusal = (code: string, status: number) =>
  new TransfiError(code, 'contact_support', 'Refused.', status);

/** viem's error for a hash the bundler has no receipt for. */
const notFound = () =>
  Object.assign(new Error('User Operation receipt with hash could not be found.'), {
    name: 'UserOperationReceiptNotFoundError',
  });

beforeEach(() => {
  jest.clearAllMocks();
  mockSelected.userId = 'user-1';
  usePendingQrPayFundingStore.setState({ fundings: {} });
  mockSubmit.mockResolvedValue({ paymentId: 'pay-1', phase: 'funded' });
});

describe('reportQrPayFunding', () => {
  it('forgets the record once the backend has the hash', async () => {
    remember(funding());
    await expect(reportQrPayFunding(funding() as Required<PendingQrPayFunding>)).resolves.toEqual(
      expect.objectContaining({ phase: 'funded' }),
    );
    expect(mockSubmit).toHaveBeenCalledWith('pay-1', TX_HASH);
    expect(stored()).toBeUndefined();
  });

  it.each([
    ['a rate limit', refusal('RATE_LIMITED', 429)],
    ['a 404 another session can get', refusal('NOT_FOUND', 404)],
    ['a server error', refusal(TRANSFI_ERROR_CODE.UNKNOWN, 500)],
    ['a dropped request', new TypeError('Network request failed')],
  ])('keeps the record after %s', async (_, error) => {
    remember(funding());
    mockSubmit.mockRejectedValue(error);
    await expect(reportQrPayFunding(funding() as Required<PendingQrPayFunding>)).rejects.toBe(
      error,
    );
    expect(stored()).toEqual(funding({ sentAt: stored()?.sentAt }));
  });

  it.each([
    ['doesn’t fund this payment', refusal(TRANSFI_ERROR_CODE.QR_PAY_FUNDING_NOT_FOUND, 400)],
    ['already funded another', refusal(TRANSFI_ERROR_CODE.QR_PAY_FUNDING_MISMATCH, 409)],
  ])('forgets the record when the transfer %s, keeping the hash in analytics', async (_, error) => {
    remember(funding());
    mockSubmit.mockRejectedValue(error);
    await expect(reportQrPayFunding(funding() as Required<PendingQrPayFunding>)).rejects.toBe(
      error,
    );
    expect(stored()).toBeUndefined();
    expect(mockTrack).toHaveBeenCalledWith(
      'qr_pay_funding_report_failed',
      expect.objectContaining({ tx_hash: TX_HASH, final: true }),
    );
  });

  it('sends nothing under another account’s session, and keeps the record', async () => {
    remember(funding());
    mockSelected.userId = 'user-2';
    await expect(
      reportQrPayFunding(funding() as Required<PendingQrPayFunding>),
    ).resolves.toBeUndefined();
    expect(mockSubmit).not.toHaveBeenCalled();
    expect(stored()).toBeDefined();
  });
});

describe('settleQrPayFunding', () => {
  it('reports a record’s hash however old it is', async () => {
    const old = funding({ sentAt: Date.now() - 30 * 24 * 60 * 60 * 1000 });
    remember(old);
    await settleQrPayFunding(old);
    expect(mockSubmit).toHaveBeenCalledWith('pay-1', TX_HASH);
    expect(stored()).toBeUndefined();
  });

  it('finds the hash of a transfer whose receipt never came, keeps it, and reports it', async () => {
    const record = funding({ txHash: undefined, userOpHash: USER_OP_HASH });
    remember(record);
    mockGetUserOperationReceipt.mockResolvedValue({
      success: true,
      receipt: { transactionHash: TX_HASH },
    });
    mockSubmit.mockRejectedValueOnce(new TypeError('Network request failed'));

    await expect(settleQrPayFunding(record)).rejects.toBeInstanceOf(TypeError);
    // The report didn't land, but the hash is kept for the next try.
    expect(stored()).toEqual(
      expect.objectContaining({ txHash: TX_HASH, userOpHash: USER_OP_HASH }),
    );

    await settleQrPayFunding(stored()!);
    expect(mockSubmit).toHaveBeenLastCalledWith('pay-1', TX_HASH);
    expect(stored()).toBeUndefined();
  });

  it('keeps waiting on a user operation the bundler hasn’t seen yet', async () => {
    const record = funding({ txHash: undefined, userOpHash: USER_OP_HASH });
    remember(record);
    mockGetUserOperationReceipt.mockRejectedValue(notFound());
    await expect(settleQrPayFunding(record)).resolves.toBeUndefined();
    expect(stored()).toBeDefined();
    expect(mockSubmit).not.toHaveBeenCalled();
  });

  it('drops a user operation that never landed, or reverted: nothing was sent', async () => {
    const stale = funding({
      txHash: undefined,
      userOpHash: USER_OP_HASH,
      sentAt: Date.now() - PENDING_QR_PAY_USER_OP_TTL_MS - 1000,
    });
    remember(stale);
    mockGetUserOperationReceipt.mockRejectedValue(notFound());
    await expect(settleQrPayFunding(stale)).resolves.toBeUndefined();
    expect(stored()).toBeUndefined();

    const reverted = funding({ txHash: undefined, userOpHash: USER_OP_HASH });
    remember(reverted);
    mockGetUserOperationReceipt.mockResolvedValue({
      success: false,
      receipt: { transactionHash: TX_HASH },
    });
    await expect(settleQrPayFunding(reverted)).resolves.toBeUndefined();
    expect(stored()).toBeUndefined();
    expect(mockSubmit).not.toHaveBeenCalled();
  });
});
