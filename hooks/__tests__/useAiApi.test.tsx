import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { useAllowAiApiCharges, useCreateAiApiKey } from '@/hooks/useAiApi';
import { confirmAiApiBilling, createAiApiKey } from '@/lib/api/ai-api';
import { executeTransactions } from '@/lib/execute';
import { pushApiKeyCreated } from '@/lib/gtm';
import { publicClient } from '@/lib/wagmi';
import { useUserStore } from '@/store/useUserStore';

const { act, create } = jest.requireActual('react-test-renderer');

const SAFE = '0xefca7E3C3E10F4523aE4D0203e6A98B9776F0291';
const MODULE = '0xFfadC8fD07743043fc751024e781f126Ddd20315';

const mockSafeAA = jest.fn(async () => ({ account: { address: SAFE } }));

jest.mock('react-native-toast-message', () => ({ show: jest.fn() }));
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
jest.mock('@/lib/errors', () => ({ showErrorToast: jest.fn() }));
jest.mock('@/lib/utils', () => ({ withRefreshToken: (fn: () => unknown) => fn() }));
jest.mock('@/lib/api/ai-api', () => ({
  confirmAiApiBilling: jest.fn(),
  createAiApiKey: jest.fn(),
}));
jest.mock('@/lib/gtm', () => ({ pushApiKeyCreated: jest.fn() }));
jest.mock('@/lib/execute', () => ({
  executeTransactions: jest.fn(),
  USER_CANCELLED_TRANSACTION: Symbol('cancel'),
}));
jest.mock('@/lib/wagmi', () => ({ publicClient: jest.fn() }));
jest.mock('@/hooks/useUser', () => ({
  __esModule: true,
  default: () => ({
    user: { userId: 'user-1', safeAddress: SAFE, suborgId: 'org-1', signWith: '0xsigner' },
    safeAA: mockSafeAA,
  }),
}));
jest.mock('@/store/useUserStore', () => {
  const state = { users: [{ userId: 'user-1', email: 'ada@example.com', selected: true }] };
  const useUserStore = (selector: (value: typeof state) => unknown) => selector(state);
  useUserStore.getState = () => state;
  return { useUserStore };
});

const getCode = jest.fn();
const readContract = jest.fn();
const execute = jest.mocked(executeTransactions);

let client: QueryClient;
let root: any;
let hook: ReturnType<typeof useAllowAiApiCharges>;
let creator: ReturnType<typeof useCreateAiApiKey>;

function Probe() {
  const value = useAllowAiApiCharges();
  const create = useCreateAiApiKey();
  React.useEffect(() => {
    hook = value;
    creator = create;
  });
  return null;
}

const allow = () =>
  hook.allow({
    requiredMandateUsd: 50,
    moduleAddress: MODULE,
    periodSeconds: 86400,
    chainId: 8453,
  });

beforeEach(async () => {
  jest.clearAllMocks();
  jest.mocked(publicClient).mockReturnValue({ getCode, readContract } as any);
  execute.mockResolvedValue({ transactionHash: '0xhash' } as any);
  jest.mocked(confirmAiApiBilling).mockResolvedValue({} as any);
  client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  await act(async () => {
    root = create(
      <QueryClientProvider client={client}>
        <Probe />
      </QueryClientProvider>,
    );
  });
});

afterEach(async () => {
  await act(async () => root.unmount());
  client.clear();
});

it('enables the module on a Wallet whose Safe is not deployed on Base yet', async () => {
  // A Safe with no code: asking it isModuleEnabled would fail, so it isn't asked.
  getCode.mockResolvedValue('0x');

  await act(async () => {
    await expect(allow()).resolves.toBe(true);
  });

  expect(readContract).not.toHaveBeenCalled();
  const [, transactions] = execute.mock.calls[0];
  expect(transactions).toHaveLength(2);
  expect(transactions[0].to).toBe(SAFE);
  expect(transactions[1].to).toBe(MODULE);
  expect(confirmAiApiBilling).toHaveBeenCalledWith({ transactionHash: '0xhash' });
});

it('only writes the mandate when the deployed Safe already has the module', async () => {
  getCode.mockResolvedValue('0x6080');
  readContract.mockResolvedValue(true);

  await act(async () => {
    await expect(allow()).resolves.toBe(true);
  });

  const [, transactions] = execute.mock.calls[0];
  expect(transactions).toHaveLength(1);
  expect(transactions[0].to).toBe(MODULE);
});

it('stops when the Safe can’t be read', async () => {
  getCode.mockRejectedValue(new Error('rpc down'));

  await act(async () => {
    await expect(allow()).rejects.toThrow('Couldn’t check your wallet. Please try again.');
  });

  expect(execute).not.toHaveBeenCalled();
});

it('pushes the Google Ads conversion once the backend returns the new key', async () => {
  jest.mocked(createAiApiKey).mockResolvedValue({ key: { id: 'key-1' }, secret: 'sk' } as any);

  await act(async () => {
    await creator.createKey({ name: 'Agent', monthlyLimitUsd: 20 });
  });

  expect(pushApiKeyCreated).toHaveBeenCalledTimes(1);
  expect(pushApiKeyCreated).toHaveBeenCalledWith('key-1', 'ada@example.com');
});

it('pushes no conversion when the key isn’t created', async () => {
  jest.mocked(createAiApiKey).mockRejectedValue(new Error('boom'));

  await act(async () => {
    await expect(creator.createKey({ name: 'Agent', monthlyLimitUsd: 20 })).rejects.toThrow('boom');
  });

  expect(pushApiKeyCreated).not.toHaveBeenCalled();
});

it('sends the email of the account that asked, even if another is selected by the time the key exists', async () => {
  let respond: (value: unknown) => void = () => {};
  jest.mocked(createAiApiKey).mockReturnValue(new Promise(resolve => (respond = resolve)) as any);
  const state = useUserStore.getState();
  const before = state.users;

  try {
    await act(async () => {
      const pending = creator.createKey({ name: 'Agent', monthlyLimitUsd: 20 });
      // Let the request go out as Ada, then switch to Bob before it returns.
      await Promise.resolve();
      state.users = [
        { ...before[0], selected: false },
        { userId: 'user-2', email: 'bob@example.com', selected: true } as any,
      ];
      respond({ key: { id: 'key-1' }, secret: 'sk' });
      await pending;
    });
  } finally {
    state.users = before;
  }

  expect(pushApiKeyCreated).toHaveBeenCalledWith('key-1', 'ada@example.com');
});
