import React from 'react';

import { useActivityActions } from '@/hooks/useActivityActions';
import { StoppedBeforeSendError } from '@/lib/errors/StoppedBeforeSendError';
import { TransactionStatus, TransactionType } from '@/lib/types';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

// The phone's Activity rows, as the store keeps them.
const mockEvents: Record<string, { clientTxId: string; status: string }[]> = {};
const mockUpsertEvent = jest.fn((userId: string, event: { clientTxId: string; status: string }) => {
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
jest.mock('@/lib/errors', () => ({ activityFailureMetadata: () => ({ errorRef: 'ref' }) }));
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
