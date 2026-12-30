import React from 'react';

import { useActivityActions } from '@/hooks/useActivityActions';
import { StoppedBeforeSendError } from '@/lib/errors/StoppedBeforeSendError';
import { TransactionStatus, TransactionType } from '@/lib/types';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

// The phone's Activity rows, as the store keeps them.
type MockEvent = { clientTxId: string; status: string; userOpHash?: string };
const mockEvents: Record<string, MockEvent[]> = {};
const mockUpsertEvent = jest.fn((userId: string, event: MockEvent) => {
  const rows = (mockEvents[userId] ??= []);
  const at = rows.findIndex(row => row.clientTxId === event.clientTxId);
  if (at >= 0) rows[at] = event;
  else rows.push(event);
});
const mockCreateActivityEvent = jest.fn();
const mockUpdateActivityEvent = jest.fn();

jest.mock('@/lib/api', () => ({
  createActivityEvent: (...args: unknown[]) => mockCreateActivityEvent(...args),
  updateActivityEvent: (...args: unknown[]) => mockUpdateActivityEvent(...args),
}));
jest.mock('@/lib/errors', () => ({
  activityFailureMetadata: (error: Error) => ({ error: error.message, errorRef: 'ref' }),
  isReceiptWaitMessage: jest.requireActual('@/lib/errors/classify').isReceiptWaitMessage,
}));
jest.mock('@/lib/execute', () => ({ USER_CANCELLED_TRANSACTION: Symbol('cancelled') }));
jest.mock('@/lib/utils', () => ({ withRefreshToken: <T,>(call: () => Promise<T>) => call() }));
jest.mock('@/lib/utils/generate-id', () => ({ generateId: () => 'client-1' }));
jest.mock('@/lib/wagmi', () => ({ getChain: () => undefined }));
jest.mock('@/store/useActivityStore', () => ({
  useActivityStore: {
    getState: () => ({ upsertEvent: mockUpsertEvent, events: mockEvents }),
  },
}));
jest.mock('@/store/useUserStore', () => ({
  useUserStore: { getState: () => ({ users: [{ userId: 'user-1', selected: true }] }) },
}));

const rendered: ReturnType<typeof useActivityActions>[] = [];
const Probe = () => {
  const actions = useActivityActions();
  React.useEffect(() => {
    rendered[0] = actions;
  });
  return null;
};
const actions = () => rendered[0];

const PARAMS = {
  type: TransactionType.QR_PAYMENT,
  title: 'Paid Warung Bu Sri',
  shortTitle: 'Scan to pay',
  amount: '3.12',
  symbol: 'USDC',
  chainId: 8453,
};

beforeEach(() => {
  jest.clearAllMocks();
  for (const userId of Object.keys(mockEvents)) delete mockEvents[userId];
  mockCreateActivityEvent.mockResolvedValue(undefined);
  mockUpdateActivityEvent.mockResolvedValue(undefined);
  act(() => {
    create(<Probe />);
  });
});

it('writes no Activity row for a send its caller stopped before broadcast', async () => {
  const stopped = new StoppedBeforeSendError('Nothing was sent.');
  await expect(
    actions().trackTransaction(PARAMS, async () => {
      throw stopped;
    }),
  ).rejects.toBe(stopped);
  expect(mockUpsertEvent).not.toHaveBeenCalled();
  expect(mockCreateActivityEvent).not.toHaveBeenCalled();
  expect(mockUpdateActivityEvent).not.toHaveBeenCalled();
});

it('still records a failed send as a failed row', async () => {
  const failed = new Error('UserOperation reverted');
  await expect(
    actions().trackTransaction(PARAMS, async () => {
      throw failed;
    }),
  ).rejects.toBe(failed);
  expect(mockUpsertEvent).toHaveBeenCalledWith(
    'user-1',
    expect.objectContaining({ clientTxId: 'client-1', title: 'Paid Warung Bu Sri' }),
  );
  expect(mockUpsertEvent).toHaveBeenLastCalledWith(
    'user-1',
    expect.objectContaining({ status: TransactionStatus.FAILED }),
  );
});

describe('a user operation the app stopped waiting for', () => {
  const USER_OP_HASH = '0xbaa3932829862ef0d51b2a5ee8421083501362b0e0fc873130cb19f844e61385';
  // viem's WaitForUserOperationReceiptTimeoutError.
  const timedOut = () =>
    Object.assign(
      new Error(
        `Timed out while waiting for User Operation with hash "${USER_OP_HASH}" to be confirmed.`,
      ),
      { name: 'WaitForUserOperationReceiptTimeoutError' },
    );
  // trackTransaction names its row by the operation's hash, other flows by an id.
  const row = () => mockEvents['user-1']?.find(event => event.userOpHash === USER_OP_HASH);
  const failuresSent = () =>
    mockUpdateActivityEvent.mock.calls.filter(
      ([, update]) => (update as { status?: string }).status === TransactionStatus.FAILED,
    );

  // Dec 14 2026: a stock deposit landed five seconds after it was sent, the
  // wait timed out, and the row read "Failed" for good.
  it('keeps its row pending rather than failed', async () => {
    const error = timedOut();
    await expect(
      actions().trackTransaction(PARAMS, async onUserOpHash => {
        await onUserOpHash(USER_OP_HASH);
        throw error;
      }),
    ).rejects.toBe(error);

    expect(row()).toEqual(
      expect.objectContaining({ userOpHash: USER_OP_HASH, status: TransactionStatus.PENDING }),
    );
    expect(failuresSent()).toEqual([]);
  });

  it('keeps the row of a flow that writes its own failure pending too', async () => {
    const clientTxId = await actions().createActivity({ ...PARAMS, title: 'Deposit NVDAc' });
    await actions().updateActivity(clientTxId, { userOpHash: USER_OP_HASH });

    await actions().updateActivity(clientTxId, {
      status: TransactionStatus.FAILED,
      metadata: { error: timedOut().message, failedAt: new Date().toISOString() },
    });

    expect(row()).toEqual(expect.objectContaining({ status: TransactionStatus.PENDING }));
    expect(row()).not.toHaveProperty('metadata.error');
    expect(failuresSent()).toEqual([]);
  });

  it('still fails a user operation that reverted', async () => {
    const reverted = new Error('Deposit failed');
    await expect(
      actions().trackTransaction(PARAMS, async onUserOpHash => {
        await onUserOpHash(USER_OP_HASH);
        throw reverted;
      }),
    ).rejects.toBe(reverted);

    expect(row()).toEqual(expect.objectContaining({ status: TransactionStatus.FAILED }));
    expect(failuresSent()).toHaveLength(1);
  });
});
