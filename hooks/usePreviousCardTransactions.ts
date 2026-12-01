import { InfiniteData, useInfiniteQuery } from '@tanstack/react-query';

import { getPreviousCardTransactions } from '@/lib/api';
import { PreviousCardTransactionsResponse } from '@/lib/types';

export const previousCardTransactionsQueryKey = ['previousCardTransactions'];

/**
 * The history of the card the user replaced — the Rain card retired when they
 * moved to Wirex. The current card's feed starts from the switch, so without
 * this their earlier (USD) purchases are nowhere in the app.
 *
 * Pages are 100 transactions, newest first. The first page's `card` is null
 * when the user never replaced a card, which is how callers decide whether to
 * offer it at all.
 */
export const usePreviousCardTransactions = (options?: { enabled?: boolean }) =>
  useInfiniteQuery<
    PreviousCardTransactionsResponse,
    Error,
    InfiniteData<PreviousCardTransactionsResponse>,
    string[],
    number
  >({
    enabled: options?.enabled ?? true,
    queryKey: previousCardTransactionsQueryKey,
    queryFn: ({ pageParam }) => getPreviousCardTransactions(pageParam),
    initialPageParam: 1,
    getNextPageParam: lastPage =>
      lastPage.page < lastPage.total_pages ? lastPage.page + 1 : undefined,
    // A replaced card takes no new transactions.
    staleTime: 10 * 60 * 1000,
    maxPages: 10,
  });
