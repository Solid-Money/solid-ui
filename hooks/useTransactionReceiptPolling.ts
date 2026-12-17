import { useEffect, useMemo, useRef } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { getTransactionReceipt } from 'viem/actions';

import { canFinalizeFromSourceReceipt, layerzeroSourceHash } from '@/constants/transaction';
import { useActivityActions } from '@/hooks/useActivityActions';
import { ActivityEvent, TransactionStatus } from '@/lib/types';
import { getLayerZeroTransaction, layerzeroDeliveryStatus } from '@/lib/utils/layerzero';
import { publicClient } from '@/lib/wagmi';

/** Whether a PROCESSING activity can be settled here, and how. */
const settlement = (activity: ActivityEvent): 'receipt' | 'layerzero' | undefined => {
  if (activity.status !== TransactionStatus.PROCESSING || !activity.chainId) return undefined;
  // Vault shares moved over a teller: done once LayerZero delivers, which the flow that sent
  // them may not have stayed to see.
  if (layerzeroSourceHash(activity)) return 'layerzero';
  // Anything else that has to cross a bridge stays PROCESSING after the source tx mines: the
  // bridge fill takes minutes and is confirmed by the backend (Rain collateral webhook / bridge
  // deposit workflow), not this receipt.
  return activity.hash && canFinalizeFromSourceReceipt(activity) ? 'receipt' : undefined;
};

/**
 * The activity's settled status, or undefined while it isn't settled yet.
 *
 * A teller move is failed when its source transaction reverted, which sends no message, and done
 * once LayerZero delivers. It is never failed over a message that went out: a failed delivery is
 * shown on the swap's tracker rather than guessed at here.
 */
const settledStatus = async (activity: ActivityEvent): Promise<TransactionStatus | undefined> => {
  try {
    if (settlement(activity) === 'layerzero') {
      const hash = layerzeroSourceHash(activity)! as `0x${string}`;
      const source = await getTransactionReceipt(publicClient(activity.chainId!), { hash });
      if (source.status !== 'success') return TransactionStatus.FAILED;
      const delivery = layerzeroDeliveryStatus(await getLayerZeroTransaction(hash));
      return delivery === 'delivered' ? TransactionStatus.SUCCESS : undefined;
    }
    const receipt = await getTransactionReceipt(publicClient(activity.chainId!), {
      hash: activity.hash as `0x${string}`,
    });
    if (receipt) {
      return receipt.status === 'success' ? TransactionStatus.SUCCESS : TransactionStatus.FAILED;
    }
  } catch {
    // Not available yet: keep polling.
  }
  return undefined;
};

/**
 * Settles a single activity stuck at PROCESSING: from its transaction receipt,
 * or for a teller move from LayerZero's delivery. Used on the activity detail
 * page.
 */
export const useTransactionReceiptPolling = (activity: ActivityEvent | null | undefined) => {
  const { updateActivity } = useActivityActions();

  const shouldPoll = !!activity && !!settlement(activity);

  return useQuery({
    queryKey: ['tx-receipt-poll', activity?.clientTxId, activity?.hash],
    queryFn: async () => {
      if (!activity) return null;
      const status = await settledStatus(activity);
      if (status) {
        updateActivity(activity.clientTxId, { status });
        return { status, confirmed: true };
      }
      return { status: activity.status, confirmed: false };
    },
    enabled: shouldPoll,
    refetchInterval: query => {
      const data = query.state.data;
      if (data?.confirmed) return false;
      return 5_000;
    },
    refetchIntervalInBackground: false,
    staleTime: 0,
    gcTime: 0,
  });
};

/**
 * Settles the activities stuck at PROCESSING, as `useTransactionReceiptPolling`
 * does one. Used on the activity list to resolve wallet transfers that didn't
 * get their receipt confirmed before the user navigated away, and teller moves
 * whose delivery the sending flow didn't stay to see.
 */
export const useProcessingActivitiesPolling = (activities: ActivityEvent[]) => {
  const { updateActivity } = useActivityActions();
  const confirmedRef = useRef<Set<string>>(new Set());

  const processingActivities = useMemo(
    () => activities.filter(a => !!settlement(a) && !confirmedRef.current.has(a.clientTxId)),
    [activities],
  );

  // `combine` (rather than reading the raw results array) keeps this
  // referentially stable: `useQueries` hands back a new array on every render,
  // which made the effect below re-run on each render of the activity list.
  const confirmedReceipts = useQueries({
    queries: processingActivities.map(activity => ({
      queryKey: ['tx-receipt-poll', activity.clientTxId, activity.hash],
      queryFn: async () => {
        const status = await settledStatus(activity);
        return status
          ? { clientTxId: activity.clientTxId, status, confirmed: true }
          : { clientTxId: activity.clientTxId, status: activity.status, confirmed: false };
      },
      refetchInterval: 10_000,
      refetchIntervalInBackground: false,
      staleTime: 0,
      gcTime: 0,
    })),
    combine: results =>
      results.flatMap(({ data }) =>
        data?.confirmed ? [{ clientTxId: data.clientTxId, status: data.status }] : [],
      ),
  });

  // Update activities when receipts are confirmed
  useEffect(() => {
    for (const { clientTxId, status } of confirmedReceipts) {
      if (confirmedRef.current.has(clientTxId)) continue;
      confirmedRef.current.add(clientTxId);
      updateActivity(clientTxId, { status });
    }
  }, [confirmedReceipts, updateActivity]);
};
