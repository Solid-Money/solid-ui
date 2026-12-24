import { useEffect, useMemo } from 'react';
import { InfiniteData, useInfiniteQuery } from '@tanstack/react-query';

import { getCardTransactions } from '@/lib/api';
import { CardTransaction, CardTransactionsResponse } from '@/lib/types';

/** One page of the card history as the infinite query caches it. */
export type CardTransactionsPage = {
  data: CardTransactionsResponse['data'];
  nextPage: string | undefined;
  hasNextPage: boolean;
};

/**
 * `enabled` exists for callers that render for cardholders and non-cardholders
 * alike (the merged activity feed): there is no card history to ask for without
 * a card, and the request errors rather than coming back empty.
 */
export const useCardTransactions = (options?: { enabled?: boolean }) => {
  const query = useInfiniteQuery<
    CardTransactionsPage,
    Error,
    InfiniteData<CardTransactionsPage>,
    string[],
    string | undefined
  >({
    enabled: options?.enabled ?? true,
    queryKey: cardTransactionsQueryKey,
    queryFn: async ({ pageParam }) => {
      const response = await getCardTransactions(pageParam);
      return {
        data: response.data,
        nextPage: response.pagination_token,
        hasNextPage: response.page < response.total_pages,
      };
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: lastPage => lastPage.nextPage,
    maxPages: 10, // Limit pages in memory to prevent memory issues with large transaction history
  });

  // An empty page can still have more behind it: the backend hands back the
  // current card's page with the previous card's history behind a token when it
  // could not read that history alongside it. Nothing on an empty page can be
  // scrolled to its end, so a list showing it would sit on "No transactions yet"
  // and never ask for the rest. Ask once on the list's behalf; a failed ask is
  // left to the screen's own error and retry rather than repeated here.
  // Only for a reader that has the query switched on: one that turned it off
  // (the detail screen reading a row from the cache) only looks at what is
  // there, and `fetchNextPage` would fetch regardless of `enabled`.
  const enabled = options?.enabled ?? true;
  const { data, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = query;
  const lastPage = data?.pages[data.pages.length - 1];
  const lastPageEmpty = !!lastPage && lastPage.data.length === 0;
  useEffect(() => {
    if (enabled && lastPageEmpty && hasNextPage && !isFetchingNextPage && !isFetchNextPageError) {
      // Several screens read this query at once; without `cancelRefetch: false`
      // each one's ask would cancel and restart the one already in flight.
      void fetchNextPage({ cancelRefetch: false });
    }
  }, [
    enabled,
    lastPageEmpty,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    fetchNextPage,
  ]);

  return query;
};

export const cardTransactionsQueryKey = ['cardTransactions'];

/**
 * The spending insights' history, which sits under the card history's root so a
 * manual refresh of one reaches the other. Anything that writes to the list
 * itself has to name {@link cardTransactionsQueryKey} exactly, or it reaches
 * these too.
 */
export const spendingHistoryQueryKey = [...cardTransactionsQueryKey, 'insights'];

/** One transaction's own read, as the activity detail screen makes it. */
export const cardTransactionQueryKey = (transactionId: string | null | undefined) => [
  'card-transaction',
  transactionId,
];

/**
 * One transaction out of the cached card history.
 *
 * The detail screen's own read can come back empty — the issuer does not serve
 * a single-transaction read for every row it puts in the feed (Wirex 404s
 * declined ones) — and the feed row the user tapped already carries the
 * merchant, amount, currency and status that screen leads with. Reading it from
 * the cache costs no request in the case that matters: the list is what the
 * user came from, so it is already there.
 *
 * `fetchIfMissing` loads the first page for the cold case — a deep link or a
 * web refresh straight onto the detail route, where no list has run.
 */
export const useCardTransactionFromList = (
  transactionId?: string | null,
  options?: { fetchIfMissing?: boolean },
): { transaction: CardTransaction | undefined; isFetching: boolean } => {
  const { data, isFetching } = useCardTransactions({
    enabled: !!transactionId && !!options?.fetchIfMissing,
  });

  const transaction = useMemo(() => {
    if (!transactionId) return undefined;
    return data?.pages
      .flatMap(page => page.data)
      .find(cardTransaction => cardTransaction.id === transactionId);
  }, [data, transactionId]);

  return { transaction, isFetching };
};
