import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { useMarketingConsent } from '@/hooks/useMarketingConsent';
import { getMarketingConsent, updateMarketingConsent } from '@/lib/api';
import { MarketingConsent } from '@/lib/types';

const { act, create } = jest.requireActual('react-test-renderer');

jest.mock('@/lib/utils', () => ({ withRefreshToken: (fn: () => unknown) => fn() }));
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

beforeEach(async () => {
  jest.clearAllMocks();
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
    expect(updateConsent).toHaveBeenCalledWith(true);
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
});
