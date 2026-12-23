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
    mutationFn: (body: WalletTopUpQuoteRequest) =>
      withRefreshToken(() => createWalletTopUpQuote(body)),
  });

const statusQueryKey = (estimationId: string | null | undefined) => [
  WALLET_TOPUP_STATUS_QUERY_KEY,
  estimationId,
];

/** One top-up's status, polled until it settles. */
const statusQuery = (estimationId: string | null | undefined) => ({
  queryKey: statusQueryKey(estimationId),
  queryFn: () => withRefreshToken(() => getWalletTopUp(estimationId!)),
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

/** The last read of a watched top-up: its status, and when a read last landed or failed. */
export interface WalletTopUpRead {
  status: WalletTopUpStatus | null;
  readAt: number;
  failedAt: number;
}

const NO_READ: WalletTopUpRead = { status: null, readAt: 0, failedAt: 0 };

/**
 * Several top-ups polled at once, keyed by estimation: payments the review
 * cannot see, any of which may still go through. `combine` keeps the reads'
 * identity until one of them moves, so effects on it run only on news.
 */
export const useWalletTopUpStatuses = (estimationIds: string[]) => {
  const queryClient = useQueryClient();
  const reads = useQueries({
    queries: estimationIds.map(statusQuery),
    combine: results => {
      const byId: Record<string, WalletTopUpRead> = {};
      estimationIds.forEach((estimationId, index) => {
        const result = results[index];
        byId[estimationId] = result
          ? {
              status: result.data?.status ?? null,
              readAt: result.dataUpdatedAt,
              failedAt: result.errorUpdatedAt,
            }
          : NO_READ;
      });
      return byId;
    },
  });
  const ids = estimationIds.join(',');
  /** Reads every one of them again now. */
  const refetch = useCallback(
    () =>
      Promise.all(
        (ids ? ids.split(',') : []).map(estimationId =>
          queryClient.refetchQueries({ queryKey: statusQueryKey(estimationId), exact: true }),
        ),
      ),
    [ids, queryClient],
  );
  return { reads, refetch };
};
