import { useCallback, useState } from 'react';
import * as Sentry from '@sentry/react-native';
import { TransactionReceipt } from 'viem';
import { base } from 'viem/chains';
import { parseUnits } from 'viem/utils';

import { WITHDRAW_SECONDS_TO_DEADLINE } from '@/constants/withdraw';
import { useActivityActions } from '@/hooks/useActivityActions';
import { ADDRESSES } from '@/lib/config';
import { executeTransactions, USER_CANCELLED_TRANSACTION } from '@/lib/execute';
import {
  buildSoFuseBaseWithdrawCalls,
  isSoFuseBaseConfigured,
  SOFUSE_DECIMALS,
} from '@/lib/soFuseBase';
import { Status, TransactionType } from '@/lib/types';
import { selectedRewardsUserId, useRewardsUpgradeStore } from '@/store/useRewardsUpgradeStore';

import useUser from './useUser';

type WithdrawSoFuseBaseResult = {
  withdrawSoFuseBase: (amount: string) => Promise<TransactionReceipt>;
  withdrawSoFuseBaseStatus: Status;
  error: string | null;
};

/**
 * soFUSE held on Base → FUSE on Base, in one step: the Safe approves the Base soFUSE queue for the
 * shares and requests Base FUSE there. A solver fills it after the queue's maturity; the FUSE lands
 * in the Safe on Base. The request stays open at least the queue's minimum, which the 7-day
 * deadline covers. Unlike the Fuse queue, the Base queue lets the user cancel.
 */
const useWithdrawSoFuseBase = (): WithdrawSoFuseBaseResult => {
  const { user, safeAA } = useUser();
  const { trackTransaction } = useActivityActions();
  const [withdrawSoFuseBaseStatus, setStatus] = useState<Status>(Status.IDLE);
  const [error, setError] = useState<string | null>(null);

  const withdrawSoFuseBase = useCallback(
    async (amount: string) => {
      // The account this withdrawal is for. The activity helpers file under whichever account is
      // selected when they run, so a switch before broadcast stops the withdrawal (see below).
      const accountSession = useRewardsUpgradeStore.getState().session;
      const assertAccount = async () => {
        if (
          !user?.userId ||
          selectedRewardsUserId() !== user.userId ||
          useRewardsUpgradeStore.getState().session !== accountSession
        )
          throw new Error('Account changed. Reopen the withdrawal for the selected account.');
      };
      try {
        // Inside the try, so an amount that does not parse ends in the same error state and
        // Sentry report as any other failure.
        const shares = parseUnits(amount, SOFUSE_DECIMALS);
        if (!user) throw new Error('User not found');
        if (!isSoFuseBaseConfigured) throw new Error('soFUSE on Base is not available yet');

        setStatus(Status.PENDING);
        setError(null);

        const smartAccountClient = await safeAA(base, user.suborgId, user.signWith);

        const result = await trackTransaction(
          {
            type: TransactionType.WITHDRAW,
            title: `Withdraw ${amount} soFUSE`,
            shortTitle: `Withdraw ${amount}`,
            amount,
            symbol: 'soFUSE',
            chainId: base.id,
            fromAddress: user.safeAddress,
            toAddress: ADDRESSES.base.soFuseBoringQueue,
            metadata: {
              description: `Withdraw ${amount} soFUSE to FUSE on Base`,
              tokenAddress: ADDRESSES.base.soFuseVault,
            },
          },
          onUserOpHash =>
            executeTransactions(
              smartAccountClient,
              buildSoFuseBaseWithdrawCalls(shares, WITHDRAW_SECONDS_TO_DEADLINE),
              'Withdraw soFUSE failed',
              base,
              onUserOpHash,
              // Checked right before signing: the activity is created on broadcast, under the
              // account selected then, so it must still be the one whose Safe this is.
              assertAccount,
            ),
        );

        const transaction =
          result && typeof result === 'object' && 'transaction' in result
            ? result.transaction
            : result;

        if (transaction === USER_CANCELLED_TRANSACTION) {
          throw new Error('User cancelled transaction');
        }

        setStatus(Status.SUCCESS);
        return transaction;
      } catch (err) {
        console.error(err);
        setStatus(Status.ERROR);
        setError(err instanceof Error ? err.message : 'Unknown error');
        Sentry.captureException(err, {
          tags: { type: 'withdraw_sofuse_base_error' },
          extra: { amount, userAddress: user?.safeAddress },
        });
        throw err;
      }
    },
    [user, safeAA, trackTransaction],
  );

  return { withdrawSoFuseBase, withdrawSoFuseBaseStatus, error };
};

export default useWithdrawSoFuseBase;
