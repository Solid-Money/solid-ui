import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { useWalletTopUpStatuses } from '@/hooks/useWalletTopUp';
import { getWalletTopUp } from '@/lib/api';

import type { WalletTopUpRecord, WalletTopUpStatus } from '@/lib/types/wallet-topup';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

/**
 * The review holds a re-price until it has heard from the payments it watches.
 * What it hears must come from a request made after the hold: a poll already
 * under way may have read the top-up before it.
 */

jest.mock('@/lib/api', () => ({ getWalletTopUp: jest.fn(), createWalletTopUpQuote: jest.fn() }));
jest.mock('@/lib/utils', () => ({ withRefreshToken: (call: () => unknown) => call() }));

const mockGet = getWalletTopUp as jest.MockedFunction<typeof getWalletTopUp>;

const record = (status: WalletTopUpStatus) =>
  ({ estimationId: 'est-1', status }) as WalletTopUpRecord;

/** A request the test answers when it wants to. */
const deferred = () => {
  let answer!: (value: WalletTopUpRecord) => void;
  let fail!: (error: Error) => void;
  const promise = new Promise<WalletTopUpRecord>((resolve, reject) => {
    answer = resolve;
    fail = reject;
  });
  return { promise, answer, fail };
};

type Hook = ReturnType<typeof useWalletTopUpStatuses>;

const flush = () =>
  act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0));
  });

let root: any;
let client: QueryClient;
/** Every answer the hook gave, the latest last. */
let answers: Hook[] = [];
const latest = () => answers[answers.length - 1];

const mount = async () => {
  client = new QueryClient();
  const seen: Hook[] = [];
  answers = seen;
  const Probe = () => {
    seen.push(useWalletTopUpStatuses(['est-1']));
    return null;
  };
  await act(async () => {
    root = create(
      <QueryClientProvider client={client}>
        <Probe />
      </QueryClientProvider>,
    );
  });
};

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  mockGet.mockReset();
});

afterEach(async () => {
  await act(async () => root?.unmount());
  client?.clear();
});

describe('useWalletTopUpStatuses().readAfresh', () => {
  it('answers from a request made after it was called, not a poll already under way', async () => {
    const poll = deferred();
    const fresh = deferred();
    mockGet.mockReturnValueOnce(poll.promise).mockReturnValueOnce(fresh.promise);
    await mount();
    expect(mockGet).toHaveBeenCalledTimes(1);

    let heard: Record<string, WalletTopUpStatus | null> | undefined;
    await act(async () => {
      void latest()
        .readAfresh()
        .then(statuses => {
          heard = statuses;
        });
    });
    await flush();
    expect(mockGet).toHaveBeenCalledTimes(2);

    // The poll read the top-up before it moved; the fresh read sees it moved.
    await act(async () => poll.answer(record('quoted')));
    expect(heard).toBeUndefined();
    await act(async () => fresh.answer(record('pending')));
    await flush();

    expect(heard).toEqual({ 'est-1': 'pending' });
    expect(latest().statuses).toEqual({ 'est-1': 'pending' });
  });

  it('reads again even when the last read has only just landed', async () => {
    mockGet.mockResolvedValueOnce(record('quoted')).mockResolvedValueOnce(record('confirmed'));
    await mount();
    await flush();
    expect(latest().statuses).toEqual({ 'est-1': 'quoted' });

    let heard: Record<string, WalletTopUpStatus | null> | undefined;
    await act(async () => {
      heard = await latest().readAfresh();
    });

    expect(mockGet).toHaveBeenCalledTimes(2);
    expect(heard).toEqual({ 'est-1': 'confirmed' });
  });

  it('answers the last status known when the fresh read fails', async () => {
    mockGet
      .mockResolvedValueOnce(record('quoted'))
      .mockRejectedValueOnce(new Error('network down'));
    await mount();
    await flush();

    let heard: Record<string, WalletTopUpStatus | null> | undefined;
    await act(async () => {
      heard = await latest().readAfresh();
    });

    expect(mockGet).toHaveBeenCalledTimes(2);
    expect(heard).toEqual({ 'est-1': 'quoted' });
  });
});
