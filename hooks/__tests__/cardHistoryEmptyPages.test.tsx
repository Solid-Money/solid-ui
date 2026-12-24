import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { cardTransactionsQueryKey, useCardTransactions } from '@/hooks/useCardTransactions';
import { fetchSpendingHistory } from '@/hooks/useSpendingInsights';
import { getCardTransactions } from '@/lib/api';
import { CardTransaction, CardTransactionCategory, CardTransactionsResponse } from '@/lib/types';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

jest.mock('@/lib/api', () => ({ getCardTransactions: jest.fn() }));
jest.mock('@/hooks/useCashbacks', () => ({ useCashbacks: () => ({ data: [] }) }));
jest.mock('@/hooks/useRewards', () => ({ useRewardsUserData: () => ({ data: undefined }) }));

const row = (id: string, overrides: Partial<CardTransaction> = {}): CardTransaction =>
  ({
    id,
    category: CardTransactionCategory.PURCHASE,
    amount: '10.00',
    currency: 'usd',
    status: 'settled',
    description: '',
    merchant_name: 'Shop',
    posted_at: '2026-11-25T10:00:00.000Z',
    authorized_at: '2026-11-25T10:00:00.000Z',
    related_transaction_ids: [],
    ...overrides,
  }) as CardTransaction;

const response = (
  data: CardTransaction[],
  page: number,
  totalPages: number,
  token?: string,
): CardTransactionsResponse =>
  ({
    data,
    page,
    total_pages: totalPages,
    count: data.length,
    total_count: data.length,
    page_size: 50,
    ...(token && { pagination_token: token }),
  }) as CardTransactionsResponse;

/** The current card's history, then an empty page left in front of the previous card's. */
const historyWithEmptyPage = () =>
  (getCardTransactions as jest.Mock).mockImplementation((token?: string) => {
    if (!token) return Promise.resolve(response([row('wirex-1')], 1, 2, '1'));
    if (token === '1') return Promise.resolve(response([], 2, 3, 'previous-card:1'));
    return Promise.resolve(
      response(
        [row('rain-1', { previous_card: true, posted_at: '2026-09-27T19:41:29.881Z' })],
        1,
        1,
      ),
    );
  });

beforeEach(() => jest.clearAllMocks());

describe('spending history — an empty page with more behind it', () => {
  it('follows the token past the empty page to the previous card', async () => {
    historyWithEmptyPage();

    const history = await fetchSpendingHistory(0);

    expect(getCardTransactions).toHaveBeenCalledTimes(3);
    expect(history.transactions.map(tx => tx.id)).toEqual(['wirex-1', 'rain-1']);
    expect(history.historyComplete).toBe(true);
  });

  it('still stops on a repeated numbered page that hands back no token', async () => {
    // Rain repeats its issuer rows on every numbered page.
    (getCardTransactions as jest.Mock).mockImplementation((_token?: string, page?: number) =>
      Promise.resolve(response([row('rain-1')], page ?? 1, 5)),
    );

    const history = await fetchSpendingHistory(0);

    expect(getCardTransactions).toHaveBeenCalledTimes(2);
    expect(history.historyComplete).toBe(true);
  });
});

describe('card history list — an empty page with more behind it', () => {
  let client: QueryClient;
  const seen: { query?: ReturnType<typeof useCardTransactions> } = {};
  const Probe = () => {
    const query = useCardTransactions();
    React.useEffect(() => {
      seen.query = query;
    });
    return null;
  };

  beforeEach(() => {
    client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  });
  afterEach(() => client.clear());

  const mount = async () => {
    let renderer: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(
        <QueryClientProvider client={client}>
          <Probe />
          {/* A second screen on the same query must not cancel the first's fetch. */}
          <Probe />
        </QueryClientProvider>,
      );
    });
    // Let any follow-up fetch start and settle: a few turns of the event loop
    // with nothing in flight before the test looks.
    let idleTurns = 0;
    for (let turn = 0; turn < 50 && idleTurns < 3; turn++) {
      await act(async () => {
        await new Promise(resolve => setTimeout(resolve, 0));
      });
      idleTurns = client.isFetching() === 0 ? idleTurns + 1 : 0;
    }
    return renderer!;
  };

  it('asks past an empty first page instead of showing nothing', async () => {
    (getCardTransactions as jest.Mock).mockImplementation((token?: string) =>
      Promise.resolve(
        token
          ? response([row('rain-1', { previous_card: true })], 1, 1)
          : response([], 1, 2, 'previous-card:1'),
      ),
    );

    const renderer = await mount();

    const rows = seen.query?.data?.pages.flatMap(page => page.data).map(tx => tx.id);
    expect(rows).toEqual(['rain-1']);
    expect(getCardTransactions).toHaveBeenCalledTimes(2);
    act(() => renderer.unmount());
  });

  it('does not keep asking once that page fails', async () => {
    (getCardTransactions as jest.Mock).mockImplementation((token?: string) =>
      token
        ? Promise.reject(new Error('down'))
        : Promise.resolve(response([], 1, 2, 'previous-card:1')),
    );

    const renderer = await mount();

    expect(getCardTransactions).toHaveBeenCalledTimes(2);
    expect(seen.query?.isFetchNextPageError).toBe(true);
    act(() => renderer.unmount());
  });

  it('leaves a non-empty page for the list to scroll', async () => {
    (getCardTransactions as jest.Mock).mockResolvedValue(response([row('wirex-1')], 1, 2, '1'));

    const renderer = await mount();

    expect(getCardTransactions).toHaveBeenCalledTimes(1);
    act(() => renderer.unmount());
  });

  it('leaves the cache alone for a reader that has the query switched off', async () => {
    // What the detail screen's cache read sees: an empty page with more behind it.
    client.setQueryData(cardTransactionsQueryKey, {
      pages: [{ data: [], nextPage: 'previous-card:1', hasNextPage: true }],
      pageParams: [undefined],
    });
    const DisabledProbe = () => {
      useCardTransactions({ enabled: false });
      return null;
    };

    let renderer: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(
        <QueryClientProvider client={client}>
          <DisabledProbe />
        </QueryClientProvider>,
      );
    });
    for (let turn = 0; turn < 3; turn++) {
      await act(async () => {
        await new Promise(resolve => setTimeout(resolve, 0));
      });
    }

    expect(getCardTransactions).not.toHaveBeenCalled();
    act(() => renderer!.unmount());
  });
});
