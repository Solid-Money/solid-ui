import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { marketingConsentQueryKey, useMarketingConsent } from '@/hooks/useMarketingConsent';
import { getMarketingConsent, updateMarketingConsent } from '@/lib/api';
import { MarketingConsent } from '@/lib/types';

const { act, create } = jest.requireActual('react-test-renderer');

let mockBeforeAttempt: () => Promise<void> = () => Promise.resolve();
jest.mock('@/lib/utils', () => ({
  withRefreshToken: async (fn: () => unknown) => {
    await mockBeforeAttempt();
    return fn();
  },
}));

const mockUsers: { users: { userId: string; selected: boolean; email?: string }[] } = {
  users: [
    { userId: 'account-a', selected: true, email: 'a@example.com' },
    { userId: 'account-b', selected: false, email: 'b@example.com' },
  ],
};
jest.mock('@/store/useUserStore', () => {
  const useUserStore = (pick: (state: unknown) => unknown) => pick(mockUsers);
  useUserStore.getState = () => mockUsers;
  return { useUserStore };
});
jest.mock('@/lib/api', () => ({
  getMarketingConsent: jest.fn(),
  updateMarketingConsent: jest.fn(),
}));

const getConsent = jest.mocked(getMarketingConsent);
const updateConsent = jest.mocked(updateMarketingConsent);

const OFF: MarketingConsent = {
  marketingConsent: false,
  consentedAt: null,
  withdrawnAt: '2026-11-30T10:00:00.000Z',
  hasEmail: true,
};

let client: QueryClient;
let root: any;
let hook: ReturnType<typeof useMarketingConsent>;

function Probe() {
  const value = useMarketingConsent();
  React.useEffect(() => {
    hook = value;
  });
  return null;
}

const flush = () => act(async () => new Promise(resolve => setTimeout(resolve, 0)));

const tree = () => (
  <QueryClientProvider client={client}>
    <Probe />
  </QueryClientProvider>
);

beforeEach(async () => {
  jest.clearAllMocks();
  mockBeforeAttempt = () => Promise.resolve();
  mockUsers.users = [
    { userId: 'account-a', selected: true, email: 'a@example.com' },
    { userId: 'account-b', selected: false, email: 'b@example.com' },
  ];
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  getConsent.mockResolvedValue(OFF);
  await act(async () => {
    root = create(
      <QueryClientProvider client={client}>
        <Probe />
      </QueryClientProvider>,
    );
  });
  await flush();
});

afterEach(() => {
  act(() => root.unmount());
  client.clear();
});

describe('useMarketingConsent', () => {
  it('loads the saved choice', () => {
    expect(hook.consent).toEqual(OFF);
  });

  it('moves the switch at once and keeps what the server saved', async () => {
    let resolveSave: (value: MarketingConsent) => void = () => undefined;
    updateConsent.mockReturnValue(
      new Promise(resolve => {
        resolveSave = resolve;
      }),
    );

    act(() => hook.setConsent(true));
    await flush();
    expect(updateConsent).toHaveBeenCalledWith(true, 'account-a');
    expect(getConsent).toHaveBeenCalledWith('account-a');
    expect(hook.consent?.marketingConsent).toBe(true);
    expect(hook.isSaving).toBe(true);

    const saved: MarketingConsent = {
      ...OFF,
      marketingConsent: true,
      consentedAt: '2026-12-02T10:00:00.000Z',
      withdrawnAt: null,
    };
    await act(async () => resolveSave(saved));
    await flush();
    expect(hook.consent).toEqual(saved);
    expect(hook.isSaving).toBe(false);
  });

  it('puts the switch back when the save fails', async () => {
    updateConsent.mockRejectedValue(new Error('offline'));

    act(() => hook.setConsent(true));
    await flush();
    await flush();

    expect(hook.consent?.marketingConsent).toBe(false);
    expect(hook.saveFailed).toBe(true);
  });

  it('reads the choice again once the user adds an email address', async () => {
    mockUsers.users = [{ userId: 'account-a', selected: true }];
    getConsent.mockResolvedValue({ ...OFF, hasEmail: false });
    await act(async () => root.update(tree()));
    await flush();
    expect(hook.consent?.hasEmail).toBe(false);

    getConsent.mockResolvedValue(OFF);
    mockUsers.users = [{ userId: 'account-a', selected: true, email: 'a@example.com' }];
    await act(async () => root.update(tree()));
    await flush();
    expect(hook.consent?.hasEmail).toBe(true);
  });

  it('keeps a save that settles after an account switch on the account that made it', async () => {
    let resolveSave: (value: MarketingConsent) => void = () => undefined;
    updateConsent.mockReturnValue(
      new Promise(resolve => {
        resolveSave = resolve;
      }),
    );
    act(() => hook.setConsent(true));
    await flush();

    // Switch to account B, whose choice is off.
    const accountB: MarketingConsent = { ...OFF, withdrawnAt: '2026-12-01T00:00:00.000Z' };
    getConsent.mockResolvedValue(accountB);
    mockUsers.users = mockUsers.users.map(user => ({
      ...user,
      selected: user.userId === 'account-b',
    }));
    await act(async () => root.update(tree()));
    await flush();
    expect(hook.consent).toEqual(accountB);

    const savedForA: MarketingConsent = {
      ...OFF,
      marketingConsent: true,
      consentedAt: '2026-12-02T10:00:00.000Z',
      withdrawnAt: null,
    };
    await act(async () => resolveSave(savedForA));
    await flush();

    expect(hook.consent).toEqual(accountB);
    expect(client.getQueryData(marketingConsentQueryKey('account-a', 'a@example.com'))).toEqual(
      savedForA,
    );
  });
  it("never saves one account's choice with another account's token", async () => {
    // Held at the token refresh, as a slow one would be.
    let release: () => void = () => undefined;
    mockBeforeAttempt = () =>
      new Promise<void>(resolve => {
        release = resolve;
      });
    act(() => hook.setConsent(true));
    await flush();

    mockUsers.users = mockUsers.users.map(user => ({
      ...user,
      selected: user.userId === 'account-b',
    }));
    await act(async () => release());
    await flush();

    expect(updateConsent).not.toHaveBeenCalled();
    // Account A's switch went back: nothing was saved.
    expect(client.getQueryData(marketingConsentQueryKey('account-a', 'a@example.com'))).toEqual(
      OFF,
    );
  });
});
