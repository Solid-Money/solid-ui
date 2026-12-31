import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Hash, Hex } from 'viem';
import { useShallow } from 'zustand/react/shallow';

import { getStockVaultByTicker } from '@/constants/stockVaults';
import { getVaultKey } from '@/constants/withdraw';
import { isStockVaultRow } from '@/graphql/queries/stockVaults';
import { useAddressPoisoningConfig } from '@/hooks/useAddressPoisoningConfig';
import { useListedTokens } from '@/hooks/useListedTokens';
import useUser from '@/hooks/useUser';
import { constructActivity } from '@/lib/activityEvents';
import { isPoisonedActivity } from '@/lib/addressPoisoning';
import { fetchActivityEvents } from '@/lib/api';
import { ActivityEvent, TransactionStatus, TransactionType, VaultType } from '@/lib/types';
import { withRefreshToken } from '@/lib/utils';
import { isUnlistedTokenReceive } from '@/lib/utils/tokenAllowlist';
import { useAccountRefreshStore } from '@/store/useAccountRefreshStore';
import { useActivityStore } from '@/store/useActivityStore';

import { useActivityActions } from './useActivityActions';
import { useActivityRefresh } from './useActivityRefresh';
import { useUserTransactions } from './useAnalytics';
import {
  baseWithdrawRequestKey,
  isBaseWithdrawRequest,
  useBaseWithdrawRequests,
} from './useBaseWithdrawRequests';
import { useStockVaultTransactions } from './useStockVaultTransactions';

export interface CreateActivityParams {
  type: TransactionType;
  /**
   * Use this id instead of generating one. For activities the backend has
   * already created under its own id (a cross-chain send's `sendId`), so the
   * client row and the server row are the same record.
   */
  clientTxId?: string;
  title: string;
  shortTitle?: string;
  amount: string;
  symbol: string;
  chainId?: number;
  fromAddress?: string;
  toAddress?: string;
  userOpHash?: string;
  status?: TransactionStatus;
  metadata?: {
    description?: string;
    slippage?: string;
    platform?: string;
    tokenAddress?: string;
    [key: string]: any;
  };
}

export interface UpdateActivityParams {
  status?: TransactionStatus;
  hash?: string;
  url?: string;
  userOpHash?: string;
  metadata?: Record<string, any>;
}

export type TrackTransaction = <TransactionResult>(
  params: CreateActivityParams,
  executeTransaction: (onUserOpHash: (userOpHash: Hash) => void) => Promise<TransactionResult>,
) => Promise<TransactionResult>;

// Module-level dedup: when multiple components call useActivity() simultaneously,
// only one fetchPage(1) actually hits the network. Others wait for the same promise.
let _initialFetchPromise: Promise<void> | null = null;
let _initialFetchUserId: string | null = null;

export function useActivity() {
  const { user } = useUser();

  // Select only functions (stable references) and current user's events
  const bulkUpsertEvent = useActivityStore(state => state.bulkUpsertEvent);
  // Select only current user's events array to minimize re-renders
  // Using useShallow for array comparison
  const userEventsFromStore = useActivityStore(
    useShallow(state => (user?.userId ? state.events[user.userId] : undefined)),
  );
  const [cachedActivities, setCachedActivities] = useState<ActivityEvent[]>([]);

  // Pagination state (replaces React Query's useInfiniteQuery)
  const [currentPage, setCurrentPage] = useState(1);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [isFetchingNextPage, setIsFetchingNextPage] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const hasFetchedInitial = useRef(false);
  const fetchedForUserId = useRef<string | null>(null);

  const { refetchAll, isRefreshing, isSyncing, isSyncStale, canSync } = useActivityRefresh({
    syncOnAppActive: true,
    syncOnMount: true,
  });

  const { data: userTransactions } = useUserTransactions(user?.safeAddress);
  const withdrawVaults = useMemo(() => {
    const vaults = new Set<string>();
    for (const activity of userEventsFromStore ?? []) {
      if (activity?.type !== TransactionType.WITHDRAW) continue;
      const vault = getVaultKey(activity.symbol);
      if (vault) vaults.add(vault);
    }
    return vaults;
  }, [userEventsFromStore]);
  // soEURC, soETH and soFUSE requests sit on their own queues, indexed by their own
  // subgraphs — never by the USD one. Read only for users with a withdraw from that vault.
  const { data: eurTransactions } = useUserTransactions(
    withdrawVaults.has('EUR') ? user?.safeAddress : undefined,
    VaultType.EUR,
  );
  const { data: ethTransactions } = useUserTransactions(
    withdrawVaults.has('ETH') ? user?.safeAddress : undefined,
    VaultType.ETH,
  );
  const { data: fuseTransactions } = useUserTransactions(
    withdrawVaults.has('FUSE') ? user?.safeAddress : undefined,
    VaultType.FUSE,
  );
  // All eight stock vaults share one subgraph, read once for every stock withdraw (and
  // not at all in a build without it, where their queues are read instead).
  const hasStockWithdraws = [...withdrawVaults].some(key => !!getStockVaultByTicker(key));
  const { data: stockTransactions } = useStockVaultTransactions(
    hasStockWithdraws ? user?.safeAddress : undefined,
  );
  const listedTokens = useListedTokens();
  const poisoningConfig = useAddressPoisoningConfig();

  const withdraws = userTransactions?.withdraws;
  const eurWithdraws = eurTransactions?.withdraws;
  const ethWithdraws = ethTransactions?.withdraws;
  const fuseWithdraws = fuseTransactions?.withdraws;
  const stockWithdraws = stockTransactions?.withdraws;
  const baseWithdrawRequests = useBaseWithdrawRequests(userEventsFromStore);

  // Fetch a page of activities directly from the API and push to Zustand
  const fetchPage = useCallback(
    async (page: number) => {
      if (!user?.userId) return;
      try {
        const result = await withRefreshToken(() => fetchActivityEvents(page));
        if (!result?.docs) return;

        const events = result.docs
          .filter((tx): tx is ActivityEvent => tx != null)
          .map(tx => constructActivity(tx, user.safeAddress));

        if (events.length) {
          bulkUpsertEvent(user.userId, events);
        }

        setHasNextPage(!!result.hasNextPage);
        setCurrentPage(page);
      } catch (error) {
        console.error('Failed to fetch activity page:', error);
      }
    },
    [user?.userId, user?.safeAddress, bulkUpsertEvent],
  );

  // Initial fetch on mount (page 1 only).
  // Module-level dedup prevents 8+ parallel identical API calls when
  // multiple components using useActivity() mount simultaneously.
  useEffect(() => {
    if (!user?.userId) return;

    // Reset when user switches so the new user gets a fresh fetch
    if (fetchedForUserId.current && fetchedForUserId.current !== user.userId) {
      hasFetchedInitial.current = false;
      setCurrentPage(1);
      setHasNextPage(false);
    }

    if (hasFetchedInitial.current) return;
    hasFetchedInitial.current = true;
    fetchedForUserId.current = user.userId;
    setIsLoading(true);

    // If another instance is already fetching for this user, reuse its promise
    if (_initialFetchUserId === user.userId && _initialFetchPromise) {
      _initialFetchPromise.finally(() => setIsLoading(false));
      return;
    }

    _initialFetchUserId = user.userId;
    const thisPromise = fetchPage(1);
    _initialFetchPromise = thisPromise;
    thisPromise.finally(() => {
      setIsLoading(false);
      // Only clear if this is still the active promise (not replaced by a user switch)
      if (_initialFetchPromise === thisPromise) {
        _initialFetchPromise = null;
      }
    });
  }, [user?.userId, fetchPage]);

  // Load next page
  const fetchNextPage = useCallback(async () => {
    if (!hasNextPage || isFetchingNextPage) return;
    setIsFetchingNextPage(true);
    try {
      await fetchPage(currentPage + 1);
    } finally {
      setIsFetchingNextPage(false);
    }
  }, [hasNextPage, isFetchingNextPage, currentPage, fetchPage]);

  const refreshedPage = useAccountRefreshStore(state =>
    user?.userId ? state.latestPageByUser[user.userId] : undefined,
  );
  useEffect(() => {
    // Keep cached rows visible, but restart server pagination: new rows can
    // shift page boundaries, so the old cursor could otherwise skip history.
    if (!refreshedPage) return;
    setCurrentPage(1);
    setHasNextPage(refreshedPage.hasNextPage);
  }, [refreshedPage]);

  // Get user's activities from local storage
  const activities = useMemo(() => {
    if (!user?.userId || !userEventsFromStore) return [];

    // CRITICAL: Filter out null/corrupted activities FIRST before any map operations
    // This prevents "null is not an object (evaluating 't.type')" errors
    let userEvents = userEventsFromStore.filter(
      (activity): activity is ActivityEvent =>
        activity != null &&
        typeof activity === 'object' &&
        typeof activity.type === 'string' &&
        typeof activity.clientTxId === 'string' &&
        typeof activity.status === 'string',
    );

    // Base withdraw requests are read from their Base queue itself - soUSD's, or
    // a stock vault's: none has a subgraph. A request still in the queue - or not
    // read yet - is PROCESSING. A stock vault's, or a Base soFUSE request, that left is
    // SUCCESS or CANCELLED as its queue's events say. soUSD's are not read that far, so a request the
    // user cancelled in the app is CANCELLED and any other is SUCCESS; a request
    // the solver cancels after its deadline has no cancel activity, so it shows as
    // SUCCESS. The request id is attached so the activity screen can offer a cancel.
    const cancelledRequestIds = new Set(
      userEvents
        .filter(
          activity =>
            activity.type === TransactionType.CANCEL_WITHDRAW &&
            activity.status === TransactionStatus.SUCCESS &&
            typeof activity.metadata?.requestId === 'string',
        )
        .map(activity => (activity.metadata?.requestId as string).toLowerCase()),
    );
    userEvents = userEvents.map(activity => {
      if (!isBaseWithdrawRequest(activity)) return activity;
      const request = baseWithdrawRequests[baseWithdrawRequestKey(activity)];
      if (!request) return { ...activity, status: TransactionStatus.PROCESSING };
      const withRequestId = { ...activity, requestId: request.requestId };
      if (request.status === 'pending') {
        return { ...withRequestId, status: TransactionStatus.PROCESSING };
      }
      // Left the queue, but how it ended is not known yet: neither a success nor a cancel
      // until the queue's events say. No request id: it can no longer be cancelled.
      if (request.status === 'unresolved') {
        return { ...activity, status: TransactionStatus.PROCESSING };
      }
      return request.status === 'cancelled' ||
        cancelledRequestIds.has(request.requestId.toLowerCase())
        ? { ...withRequestId, status: TransactionStatus.CANCELLED }
        : withRequestId;
    });

    // Cross-reference WITHDRAW activities against the BoringQueue subgraph to
    // show the solver fulfillment status.  The on-chain withdraw request goes
    // through a solver queue — "SUCCESS" on-chain only means the request was
    // submitted, not that the user received USDC.  We show PENDING until the
    // solver marks it as SOLVED, and PROCESSING while the subgraph has the
    // request but hasn't been solved yet.
    //
    // When subgraph data is unavailable we now show PROCESSING (not PENDING)
    // to reflect that the on-chain tx succeeded and the request is in the queue.
    //
    // Each withdraw is matched against its own vault's subgraph: soEURC, soETH and
    // soFUSE against theirs, a stock vault's against its rows of the stocks subgraph,
    // soUSD (or no vault) against the USD one. A request read from its queue above
    // (soUSD and soETH on Base, soBTC on Ethereum, and a stock vault's in a build
    // without the stocks subgraph) is skipped here. A matched request carries its id,
    // and a cancelled one reads as CANCELLED rather than staying PROCESSING.
    userEvents = userEvents.map(activity => {
      if (
        activity.type !== TransactionType.WITHDRAW ||
        activity.status !== TransactionStatus.SUCCESS ||
        isBaseWithdrawRequest(activity)
      ) {
        return activity;
      }

      const vault = getVaultKey(activity.symbol);
      // soBTC has no subgraph. Its requests on the Ethereum queue (WBTC) are read on-chain above;
      // anything else stays processing rather than being looked up in the USD vault's
      // withdrawals, where it never appears.
      const stock = getStockVaultByTicker(vault ?? undefined);
      const vaultWithdraws = stock
        ? stockWithdraws?.filter(w => isStockVaultRow(w, stock.vault))
        : vault === 'BTC'
          ? undefined
          : vault === 'EUR'
            ? eurWithdraws
            : vault === 'ETH'
              ? ethWithdraws
              : vault === 'FUSE'
                ? fuseWithdraws
                : withdraws;

      // Subgraph data not yet available — show PROCESSING (on-chain tx succeeded,
      // waiting for solver fulfillment) instead of PENDING which implies the
      // user action hasn't been submitted.
      if (!vaultWithdraws) {
        return { ...activity, status: TransactionStatus.PROCESSING };
      }

      const matchingWithdraw = vaultWithdraws.find(w => {
        const activityHash = activity.hash?.toLowerCase();
        const activityUserOpHash = activity.userOpHash?.toLowerCase();
        const reqHash = w.requestTxHash?.toLowerCase();
        const solveHash = w.solveTxHash?.toLowerCase();

        if (activityHash && (reqHash === activityHash || solveHash === activityHash)) {
          return true;
        }
        // Also match by userOpHash for AA wallet transactions where the
        // bundled tx hash may differ from what the subgraph indexes.
        if (
          activityUserOpHash &&
          (reqHash === activityUserOpHash || solveHash === activityUserOpHash)
        ) {
          return true;
        }
        return false;
      });

      if (!matchingWithdraw) {
        // Not indexed yet. Show PROCESSING rather than PENDING since the
        // on-chain tx already succeeded.
        return { ...activity, status: TransactionStatus.PROCESSING };
      }

      // The request id lets the activity screen offer a cancel where the
      // request's queue allows one (soEURC on Base).
      const requestId = (matchingWithdraw.requestId as Hex | undefined) || undefined;
      if (matchingWithdraw.requestStatus === 'SOLVED') {
        return { ...activity, requestId }; // Keep SUCCESS
      }
      // A cancel the user made in the app counts before the subgraph indexes it.
      if (
        matchingWithdraw.requestStatus === 'CANCELLED' ||
        (requestId && cancelledRequestIds.has(requestId.toLowerCase()))
      ) {
        return { ...activity, requestId, status: TransactionStatus.CANCELLED };
      }
      // In the queue, not solved yet.
      return { ...activity, requestId, status: TransactionStatus.PROCESSING };
    });

    return userEvents
      .filter(activity => {
        // Filter out deleted activities
        if (activity.deleted) return false;
        // Filter out expired direct deposits
        if (
          activity.status === TransactionStatus.FAILED &&
          activity.metadata?.reason === 'expired'
        ) {
          return false;
        }
        // Airdropped spam tokens: hidden on the same list the balances use.
        if (isUnlistedTokenReceive(activity, listedTokens)) return false;
        // Address poisoning the backend has not swept yet (or swept while the
        // app was closed): zero-value transfers and fake-token sends an indexer
        // wrote, per the dashboard's switches.
        if (isPoisonedActivity(activity, listedTokens, poisoningConfig)) return false;
        return true;
      })
      .sort((a, b) => parseInt(b.timestamp) - parseInt(a.timestamp));
  }, [
    userEventsFromStore,
    user?.userId,
    withdraws,
    eurWithdraws,
    ethWithdraws,
    fuseWithdraws,
    stockWithdraws,
    listedTokens,
    poisoningConfig,
    baseWithdrawRequests,
  ]);

  useEffect(() => {
    if (activities?.length) {
      setCachedActivities(activities);
      return;
    }
    // Nothing stored yet (still loading): keep what an open screen already shows. Rows stored
    // but all filtered out (hidden, spam, poisoning once the token list loads) are gone, though,
    // and an open detail screen must drop the last of them too.
    if (userEventsFromStore?.length) setCachedActivities([]);
  }, [activities, userEventsFromStore]);

  // Get pending activities
  const pendingActivities = useMemo(() => {
    return activities.filter(
      activity =>
        activity.status === TransactionStatus.PENDING ||
        activity.status === TransactionStatus.DETECTED ||
        activity.status === TransactionStatus.PROCESSING,
    );
  }, [activities]);

  // Delegate action functions to useActivityActions (subscription-free).
  // Consumers that ONLY need actions should import from '@/hooks/useActivityActions' directly.
  const { createActivity, updateActivity, trackTransaction, getKey } = useActivityActions();

  return {
    activities,
    cachedActivities,
    pendingActivities,
    pendingCount: pendingActivities.length,
    // Pagination (direct fetch, no React Query)
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    getKey,
    createActivity,
    updateActivity,
    trackTransaction,
    refetchAll,
    // Sync state for UI indicators
    isSyncing,
    isRefreshing,
    isSyncStale,
    canSync,
  };
}
