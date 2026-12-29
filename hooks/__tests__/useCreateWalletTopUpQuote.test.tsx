import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { useCreateWalletTopUpQuote } from '@/hooks/useWalletTopUp';
import { createWalletTopUpQuote } from '@/lib/api';

import type { WalletTopUpQuoteRequest } from '@/lib/types/wallet-topup';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

/**
 * The backend charges Solid's fee only on a quote whose app shows it, so this
 * build, which shows it on the review step, says so on every quote.
 */

jest.mock('@/lib/api', () => ({ getWalletTopUp: jest.fn(), createWalletTopUpQuote: jest.fn() }));
jest.mock('@/lib/utils', () => ({ withRefreshToken: (call: () => unknown) => call() }));

const mockCreate = createWalletTopUpQuote as jest.MockedFunction<typeof createWalletTopUpQuote>;

const REQUEST: WalletTopUpQuoteRequest = {
  amount: '100.00',
  currency: 'USD',
  paymentMethod: 'apple_pay',
  platform: 'ios',
};

let root: any;
let client: QueryClient;

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  mockCreate.mockReset();
  mockCreate.mockResolvedValue({} as never);
});

afterEach(async () => {
  await act(async () => root?.unmount());
  client?.clear();
});

it("asks for a quote that shows Solid's fee", async () => {
  client = new QueryClient();
  const seen: ReturnType<typeof useCreateWalletTopUpQuote>[] = [];
  const Probe = () => {
    seen.push(useCreateWalletTopUpQuote());
    return null;
  };
  await act(async () => {
    root = create(
      <QueryClientProvider client={client}>
        <Probe />
      </QueryClientProvider>,
    );
  });

  await act(async () => {
    await seen[seen.length - 1].mutateAsync(REQUEST);
  });

  expect(mockCreate).toHaveBeenCalledWith({ ...REQUEST, showsSolidFee: true });
});
