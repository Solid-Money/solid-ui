import React, { useEffect } from 'react';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';

import {
  CashbackAssetAccountChangedError,
  cashbackAssetQueryKey,
  useChooseCashbackAsset,
  useClaimCashbackAssetRewards,
} from '@/hooks/useCashbackAsset';
import { chooseCashbackAsset, claimCashbackAssetRewards } from '@/lib/api/cashback-asset';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

const mockUsers = {
  users: [
    { userId: 'account-a', selected: true },
    { userId: 'account-b', selected: false },
  ],
};
const select = (userId: string) => {
  mockUsers.users = mockUsers.users.map(user => ({ ...user, selected: user.userId === userId }));
};

jest.mock('@/store/useUserStore', () => {
  const useUserStore = (pick: (state: unknown) => unknown) => pick(mockUsers);
  useUserStore.getState = () => mockUsers;
  return { useUserStore };
});
jest.mock('@/lib/api/cashback-asset', () => ({
  chooseCashbackAsset: jest.fn(),
  claimCashbackAssetRewards: jest.fn(),
  fetchCashbackAsset: jest.fn(),
  fetchCashbackAssetHistory: jest.fn(),
  fetchCashbackAssetRewards: jest.fn(),
}));
jest.mock('@/lib/cashbackAsset', () => ({
  readCashbackAssetError: async () => ({ status: null, code: null }),
  readCashbackClaimError: async () => ({ status: null, code: null }),
}));
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
// Like the real helper: a 401 refreshes the token, then the request is made
// again. `mockOnRefresh` runs in between, where an account switch can land.
let mockOnRefresh: (() => void) | undefined;
jest.mock('@/lib/utils', () => ({
  withRefreshToken: async (request: () => Promise<unknown>) => {
    try {
      return await request();
    } catch (error) {
      if ((error as { status?: number })?.status !== 401) throw error;
      mockOnRefresh?.();
      return request();
    }
  },
}));

const flush = () => new Promise(resolve => setTimeout(resolve, 0));

/** Renders `useHook` against a real query client and hands back its latest result. */
const mount = async <T,>(useHook: () => T) => {
  // No garbage-collection timers, so nothing outlives the test.
  const client = new QueryClient({
    defaultOptions: {
      queries: { gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
  const current: { value?: T } = {};
  const Harness = () => {
    const value = useHook();
    useEffect(() => {
      current.value = value;
    }, [value]);
    return null;
  };
  let renderer: ReturnType<typeof create>;
  await act(async () => {
    renderer = create(
      <QueryClientProvider client={client}>
        <Harness />
      </QueryClientProvider>,
    );
  });
  const unmount = async () => {
    await act(() => renderer.unmount());
    client.clear();
  };
  return { client, current, unmount };
};

const pickerState = (asset: string) => ({ available: true, current: { asset } });

beforeEach(() => {
  select('account-a');
  onlineManager.setOnline(true);
  jest.mocked(chooseCashbackAsset).mockReset();
  jest.mocked(claimCashbackAssetRewards).mockReset();
  mockOnRefresh = undefined;
});

afterAll(() => onlineManager.setOnline(true));

describe('cashback asset mutations bind the account the user submitted for', () => {
  it('refuses a change started offline once the user has switched accounts', async () => {
    const { client, current, unmount } = await mount(useChooseCashbackAsset);
    client.setQueryData(cashbackAssetQueryKey('account-b'), pickerState('FUSE'));

    onlineManager.setOnline(false);
    await act(async () => {
      current.value!.mutate({
        asset: 'BTC' as never,
        from: 'FUSE' as never,
        firstPick: false,
        source: 'settings' as never,
      });
      await flush();
    });
    const [mutation] = client.getMutationCache().getAll();
    expect(mutation.state.isPaused).toBe(true);
    expect(chooseCashbackAsset).not.toHaveBeenCalled();

    select('account-b');
    await act(async () => {
      onlineManager.setOnline(true);
      await flush();
      await flush();
    });

    expect(chooseCashbackAsset).not.toHaveBeenCalled();
    expect(mutation.state.error).toBeInstanceOf(CashbackAssetAccountChangedError);
    expect(client.getQueryData(cashbackAssetQueryKey('account-b'))).toEqual(pickerState('FUSE'));
    await unmount();
  });

  it("writes an answer that lands after a switch to the submitting account's cache", async () => {
    let answer!: (state: unknown) => void;
    jest
      .mocked(chooseCashbackAsset)
      .mockReturnValueOnce(new Promise(resolve => (answer = resolve)) as never);
    const { client, current, unmount } = await mount(useChooseCashbackAsset);
    client.setQueryData(cashbackAssetQueryKey('account-b'), pickerState('FUSE'));

    await act(async () => {
      current.value!.mutate({
        asset: 'BTC' as never,
        from: 'FUSE' as never,
        firstPick: false,
        source: 'settings' as never,
      });
      await flush();
    });
    expect(chooseCashbackAsset).toHaveBeenCalledWith('BTC');

    select('account-b');
    await act(async () => {
      answer(pickerState('BTC'));
      await flush();
      await flush();
    });

    expect(client.getQueryData(cashbackAssetQueryKey('account-a'))).toEqual(pickerState('BTC'));
    expect(client.getQueryData(cashbackAssetQueryKey('account-b'))).toEqual(pickerState('FUSE'));
    await unmount();
  });

  it('does not retry a change after a token refresh once the user has switched accounts', async () => {
    jest.mocked(chooseCashbackAsset).mockRejectedValueOnce({ status: 401 });
    mockOnRefresh = () => select('account-b');
    const { client, current, unmount } = await mount(useChooseCashbackAsset);

    await act(async () => {
      current.value!.mutate({
        asset: 'BTC' as never,
        from: 'FUSE' as never,
        firstPick: false,
        source: 'settings' as never,
      });
      await flush();
      await flush();
    });

    // The first attempt went out for account A; the retry, after the switch, did not.
    expect(chooseCashbackAsset).toHaveBeenCalledTimes(1);
    const [mutation] = client.getMutationCache().getAll();
    expect(mutation.state.error).toBeInstanceOf(CashbackAssetAccountChangedError);
    await unmount();
  });

  it('retries a change after a token refresh for the same account', async () => {
    jest
      .mocked(chooseCashbackAsset)
      .mockRejectedValueOnce({ status: 401 })
      .mockResolvedValueOnce(pickerState('BTC') as never);
    const { client, current, unmount } = await mount(useChooseCashbackAsset);

    await act(async () => {
      current.value!.mutate({
        asset: 'BTC' as never,
        from: 'FUSE' as never,
        firstPick: false,
        source: 'settings' as never,
      });
      await flush();
      await flush();
    });

    expect(chooseCashbackAsset).toHaveBeenCalledTimes(2);
    expect(client.getQueryData(cashbackAssetQueryKey('account-a'))).toEqual(pickerState('BTC'));
    await unmount();
  });

  it('refuses a claim started offline once the user has switched accounts', async () => {
    const { client, current, unmount } = await mount(useClaimCashbackAssetRewards);

    onlineManager.setOnline(false);
    await act(async () => {
      current.value!.mutate({ assets: ['BTC' as never], scope: 'asset', usd: 12.5 });
      await flush();
    });
    const [mutation] = client.getMutationCache().getAll();
    expect(mutation.state.isPaused).toBe(true);

    select('account-b');
    await act(async () => {
      onlineManager.setOnline(true);
      await flush();
      await flush();
    });

    expect(claimCashbackAssetRewards).not.toHaveBeenCalled();
    expect(mutation.state.error).toBeInstanceOf(CashbackAssetAccountChangedError);
    await unmount();
  });

  it('sends a claim with the total the user confirmed', async () => {
    jest.mocked(claimCashbackAssetRewards).mockResolvedValueOnce({
      claimId: 'claim-1',
      claimedUsd: 12.5,
      processingUsd: 0,
      failedUsd: 0,
      results: [],
    } as never);
    const { current, unmount } = await mount(useClaimCashbackAssetRewards);

    await act(async () => {
      current.value!.mutate({ assets: ['BTC' as never], scope: 'asset', usd: 12.5 });
      await flush();
      await flush();
    });

    expect(claimCashbackAssetRewards).toHaveBeenCalledWith(['BTC'], 12.5);
    await unmount();
  });
});
