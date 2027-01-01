import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { privacyRequestsQueryKey, usePrivacyRequests } from '@/hooks/usePrivacyRequests';
import { createMyPrivacyRequest, getMyPrivacyRequests } from '@/lib/api';
import { AccountChangedError } from '@/lib/sendForAccount';
import { MyPrivacyRequests } from '@/lib/types';

const { act, create } = jest.requireActual('react-test-renderer');

let mockBeforeAttempt: () => Promise<void> = () => Promise.resolve();
jest.mock('@/lib/utils', () => ({
  withRefreshToken: async (fn: () => unknown) => {
    await mockBeforeAttempt();
    return fn();
  },
}));
jest.mock('@/lib/api', () => ({
  getMyPrivacyRequests: jest.fn(),
  createMyPrivacyRequest: jest.fn(),
}));

const mockUsers: { users: { userId: string; selected: boolean }[] } = { users: [] };
jest.mock('@/store/useUserStore', () => {
  const useUserStore = (pick: (state: unknown) => unknown) => pick(mockUsers);
  useUserStore.getState = () => mockUsers;
  return { useUserStore };
});

const getRequests = jest.mocked(getMyPrivacyRequests);
const createRequest = jest.mocked(createMyPrivacyRequest);

const NONE: MyPrivacyRequests = { enabled: true, requests: [] };
const OPEN_ERASURE: MyPrivacyRequests = {
  enabled: true,
  requests: [
    {
      id: 'r1',
      type: 'erasure',
      status: 'open',
      receivedAt: '2026-12-01T10:00:00.000Z',
      dueAt: '2026-12-31T10:00:00.000Z',
      completedAt: null,
    },
  ],
};

let client: QueryClient;
let root: any;
let hook: ReturnType<typeof usePrivacyRequests>;

function Probe() {
  const value = usePrivacyRequests();
  React.useEffect(() => {
    hook = value;
  });
  return null;
}

const tree = () => (
  <QueryClientProvider client={client}>
    <Probe />
  </QueryClientProvider>
);

const flush = () => act(async () => new Promise(resolve => setTimeout(resolve, 0)));

const selectAccount = (userId: string) => {
  mockUsers.users = [
    { userId: 'account-a', selected: userId === 'account-a' },
    { userId: 'account-b', selected: userId === 'account-b' },
  ];
};

beforeEach(async () => {
  jest.clearAllMocks();
  mockBeforeAttempt = () => Promise.resolve();
  selectAccount('account-a');
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  getRequests.mockResolvedValue(NONE);
  await act(async () => {
    root = create(tree());
  });
  await flush();
});

afterEach(() => {
  act(() => root.unmount());
  client.clear();
});

describe('usePrivacyRequests', () => {
  it('shows the request as soon as it is sent', async () => {
    createRequest.mockResolvedValue(OPEN_ERASURE);
    await act(async () => {
      await hook.send('erasure');
    });
    await flush();
    // Named for the account it was sent for, so the server can refuse it for
    // any other (web: another tab may have switched the session cookie).
    expect(createRequest).toHaveBeenCalledWith('erasure', 'account-a');
    expect(getRequests).toHaveBeenCalledWith('account-a');
    expect(hook.data).toEqual(OPEN_ERASURE);
  });

  it('keeps a response that arrives after an account switch on the account that sent it', async () => {
    let resolveSend: (value: MyPrivacyRequests) => void = () => undefined;
    createRequest.mockReturnValue(
      new Promise(resolve => {
        resolveSend = resolve;
      }),
    );
    let sent: Promise<unknown> = Promise.resolve();
    act(() => {
      sent = hook.send('erasure');
    });
    await flush();

    selectAccount('account-b');
    await act(async () => root.update(tree()));
    await flush();
    expect(hook.data).toEqual(NONE);

    await act(async () => {
      resolveSend(OPEN_ERASURE);
      await sent;
    });
    await flush();

    expect(hook.data).toEqual(NONE);
    expect(client.getQueryData(privacyRequestsQueryKey('account-a'))).toEqual(OPEN_ERASURE);
  });
  it('sends nothing for an account the user switched away from', async () => {
    // Held at the token refresh, as a slow one would be.
    let release: () => void = () => undefined;
    mockBeforeAttempt = () =>
      new Promise<void>(resolve => {
        release = resolve;
      });
    let sent: Promise<unknown> = Promise.resolve();
    act(() => {
      sent = hook.send('erasure');
    });
    await flush();

    selectAccount('account-b');
    await act(async () => {
      release();
      await sent.catch(() => undefined);
    });
    await expect(sent).rejects.toBeInstanceOf(AccountChangedError);
    expect(createRequest).not.toHaveBeenCalled();
  });

  it('lets no older list read overwrite a request just sent', async () => {
    let resolveRead: (value: MyPrivacyRequests) => void = () => undefined;
    getRequests.mockReturnValue(
      new Promise(resolve => {
        resolveRead = resolve;
      }),
    );
    act(() => {
      void client.refetchQueries({ queryKey: privacyRequestsQueryKey('account-a') });
    });
    await flush();

    createRequest.mockResolvedValue(OPEN_ERASURE);
    await act(async () => {
      await hook.send('erasure');
    });
    await act(async () => {
      resolveRead(NONE);
    });
    await flush();
    expect(hook.data).toEqual(OPEN_ERASURE);
  });
});
