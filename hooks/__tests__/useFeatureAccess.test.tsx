import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { useFeatureAccess, useHasFeature, useUiRefresh } from '@/hooks/useFeatureAccess';
import { getFeatureAccess } from '@/lib/api';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

jest.mock('@/lib/api', () => ({ getFeatureAccess: jest.fn() }));
jest.mock('@/hooks/useUser', () => ({
  __esModule: true,
  default: () => ({ user: mockUser.current }),
}));

jest.mock('@/store/useUserStore', () => ({
  useUserStore: (select: (state: { pendingAuthUserId: string | null }) => unknown) =>
    select({ pendingAuthUserId: mockUser.pendingAuthUserId }),
}));

const mockUser: {
  current: { userId: string } | undefined;
  pendingAuthUserId: string | null;
} = { current: undefined, pendingAuthUserId: null };
const mockGetFeatureAccess = getFeatureAccess as jest.MockedFunction<typeof getFeatureAccess>;

/** Mount the hook, let its query settle, and report what it answered. */
const run = async (useAccess: () => boolean) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const answers: boolean[] = [];
  const Probe = () => {
    answers.push(useAccess());
    return null;
  };
  let root: any;
  await act(async () => {
    root = create(
      <QueryClientProvider client={client}>
        <Probe />
      </QueryClientProvider>,
    );
  });
  // React Query hands results to observers on a timer tick, not a microtask.
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0));
  });
  await act(async () => root.unmount());
  client.clear();
  return answers;
};

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
  mockUser.current = { userId: 'user-1' };
  mockUser.pendingAuthUserId = null;
});

it('answers with what the server says for that feature', async () => {
  mockGetFeatureAccess.mockResolvedValue({
    features: { cashApp: true, onramper: true, cashout: false },
  });

  expect((await run(() => useHasFeature('onramper'))).at(-1)).toBe(true);
  expect((await run(() => useHasFeature('cashout'))).at(-1)).toBe(false);
});

it('is closed until the server answers, so nothing flashes on', async () => {
  mockGetFeatureAccess.mockResolvedValue({ features: { onramper: true } });

  expect((await run(() => useHasFeature('onramper')))[0]).toBe(false);
});

it.each([true, false, undefined])(
  'uses only Onramper access to enable the UI pilot (%s)',
  async onramper => {
    mockGetFeatureAccess.mockResolvedValue({
      features: { onramper, swap: true, cashout: true },
    });

    const answers = await run(useUiRefresh);

    expect(answers[0]).toBe(false);
    expect(answers.at(-1)).toBe(onramper === true);
  },
);

it('withholds the UI pilot during a passkey account switch', async () => {
  mockUser.pendingAuthUserId = 'user-1';
  mockGetFeatureAccess.mockResolvedValue({ features: { onramper: true } });

  expect(await run(useUiRefresh)).not.toContain(true);
  expect(mockGetFeatureAccess).not.toHaveBeenCalled();
});

it('stays closed when the request fails', async () => {
  mockGetFeatureAccess.mockRejectedValue(new Error('offline'));

  expect(await run(() => useHasFeature('onramper'))).not.toContain(true);
});

it('stays closed for a feature the server does not name', async () => {
  mockGetFeatureAccess.mockResolvedValue({ features: {} });

  expect((await run(() => useHasFeature('cashout'))).at(-1)).toBe(false);
});

it('does not ask without a signed-in user', async () => {
  mockUser.current = undefined;

  expect(await run(() => useHasFeature('onramper'))).not.toContain(true);
  expect(mockGetFeatureAccess).not.toHaveBeenCalled();
});

it('tells a failed check apart from "not on the whitelist"', async () => {
  mockGetFeatureAccess.mockRejectedValue(new Error('offline'));
  const client = new QueryClient();
  const states: ReturnType<typeof useFeatureAccess>[] = [];
  const Probe = () => {
    states.push(useFeatureAccess('supportChat'));
    return null;
  };
  let root: any;
  await act(async () => {
    root = create(
      <QueryClientProvider client={client}>
        <Probe />
      </QueryClientProvider>,
    );
  });
  // The hook retries once (after about a second) before it reports the failure.
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 1_500));
  });
  expect(states[0]).toMatchObject({ ready: false, isError: false });
  expect(states.at(-1)).toMatchObject({ hasFeature: false, ready: true, isError: true });
  await act(async () => root.unmount());
  client.clear();
});
