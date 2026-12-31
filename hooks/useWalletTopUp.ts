import { useCallback } from 'react';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';

import { createWalletTopUpQuote, getWalletTopUp } from '@/lib/api';
import { withRefreshToken } from '@/lib/utils';
import { isWalletTopUpSettled } from '@/lib/walletTopUp';

import type {
  WalletTopUpQuoteRequest,
  WalletTopUpRecord,
  WalletTopUpStatus,
} from '@/lib/types/wallet-topup';

export const WALLET_TOPUP_STATUS_QUERY_KEY = 'walletTopUpStatus';

/** How often the status step asks where the top-up is. */
export const WALLET_TOPUP_POLL_INTERVAL_MS = 3000;

/**
 * Price a top-up and mint the checkout token for it.
 *
 * Not retried: every call mints a fresh token and estimate, so a retry is the
 * user's to make. Re-arming after a quote expires calls this again.
 */
export const useCreateWalletTopUpQuote = () =>
  useMutation({
    // This build shows Solid's fee on the review step, so it says so: the
    // backend charges the fee only on a quote that will show it.
    mutationFn: (body: WalletTopUpQuoteRequest) =>
      withRefreshToken(() => createWalletTopUpQuote({ ...body, showsSolidFee: true })),
  });

const statusQueryKey = (estimationId: string | null | undefined) => [
  WALLET_TOPUP_STATUS_QUERY_KEY,
  estimationId,
];

/** Reads one top-up's status from the backend, which refreshes it from Wirex. */
const readStatus = (estimationId: string) => withRefreshToken(() => getWalletTopUp(estimationId));

/** One top-up's status, polled until it settles. */
const statusQuery = (estimationId: string | null | undefined) => ({
  queryKey: statusQueryKey(estimationId),
  queryFn: () => readStatus(estimationId!),
  enabled: !!estimationId,
  refetchInterval: (query: { state: { data?: WalletTopUpRecord } }) =>
    isWalletTopUpSettled(query.state.data?.status) ? false : WALLET_TOPUP_POLL_INTERVAL_MS,
  // A missed poll is made up by the next one.
  retry: false,
  staleTime: 0,
});

/**
 * Where a top-up is, polled every few seconds until it settles — completed,
 * failed, expired, or held for review. The backend refreshes from Wirex on the
 * way, so polling here is all the status step needs.
 */
export const useWalletTopUpStatus = (estimationId: string | null | undefined) =>
  useQuery(statusQuery(estimationId));

/** Each watched top-up's last known status, keyed by estimation. */
export type WalletTopUpStatuses = Record<string, WalletTopUpStatus | null>;

/**
 * Several top-ups polled at once, keyed by estimation: payments the review
 * cannot see, any of which may still go through. `combine` keeps the statuses'
 * identity until one of them changes, so effects on it run only on news.
 */
export const useWalletTopUpStatuses = (estimationIds: string[]) => {
  const queryClient = useQueryClient();
  const statuses = useQueries({
    queries: estimationIds.map(statusQuery),
    combine: (results): WalletTopUpStatuses =>
      Object.fromEntries(
        estimationIds.map((estimationId, index) => [
          estimationId,
          results[index]?.data?.status ?? null,
        ]),
      ),
  });
  const ids = estimationIds.join(',');
  /**
   * Reads every one of them again, each from a request made after this call:
   * a read already under way is dropped, as it may have begun before. Resolves
   * once all have landed or failed, with what each found — the last status
   * known for one that failed.
   */
  const readAfresh = useCallback(async (): Promise<WalletTopUpStatuses> => {
    const list = ids ? ids.split(',') : [];
    await Promise.all(
      list.map(estimationId =>
        queryClient.cancelQueries({ queryKey: statusQueryKey(estimationId), exact: true }),
      ),
    );
    const reads = await Promise.allSettled(
      list.map(estimationId =>
        queryClient.fetchQuery({
          queryKey: statusQueryKey(estimationId),
          queryFn: () => readStatus(estimationId),
          retry: false,
          staleTime: 0,
        }),
      ),
    );
    return Object.fromEntries(
      list.map((estimationId, index) => {
        const read = reads[index];
        return [
          estimationId,
          read.status === 'fulfilled'
            ? read.value.status
            : (queryClient.getQueryData<WalletTopUpRecord>(statusQueryKey(estimationId))?.status ??
              null),
        ];
      }),
    );
  }, [ids, queryClient]);
  return { statuses, readAfresh };
};
