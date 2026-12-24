import { useCallback, useState } from 'react';
import * as Sentry from '@sentry/react-native';
import { useQueryClient } from '@tanstack/react-query';
import { type Address, parseEther, parseUnits, TransactionReceipt } from 'viem';
import { getBalance } from 'viem/actions';
import { fuse } from 'viem/chains';

import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { useActivityActions } from '@/hooks/useActivityActions';
import { track } from '@/lib/analytics';
import { EXPO_PUBLIC_FUSE_GAS_RESERVE } from '@/lib/config';
import { UserCopyError } from '@/lib/errors/UserCopyError';
import {
  executeTransactions,
  USER_CANCELLED_TRANSACTION,
  UserOperationRevertedError,
} from '@/lib/execute';
import { refreshRewardsAfterSavings } from '@/lib/refreshRewardsAfterSavings';
import {
  bridgeFeeShortfallCopy,
  buildSoFuseBridgeCall,
  coversBridgeFee,
  getSoFuseBridgeRoute,
  isSoFuseBaseConfigured,
  readSoFuseBridgeFee,
  SOFUSE_DECIMALS,
  type SoFuseChainId,
} from '@/lib/soFuseBase';
import { Status, TransactionStatus, TransactionType } from '@/lib/types';
import { generateId } from '@/lib/utils/generate-id';
import { waitForLayerzeroTransaction } from '@/lib/utils/layerzero';
import { publicClient } from '@/lib/wagmi';

import useUser from './useUser';

/** The bridge user operation was sent but its outcome couldn't be read (not a confirmed revert). */
const BRIDGE_OUTCOME_UNKNOWN = Symbol('BRIDGE_OUTCOME_UNKNOWN');

/** What executeTransactions throws for a bridge that reverted on chain. */
const BRIDGE_REVERTED = 'Moving soFUSE failed';

/** Where the shares are after the source transaction landed. */
export type SoFuseDelivery = 'idle' | 'in_flight' | 'delivered' | 'unconfirmed';

/**
 * FUSE kept back on Fuse for gas, as the deposit form keeps it: the bridge fee must leave it.
 * Nothing is kept back on Base, where the fee is paid in ETH.
 */
const gasReserve = (from: SoFuseChainId): bigint => {
  if (from !== fuse.id) return 0n;
  try {
    return parseEther(EXPO_PUBLIC_FUSE_GAS_RESERVE);
  } catch {
    return 0n;
  }
};

/**
 * Moves soFUSE shares between the same Safe on Fuse and on Base, through the source chain's
 * LayerZero teller. The Safe pays the fee in the source chain's native coin (FUSE on Fuse, ETH on
 * Base); no paymaster sponsors it. The shares burn on the source chain in the transaction and mint
 * on the other once LayerZero delivers, usually within minutes; the activity reads processing
 * until then.
 */
const useBridgeSoFuse = () => {
  const { user, safeAA } = useUser();
  const queryClient = useQueryClient();
  const { trackTransaction, updateActivity } = useActivityActions();
  const [status, setStatus] = useState<Status>(Status.IDLE);
  const [delivery, setDelivery] = useState<SoFuseDelivery>('idle');
  const [error, setError] = useState<string | null>(null);

  const reset = useCallback(() => {
    setStatus(Status.IDLE);
    setDelivery('idle');
    setError(null);
  }, []);

  const bridgeSoFuse = useCallback(
    async (from: SoFuseChainId, amount: string): Promise<TransactionReceipt> => {
      const route = getSoFuseBridgeRoute(from);
      const trackProps = {
        amount,
        from_chain: route.from,
        to_chain: route.to,
        source: 'useBridgeSoFuse',
      };
      // Set once the user operation hash exists: from then on the bridge may land even if a wait
      // fails.
      let sent = false;
      // A refusal the user can fix (no amount, not enough for the fee): not an incident.
      let refused = false;
      try {
        if (!user?.safeAddress) throw new Error('User not found');
        if (!isSoFuseBaseConfigured) throw new Error('soFUSE on Base is not available yet');
        setStatus(Status.PENDING);
        setDelivery('idle');
        setError(null);
        const safe = user.safeAddress as Address;
        const shares = parseUnits(amount, SOFUSE_DECIMALS);
        if (shares <= 0n) {
          refused = true;
          throw new UserCopyError('Enter an amount to move');
        }

        const [fee, nativeBalance] = await Promise.all([
          readSoFuseBridgeFee(route, shares, safe),
          getBalance(publicClient(route.from), { address: safe }),
        ]);
        const reserve = gasReserve(route.from);
        if (!coversBridgeFee(nativeBalance, fee, reserve)) {
          refused = true;
          // UserCopyError so the failure sheet shows this, not generic copy.
          throw new UserCopyError(bridgeFeeShortfallCopy(route, fee, reserve));
        }

        track(TRACKING_EVENTS.SOFUSE_BRIDGE_INITIATED, { ...trackProps, fee: fee.toString() });

        const smartAccountClient = await safeAA(route.fromChain, user.suborgId, user.signWith);
        const clientTxId = generateId();
        const result = await trackTransaction(
          {
            clientTxId,
            type: TransactionType.BRIDGE,
            title: `Move ${amount} soFUSE to ${route.toChain.name}`,
            shortTitle: `Move to ${route.toChain.name}`,
            amount,
            symbol: 'soFUSE',
            chainId: route.from,
            fromAddress: safe,
            toAddress: safe,
            metadata: {
              description: `Move ${amount} soFUSE from ${route.fromChain.name} to ${route.toChain.name}`,
              fee: fee.toString(),
              tokenAddress: route.vault,
              dstChainId: route.to,
            },
          },
          onUserOpHash =>
            executeTransactions(
              smartAccountClient,
              [buildSoFuseBridgeCall(route, shares, safe, fee)],
              BRIDGE_REVERTED,
              route.fromChain,
              hash => {
                sent = true;
                onUserOpHash(hash);
              },
            ).catch(executeError => {
              // Sent, then a wait failed without a confirmed revert: the bridge may still land.
              // Returning (not throwing) keeps trackTransaction from marking the activity FAILED.
              if (sent && !(executeError instanceof UserOperationRevertedError)) {
                console.warn('soFUSE bridge: outcome unknown after sending', executeError);
                return BRIDGE_OUTCOME_UNKNOWN;
              }
              throw executeError;
            }),
        );
        if (result === BRIDGE_OUTCOME_UNKNOWN) {
          throw new UserCopyError(
            `Couldn't confirm the move to ${route.toChain.name} yet. It may still go through: check Activity before trying again.`,
          );
        }
        const transaction =
          result && typeof result === 'object' && 'transaction' in result
            ? result.transaction
            : result;
        if (transaction === USER_CANCELLED_TRANSACTION) {
          throw new Error('User cancelled transaction');
        }

        // The shares have left the source chain.
        refreshRewardsAfterSavings(queryClient, user.userId, safe);
        track(TRACKING_EVENTS.SOFUSE_BRIDGE_COMPLETED, {
          ...trackProps,
          transaction_hash: transaction.transactionHash,
        });
        setStatus(Status.SUCCESS);
        setDelivery('in_flight');

        // Followed in the background, so the sheet can close: once LayerZero delivers, the
        // activity is marked done and the balances are read again. If the waiter gives up first
        // the shares are still in flight: the activity stays processing.
        void waitForLayerzeroTransaction(transaction.transactionHash)
          .then(() => {
            updateActivity(clientTxId, {
              status: TransactionStatus.SUCCESS,
              metadata: { layerzeroDeliveredAt: new Date().toISOString() },
            });
            refreshRewardsAfterSavings(queryClient, user.userId, safe);
            track(TRACKING_EVENTS.SOFUSE_BRIDGE_DELIVERED, {
              ...trackProps,
              transaction_hash: transaction.transactionHash,
            });
            setDelivery('delivered');
          })
          .catch(lzError => {
            console.warn('soFUSE bridge: LayerZero delivery not confirmed yet', lzError);
            setDelivery('unconfirmed');
          });

        return transaction;
      } catch (err) {
        console.error(err);
        track(TRACKING_EVENTS.SOFUSE_BRIDGE_ERROR, {
          ...trackProps,
          error: err instanceof Error ? err.message : 'Unknown error',
          user_cancelled: String(err).includes('cancelled'),
        });
        if (!refused) {
          Sentry.captureException(err, {
            tags: { operation: 'bridge_sofuse' },
            extra: { amount, from: route.from, userAddress: user?.safeAddress },
          });
        }
        setStatus(Status.ERROR);
        setError(err instanceof Error ? err.message : 'Unknown error');
        throw err;
      }
    },
    [user, safeAA, trackTransaction, updateActivity, queryClient],
  );

  return { bridgeSoFuse, status, delivery, error, reset };
};

export default useBridgeSoFuse;
