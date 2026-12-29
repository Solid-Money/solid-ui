import { reportQrPayFunding, settleQrPayFunding, startQrPayFunding } from '@/lib/qrPayFunding';
import { TRANSFI_ERROR_CODE, TransfiError } from '@/lib/transfiErrors';
import {
  PENDING_QR_PAY_NONCE_CHECK_MS,
  PendingQrPayFunding,
  SETTLED_QR_PAY_FUNDING_TTL_MS,
  usePendingQrPayFundingStore,
} from '@/store/usePendingQrPayFundingStore';

import type { QrPayPayment } from '@/lib/types';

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

const mockGetNonce = jest.fn();
jest.mock('permissionless/actions', () => ({
  getAccountNonce: (_client: unknown, args: unknown) => mockGetNonce(args),
}));

const mockGetEvents = jest.fn();
const mockHead = jest.fn(async () => 1000n);
const mockReadContract = jest.fn();
jest.mock('@/lib/wagmi', () => ({
  publicClient: () => ({
    getContractEvents: (args: unknown) => mockGetEvents(args),
    getBlockNumber: () => mockHead(),
    readContract: (args: unknown) => mockReadContract(args),
  }),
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

const SAFE = '0x1111111111111111111111111111111111111111';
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
  usePendingQrPayFundingStore.setState({ fundings: {}, settled: {} });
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

  it('drops a user operation that reverted: nothing was sent', async () => {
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

  describe('with no receipt from the bundler', () => {
    // Each case at its own time, so the per-record throttle never carries over.
    let clock = Date.now();
    const unreceipted = () => {
      clock += 60 * 60 * 1000;
      const record = funding({
        txHash: undefined,
        userOpHash: USER_OP_HASH,
        sender: SAFE,
        nonce: '7',
        block: '1000',
        sentAt: clock - PENDING_QR_PAY_NONCE_CHECK_MS - 1000,
      });
      remember(record);
      return record;
    };
    const usedBy = (userOpHash: string, success: boolean) => [
      { args: { nonce: 7n, userOpHash, success }, transactionHash: TX_HASH },
    ];

    beforeEach(() => mockGetUserOperationReceipt.mockRejectedValue(notFound()));

    it('leaves the chain alone while a receipt can still be on its way', async () => {
      clock += 60 * 60 * 1000;
      const fresh = funding({
        txHash: undefined,
        userOpHash: USER_OP_HASH,
        sender: SAFE,
        nonce: '7',
        block: '1000',
        sentAt: clock,
      });
      remember(fresh);
      await expect(settleQrPayFunding(fresh, clock)).resolves.toBeUndefined();
      expect(mockGetNonce).not.toHaveBeenCalled();
      expect(stored()).toBeDefined();
    });

    it('keeps it, however old, while its nonce is unused: it can still land', async () => {
      const record = unreceipted();
      mockGetNonce.mockResolvedValue(7n);
      await expect(settleQrPayFunding(record, clock)).resolves.toBeUndefined();
      expect(stored()).toBeDefined();
      expect(mockGetEvents).not.toHaveBeenCalled();
    });

    it('reports the transfer found on the chain once its nonce is used by it', async () => {
      const record = unreceipted();
      mockGetNonce.mockResolvedValue(8n);
      mockGetEvents.mockResolvedValue(usedBy(USER_OP_HASH, true));
      await settleQrPayFunding(record, clock);
      expect(mockGetEvents).toHaveBeenCalledWith(
        expect.objectContaining({ args: { sender: SAFE }, fromBlock: 1000n, toBlock: 1000n }),
      );
      expect(mockSubmit).toHaveBeenCalledWith('pay-1', TX_HASH);
      expect(stored()).toBeUndefined();
    });

    // Alchemy reads at most 10,000 blocks a call; a day of Base is 432,000.
    describe('recorded too long ago for one log read', () => {
      const USED_IN = 731_337n;

      beforeEach(() => {
        mockHead.mockResolvedValue(1_300_000n);
        // The Safe's nonce for the record's key at each block: used from USED_IN on.
        mockReadContract.mockImplementation(async ({ blockNumber }) =>
          blockNumber >= USED_IN ? 8n : 7n,
        );
        mockGetNonce.mockResolvedValue(8n);
      });
      afterEach(() => mockHead.mockResolvedValue(1000n));

      it('reads the events of the one block its nonce was used in', async () => {
        const record = unreceipted();
        mockGetEvents.mockResolvedValue(usedBy(USER_OP_HASH, true));
        await settleQrPayFunding(record, clock);
        expect(mockReadContract).toHaveBeenCalledWith(
          expect.objectContaining({ functionName: 'getNonce', args: [SAFE, 0n] }),
        );
        expect(mockGetEvents).toHaveBeenCalledTimes(1);
        expect(mockGetEvents).toHaveBeenCalledWith(
          expect.objectContaining({ args: { sender: SAFE }, fromBlock: USED_IN, toBlock: USED_IN }),
        );
        expect(mockSubmit).toHaveBeenCalledWith('pay-1', TX_HASH);
      });

      it('keeps it, reading no events, while the head does not show the nonce used', async () => {
        const record = unreceipted();
        mockReadContract.mockResolvedValue(7n);
        await expect(settleQrPayFunding(record, clock)).resolves.toBeUndefined();
        expect(mockGetEvents).not.toHaveBeenCalled();
        expect(stored()).toBeDefined();
      });
    });

    it('drops it once another operation used its nonce, or it reverted', async () => {
      let record = unreceipted();
      mockGetNonce.mockResolvedValue(8n);
      mockGetEvents.mockResolvedValue(usedBy(`0x${'ef'.repeat(32)}`, true));
      await expect(settleQrPayFunding(record, clock)).resolves.toBeUndefined();
      expect(stored()).toBeUndefined();

      record = unreceipted();
      mockGetEvents.mockResolvedValue(usedBy(USER_OP_HASH, false));
      await expect(settleQrPayFunding(record, clock)).resolves.toBeUndefined();
      expect(stored()).toBeUndefined();
      expect(mockSubmit).not.toHaveBeenCalled();
    });

    it('keeps it when the chain can’t say yet', async () => {
      let record = unreceipted();
      mockGetNonce.mockResolvedValue(8n);
      mockGetEvents.mockResolvedValue([]);
      await expect(settleQrPayFunding(record, clock)).resolves.toBeUndefined();
      expect(stored()).toBeDefined();

      record = unreceipted();
      mockGetNonce.mockRejectedValue(new Error('rpc down'));
      await expect(settleQrPayFunding(record, clock)).resolves.toBeUndefined();
      expect(stored()).toBeDefined();
    });
  });
});

/** A record made before the bundler answered: a nonce, no user operation. */
const handedOver = (overrides: Partial<PendingQrPayFunding> = {}) =>
  funding({
    txHash: undefined,
    sender: SAFE,
    nonce: '7',
    block: '1000',
    sentAt: 0,
    ...overrides,
  });
const OTHER_OP = `0x${'ef'.repeat(32)}`;
const usedBy = (userOpHash: string, success: boolean) => [
  { args: { nonce: 7n, userOpHash, success }, transactionHash: TX_HASH },
];

describe('a record made before the bundler answered', () => {
  it('is kept while its nonce is unused, without asking the bundler', async () => {
    const record = handedOver();
    remember(record);
    mockGetNonce.mockResolvedValue(7n);
    await expect(settleQrPayFunding(record, 0, { force: true })).resolves.toBeUndefined();
    expect(mockGetUserOperationReceipt).not.toHaveBeenCalled();
    expect(stored()).toBeDefined();
  });

  it('reports the transaction that used its nonce, for the backend to check', async () => {
    const record = handedOver();
    remember(record);
    mockGetNonce.mockResolvedValue(8n);
    mockGetEvents.mockResolvedValue(usedBy(OTHER_OP, true));
    await settleQrPayFunding(record, 0, { force: true });
    expect(mockSubmit).toHaveBeenCalledWith('pay-1', TX_HASH);
    expect(stored()).toBeUndefined();
  });

  it('is dropped when the backend says that transaction doesn’t pay it', async () => {
    const record = handedOver();
    remember(record);
    mockGetNonce.mockResolvedValue(8n);
    mockGetEvents.mockResolvedValue(usedBy(OTHER_OP, true));
    mockSubmit.mockRejectedValue(refusal(TRANSFI_ERROR_CODE.QR_PAY_FUNDING_NOT_FOUND, 400));
    await expect(settleQrPayFunding(record, 0, { force: true })).rejects.toBeDefined();
    expect(stored()).toBeUndefined();
  });

  it('is dropped, unreported, when its nonce went to another record’s operation or reverted', async () => {
    let record = handedOver();
    remember(record);
    remember(funding({ paymentId: 'pay-2', txHash: undefined, userOpHash: OTHER_OP }));
    mockGetNonce.mockResolvedValue(8n);
    mockGetEvents.mockResolvedValue(usedBy(OTHER_OP, true));
    await expect(settleQrPayFunding(record, 0, { force: true })).resolves.toBeUndefined();
    expect(stored()).toBeUndefined();

    record = handedOver();
    remember(record);
    mockGetEvents.mockResolvedValue(usedBy(OTHER_OP, false));
    await expect(settleQrPayFunding(record, 0, { force: true })).resolves.toBeUndefined();
    expect(stored()).toBeUndefined();
    expect(mockSubmit).not.toHaveBeenCalled();
  });
});

describe('startQrPayFunding', () => {
  it('gives the block and nonce to send with', async () => {
    mockGetNonce.mockResolvedValue(7n);
    await expect(startQrPayFunding(8453, SAFE)).resolves.toEqual({
      kind: 'ready',
      block: '1000',
      nonce: 7n,
      elsewhere: [],
      paid: [],
    });
  });

  it('sends nothing when the chain can’t be read', async () => {
    mockGetNonce.mockRejectedValue(new Error('rpc down'));
    await expect(startQrPayFunding(8453, SAFE)).resolves.toEqual({ kind: 'unreachable', paid: [] });
  });

  it('doesn’t hold for an earlier transfer whose nonce is unused: the new one takes the same nonce', async () => {
    remember(handedOver());
    mockGetNonce.mockResolvedValue(7n);
    await expect(startQrPayFunding(8453, SAFE)).resolves.toEqual(
      expect.objectContaining({ kind: 'ready', nonce: 7n }),
    );
    expect(mockGetEvents).not.toHaveBeenCalled();
  });

  it('holds while an earlier transfer’s used nonce can’t be traced yet', async () => {
    remember(handedOver());
    mockGetNonce.mockResolvedValue(8n);
    mockGetEvents.mockResolvedValue([]);
    await expect(startQrPayFunding(8453, SAFE)).resolves.toEqual({ kind: 'held', paid: [] });
    expect(stored()).toBeDefined();
    expect(mockSubmit).not.toHaveBeenCalled();
  });

  it('settles that earlier transfer first, and shows the payment it turned out to fund', async () => {
    remember(handedOver());
    mockGetNonce.mockResolvedValue(8n);
    mockGetEvents.mockResolvedValue(usedBy(OTHER_OP, true));
    await expect(startQrPayFunding(8453, SAFE)).resolves.toEqual(
      expect.objectContaining({
        kind: 'ready',
        paid: [expect.objectContaining({ paymentId: 'pay-1', phase: 'funded' })],
      }),
    );
    expect(mockSubmit).toHaveBeenCalledWith('pay-1', TX_HASH);
    expect(stored()).toBeUndefined();
  });

  it('goes ahead once the backend says that transfer paid nothing of its', async () => {
    remember(handedOver());
    mockGetNonce.mockResolvedValue(8n);
    mockGetEvents.mockResolvedValue(usedBy(OTHER_OP, true));
    mockSubmit.mockRejectedValue(refusal(TRANSFI_ERROR_CODE.QR_PAY_FUNDING_NOT_FOUND, 400));
    await expect(startQrPayFunding(8453, SAFE)).resolves.toEqual(
      expect.objectContaining({ kind: 'ready', nonce: 8n }),
    );
    expect(stored()).toBeUndefined();
  });

  it('holds while a known transfer can’t be reported yet', async () => {
    remember(handedOver({ txHash: TX_HASH }));
    mockGetNonce.mockResolvedValue(8n);
    mockSubmit.mockRejectedValue(new TypeError('Network request failed'));
    await expect(startQrPayFunding(8453, SAFE)).resolves.toEqual({ kind: 'held', paid: [] });
    expect(stored()).toEqual(expect.objectContaining({ txHash: TX_HASH }));
  });

  it('names another network’s unsettled transfer, without holding this one', async () => {
    remember(handedOver({ chainId: 122 }));
    mockGetNonce.mockResolvedValue(7n);
    await expect(startQrPayFunding(8453, SAFE)).resolves.toEqual(
      expect.objectContaining({ kind: 'ready', elsewhere: [122] }),
    );
    expect(stored()).toBeDefined();
  });

  it('still shows a payment another caller settled first', async () => {
    remember(funding({ sender: SAFE, nonce: '6', block: '1000' }));
    await settleQrPayFunding(stored());
    expect(stored()).toBeUndefined();
    mockGetNonce.mockResolvedValue(8n);
    await expect(startQrPayFunding(8453, SAFE)).resolves.toEqual(
      expect.objectContaining({
        kind: 'ready',
        paid: [expect.objectContaining({ paymentId: 'pay-1' })],
      }),
    );
  });

  it('shows a paid one while another still holds', async () => {
    remember(funding({ sender: SAFE, nonce: '5', block: '1000' }));
    remember(handedOver({ paymentId: 'pay-2' }));
    mockGetNonce.mockResolvedValue(8n);
    mockGetEvents.mockResolvedValue([]);
    await expect(startQrPayFunding(8453, SAFE)).resolves.toEqual({
      kind: 'held',
      paid: [expect.objectContaining({ paymentId: 'pay-1' })],
    });
  });
});

describe('settling one record from two places at once', () => {
  it('reports once, and both get the answer', async () => {
    remember(funding());
    let answer: (value: unknown) => void = () => undefined;
    mockSubmit.mockReturnValue(new Promise(resolve => (answer = resolve)));
    const first = settleQrPayFunding(funding());
    const second = settleQrPayFunding(funding());
    answer({ paymentId: 'pay-1', phase: 'funded' });
    await expect(first).resolves.toEqual(expect.objectContaining({ phase: 'funded' }));
    await expect(second).resolves.toEqual(expect.objectContaining({ phase: 'funded' }));
    expect(mockSubmit).toHaveBeenCalledTimes(1);
    expect(usePendingQrPayFundingStore.getState().settled['pay-1']).toBeDefined();
  });

  it('keeps the answer to a report sent right after the transfer, for a Review discarded meanwhile', async () => {
    // Review settles its own transfer through the queue; nothing shows it.
    remember(funding({ sender: SAFE, nonce: '6', block: '1000' }));
    await settleQrPayFunding(stored());
    mockGetNonce.mockResolvedValue(8n);
    await expect(startQrPayFunding(8453, SAFE)).resolves.toEqual(
      expect.objectContaining({ paid: [expect.objectContaining({ paymentId: 'pay-1' })] }),
    );
  });

  it('shows a transfer Review is reporting while the next payment’s checks run', async () => {
    remember(funding({ sender: SAFE, nonce: '6', block: '1000' }));
    let answer: (value: unknown) => void = () => undefined;
    mockSubmit.mockReturnValue(new Promise(resolve => (answer = resolve)));
    mockGetNonce.mockResolvedValue(8n);
    // Review's report is out when the checks start.
    const reporting = settleQrPayFunding(stored());
    const checking = startQrPayFunding(8453, SAFE);
    answer({ paymentId: 'pay-1', phase: 'funded' });
    await reporting;
    await expect(checking).resolves.toEqual(
      expect.objectContaining({
        kind: 'ready',
        paid: [expect.objectContaining({ paymentId: 'pay-1', phase: 'funded' })],
      }),
    );
    expect(mockSubmit).toHaveBeenCalledTimes(1);
  });

  it('keeps no settled answer for a report made outside the queue', async () => {
    remember(funding());
    await reportQrPayFunding(funding() as Required<PendingQrPayFunding>);
    expect(usePendingQrPayFundingStore.getState().settled).toEqual({});
  });
});

describe('a transaction found by nonce alone', () => {
  it('is kept as a candidate when it can’t be reported yet', async () => {
    const record = handedOver();
    remember(record);
    mockGetNonce.mockResolvedValue(8n);
    mockGetEvents.mockResolvedValue(usedBy(OTHER_OP, true));
    mockSubmit.mockRejectedValue(new TypeError('Network request failed'));
    await expect(settleQrPayFunding(record, 0, { force: true })).rejects.toBeDefined();
    expect(stored()).toEqual(expect.objectContaining({ txHash: TX_HASH, candidate: true }));
  });

  it('never rules out another record that used the same nonce', async () => {
    remember(handedOver({ txHash: TX_HASH, candidate: true }));
    const other = handedOver({ paymentId: 'pay-2' });
    remember(other);
    mockGetNonce.mockResolvedValue(8n);
    mockGetEvents.mockResolvedValue(usedBy(OTHER_OP, true));
    await settleQrPayFunding(other, 0, { force: true });
    expect(mockSubmit).toHaveBeenCalledWith('pay-2', TX_HASH);
  });
});

describe('with no bundler to ask', () => {
  it('reads the chain instead', async () => {
    const record = handedOver({ userOpHash: USER_OP_HASH });
    remember(record);
    mockGetUserOperationReceipt.mockRejectedValue(new TypeError('fetch failed'));
    mockGetNonce.mockResolvedValue(8n);
    mockGetEvents.mockResolvedValue(usedBy(USER_OP_HASH, true));
    await settleQrPayFunding(record, Date.now());
    expect(mockSubmit).toHaveBeenCalledWith('pay-1', TX_HASH);
    expect(stored()).toBeUndefined();
  });
});

describe('a nonce match in a shared bundle', () => {
  it('is reported when another Safe’s confirmed transfer is in the same transaction', async () => {
    // Another Safe's payment, confirmed in the same bundle: its transaction is
    // this one's too, but its operation isn't.
    remember(
      funding({
        paymentId: 'pay-2',
        sender: '0x2222222222222222222222222222222222222222',
        userOpHash: USER_OP_HASH,
        txHash: TX_HASH,
      }),
    );
    const record = handedOver();
    remember(record);
    mockGetNonce.mockResolvedValue(8n);
    mockGetEvents.mockResolvedValue(usedBy(OTHER_OP, true));
    mockSubmit.mockRejectedValue(new TypeError('Network request failed'));
    await expect(settleQrPayFunding(record, 0, { force: true })).rejects.toBeDefined();
    expect(mockSubmit).toHaveBeenCalledWith('pay-1', TX_HASH);
    expect(stored()).toEqual(expect.objectContaining({ txHash: TX_HASH, candidate: true }));
  });
});

describe('a record Review completes while its nonce is read', () => {
  it('keeps the user operation and receipt Review stored, and reports that receipt', async () => {
    const RECEIPT_TX = `0x${'12'.repeat(32)}`;
    const record = handedOver();
    remember(record);
    mockGetNonce.mockResolvedValue(8n);
    let events: (value: unknown) => void = () => undefined;
    mockGetEvents.mockReturnValue(new Promise(resolve => (events = resolve)));
    mockSubmit.mockRejectedValue(new TypeError('Network request failed'));
    const settling = settleQrPayFunding(record, 0, { force: true });
    await new Promise(resolve => setTimeout(resolve, 0));
    // Review's answers arrive while the chain is read.
    remember({ ...record, userOpHash: USER_OP_HASH, txHash: RECEIPT_TX });
    events(usedBy(USER_OP_HASH, true));
    await expect(settling).rejects.toBeDefined();
    expect(mockSubmit).toHaveBeenCalledWith('pay-1', RECEIPT_TX);
    expect(stored()).toEqual(
      expect.objectContaining({ userOpHash: USER_OP_HASH, txHash: RECEIPT_TX }),
    );
    expect(stored()?.candidate).toBeUndefined();
  });
});

describe('startQrPayFunding with a report that doesn’t return', () => {
  const stuck = () => {
    let release: (value: unknown) => void = () => undefined;
    mockSubmit.mockReturnValue(new Promise(resolve => (release = resolve)));
    return () => release({ paymentId: 'x', phase: 'funded' });
  };

  it('names another network’s record after the deadline, for the user to decide', async () => {
    const release = stuck();
    remember(handedOver({ paymentId: 'pay-stuck-122', chainId: 122, txHash: TX_HASH }));
    mockGetNonce.mockResolvedValue(7n);
    await expect(startQrPayFunding(8453, SAFE, Date.now(), { settleWithinMs: 5 })).resolves.toEqual(
      expect.objectContaining({ kind: 'ready', elsewhere: [122] }),
    );
    // Still there, for the background to settle.
    expect(usePendingQrPayFundingStore.getState().fundings['pay-stuck-122']).toBeDefined();
    release();
  });

  it('holds on this network’s record after the deadline', async () => {
    const release = stuck();
    remember(handedOver({ paymentId: 'pay-stuck-8453', txHash: TX_HASH }));
    mockGetNonce.mockResolvedValue(8n);
    await expect(startQrPayFunding(8453, SAFE, Date.now(), { settleWithinMs: 5 })).resolves.toEqual(
      { kind: 'held', paid: [] },
    );
    expect(usePendingQrPayFundingStore.getState().fundings['pay-stuck-8453']).toBeDefined();
    release();
  });
});

describe('a settled answer past its keeping time', () => {
  it('isn’t shown by the checks before a new payment', async () => {
    const now = Date.now();
    const settled = (paymentId: string, settledAt: number) => ({
      paymentId,
      userId: 'user-1',
      chainId: 8453,
      sender: SAFE,
      payment: { paymentId, phase: 'paid' } as QrPayPayment,
      settledAt,
    });
    usePendingQrPayFundingStore.setState({
      settled: {
        'pay-old': settled('pay-old', now - SETTLED_QR_PAY_FUNDING_TTL_MS - 1),
        'pay-new': settled('pay-new', now - 1000),
      },
    });
    mockGetNonce.mockResolvedValue(7n);
    await expect(startQrPayFunding(8453, SAFE, now)).resolves.toEqual(
      expect.objectContaining({
        kind: 'ready',
        paid: [expect.objectContaining({ paymentId: 'pay-new' })],
      }),
    );
  });
});

describe('settling a record that paid', () => {
  it('never persists a state with neither the record nor its settled answer', async () => {
    // Every state the store emits is one it persists: an app stopped after
    // any of them must still find the payment, pending or settled.
    let lost = false;
    const unsubscribe = usePendingQrPayFundingStore.subscribe(state => {
      if (!state.fundings['pay-1'] && !state.settled['pay-1']) lost = true;
    });
    remember(funding({ sender: SAFE, nonce: '6', block: '1000' }));
    try {
      await expect(settleQrPayFunding(stored())).resolves.toEqual(
        expect.objectContaining({ paymentId: 'pay-1' }),
      );
    } finally {
      unsubscribe();
    }
    expect(lost).toBe(false);
    expect(stored()).toBeUndefined();
    expect(usePendingQrPayFundingStore.getState().settled['pay-1']).toEqual(
      expect.objectContaining({ chainId: 8453, sender: SAFE }),
    );
  });
});
