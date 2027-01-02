import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { readFresh, useCardSpendRegistration } from '@/hooks/useCardSpendRegistration';

const { act, create } = jest.requireActual('react-test-renderer');

const SAFE = '0x5ea4b6F633B8E3C4DB07A4A10EBBE0903D051d7b';

// One v1 multicall answer, in the order `readV1State` asks: a Safe that has not
// turned card spending on yet, which is what the affected customers had.
const V1_ANSWER = [
  false, // isRegistered
  false, // isModuleEnabledOn
  1_000_000_000n, // maxDailyLimitUsd
  5_000_000_000n, // maxMonthlyLimitUsd
  100_000_000n, // defaultDailyLimitUsd
  1_000_000_000n, // defaultMonthlyLimitUsd
  500_000_000n, // maxPerTxUsd
  false, // isPaused
  false, // safePaused
  {
    dailyLimit: 0n,
    monthlyLimit: 0n,
    pendingDailyLimit: 0n,
    pendingMonthlyLimit: 0n,
    dailyLimitActivationTime: 0n,
    spentToday: 0n,
    spentThisMonth: 0n,
    dailyRenewalTimestamp: 0n,
    monthlyRenewalTimestamp: 0n,
    timezoneOffset: 0n,
  }, // applicableSpendingLimit
  86_400n, // limitRaiseDelay
];

const mockMulticall = jest.fn();

jest.mock('@/lib/wagmi', () => ({
  publicClient: () => ({ multicall: mockMulticall }),
}));
jest.mock('@/constants/cardSpendV2', () => ({
  ...jest.requireActual('@/constants/cardSpendV2'),
  isCardSpendV2Configured: () => false,
}));
jest.mock('@/hooks/useCardProvider', () => ({
  useCardProvider: () => ({ provider: 'wirex' }),
}));
jest.mock('@/hooks/useUser', () => ({
  __esModule: true,
  default: () => ({ user: { safeAddress: SAFE }, safeAA: jest.fn() }),
}));
jest.mock('@/store/useUserStore', () => ({
  useUserStore: (select: (state: unknown) => unknown) =>
    select({ users: [{ userId: 'user-1', selected: true }] }),
}));
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
jest.mock('@/lib/execute', () => ({
  executeTransactions: jest.fn(),
  USER_CANCELLED_TRANSACTION: 'x',
}));
jest.mock('@/lib/api', () => ({}));
jest.mock('@sentry/react-native', () => ({ captureException: jest.fn() }));
jest.mock('@/lib/errors', () => ({
  getUserErrorMessage: (e: Error) => e.message,
  sanitizeTechnicalMessage: (m: string) => m,
}));
jest.mock('@/hooks/useBaseCore', () => ({ resolveBaseCore: jest.fn() }));
jest.mock('@/hooks/useEuroSpendEnablement', () => ({
  CARD_SPEND_DEPLOYMENTS_QUERY_KEY: 'cardSpendDeployments',
}));

const renderHook = (client: QueryClient) => {
  let result: ReturnType<typeof useCardSpendRegistration> | undefined;
  const Probe = () => {
    const registration = useCardSpendRegistration();
    React.useEffect(() => {
      result = registration;
    }, [registration]);
    return null;
  };
  act(() => {
    create(
      <QueryClientProvider client={client}>
        <Probe />
      </QueryClientProvider>,
    );
  });
  return () => result!;
};

describe('useCardSpendRegistration read retries', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockMulticall.mockReset();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('recovers from a brief Fuse RPC failure instead of showing the read error', async () => {
    mockMulticall
      .mockRejectedValueOnce(new Error('HTTP request failed'))
      .mockResolvedValue(V1_ANSWER);
    const client = new QueryClient();
    const read = renderHook(client);

    // First attempt fails; the hook keeps loading rather than reporting no registration.
    await act(async () => {
      await Promise.resolve();
    });
    expect(read().isLoading).toBe(true);

    // The retry lands after react-query's backoff and the sheet gets its data.
    await act(async () => {
      await jest.advanceTimersByTimeAsync(5_000);
    });
    expect(mockMulticall).toHaveBeenCalledTimes(2);
    expect(read().registration).not.toBeNull();
    expect(read().registration?.registered).toBe(false);
  });

  it('still gives up after the retries when the read keeps failing', async () => {
    mockMulticall.mockRejectedValue(new Error('HTTP request failed'));
    const client = new QueryClient();
    const read = renderHook(client);

    await act(async () => {
      await jest.advanceTimersByTimeAsync(30_000);
    });
    expect(mockMulticall).toHaveBeenCalledTimes(3);
    expect(read().registration).toBeNull();
    expect(read().isLoading).toBe(false);
  });

  it('runs the pre-write read on its own, without waiting for the screen read to retry', async () => {
    // The screen's first read fails and sits in react-query's retry backoff.
    mockMulticall
      .mockRejectedValueOnce(new Error('HTTP request failed'))
      .mockResolvedValue(V1_ANSWER);
    const client = new QueryClient();
    renderHook(client);
    await act(async () => {
      await Promise.resolve();
    });
    expect(mockMulticall).toHaveBeenCalledTimes(1);

    // A write's fresh read starts now and settles without any timer advancing, so it
    // did not join the screen read's retry chain.
    let fresh: Awaited<ReturnType<typeof readFresh>> | undefined;
    await act(async () => {
      fresh = await readFresh(client, 'user-1', SAFE, false);
    });
    expect(mockMulticall).toHaveBeenCalledTimes(2);
    expect(fresh?.registered).toBe(false);
  });

  it('fails the pre-write read straight away when the chain cannot be read', async () => {
    mockMulticall.mockRejectedValue(new Error('HTTP request failed'));
    const client = new QueryClient();

    await expect(readFresh(client, 'user-1', SAFE, false)).rejects.toThrow('HTTP request failed');
    expect(mockMulticall).toHaveBeenCalledTimes(1);
  });
});
