import { useCallback, useState } from 'react';
import * as Sentry from '@sentry/react-native';
import { BaseError } from 'viem';

import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { forgetReceivedGift, useRefreshGifts } from '@/hooks/useGifts';
import { TOTP_CANCELLED, useTotpGate } from '@/hooks/useTotpGate';
import useUser from '@/hooks/useUser';
import { track } from '@/lib/analytics';
import { UserCopyError } from '@/lib/errors/UserCopyError';
import {
  executeTransactions,
  USER_CANCELLED_TRANSACTION,
  UserOperationRevertedError,
} from '@/lib/execute';
import {
  buildGiftLink,
  claimCall,
  createGiftSecret,
  depositCalls,
  GIFT_CHAIN,
  giftKeyOf,
  readDepositIndex,
  takeBackCall,
} from '@/lib/gifts/link';
import { giftAmountUsd, giftUnits } from '@/lib/gifts/rules';
import { readGiftSecret, saveGiftSecret } from '@/lib/gifts/secretStorage';
import {
  findUserOperation,
  registerOutgoing,
  reportClaim,
  reportTakenBack,
} from '@/lib/gifts/sync';
import { publicClient } from '@/lib/wagmi';
import { isClaimLookupOver, useGiftStore, waitingGift } from '@/store/useGiftStore';

import type { GiftClaimResult, GiftToken } from '@/lib/gifts/types';

/** The user closed the passkey or authenticator prompt: a decision, not an error. */
export class GiftCancelledError extends Error {}

/** Sent, but we stopped hearing about it: it may still go through. */
export class GiftUnconfirmedError extends Error {}

export type CreatedGift = { index: number; link: string };

/**
 * Nothing reached the chain. Any other failure to send leaves it open: the
 * bundler may have taken the operation and only its answer got lost.
 */
const isKnownUnsent = (error: unknown) =>
  error instanceof GiftCancelledError ||
  error instanceof UserCopyError ||
  error instanceof UserOperationRevertedError;

/** The request went out and no answer came back, so we can't say what happened. */
const isAnswerLost = (error: unknown) =>
  error instanceof BaseError &&
  !!error.walk(cause => ['HttpRequestError', 'TimeoutError'].includes((cause as Error)?.name));

const errorKind = (error: unknown) => (error instanceof Error ? error.name : 'unknown');

/** Send one user operation on Base and answer its receipt. */
const useGiftOperation = () => {
  const { user, safeAA } = useUser();
  return useCallback(
    async ({
      calls,
      failure,
      beforeSend,
      onSent,
    }: {
      calls: Parameters<typeof executeTransactions>[1];
      failure: string;
      beforeSend?: () => Promise<void>;
      onSent?: (userOpHash: `0x${string}`) => void;
    }) => {
      if (!user) throw new Error('User not found');
      const client = await safeAA(GIFT_CHAIN, user.suborgId, user.signWith);
      let sent = false;
      try {
        const result = await executeTransactions(
          client,
          calls,
          failure,
          GIFT_CHAIN,
          hash => {
            sent = true;
            onSent?.(hash);
          },
          beforeSend,
        );
        if (result === USER_CANCELLED_TRANSACTION) throw new GiftCancelledError();
        return result;
      } catch (error) {
        if (error instanceof Error && error.message === TOTP_CANCELLED) {
          throw new GiftCancelledError();
        }
        if (sent && !(error instanceof UserOperationRevertedError)) {
          throw new GiftUnconfirmedError(failure);
        }
        throw error;
      }
    },
    [safeAA, user],
  );
};

/**
 * Make a gift: lock the money in the escrow to a new link key.
 *
 * The secret is in secure storage, and read back, before any money moves:
 * without it the gift could only be taken back, never given.
 */
export const useCreateGift = () => {
  const { user } = useUser();
  const operate = useGiftOperation();
  const refresh = useRefreshGifts();
  const { confirm: confirmTotp, totpModal } = useTotpGate();
  const [isPending, setIsPending] = useState(false);

  const create = useCallback(
    async (input: {
      token: GiftToken;
      /** In the token's currency. */
      amount: number;
      theme: string;
      message?: string;
    }): Promise<CreatedGift> => {
      if (!user) throw new Error('User not found');
      setIsPending(true);
      const { token, amount, theme } = input;
      const store = useGiftStore.getState();
      const properties = {
        amount_usd: giftAmountUsd(amount, token),
        currency: token.currency,
        token_symbol: token.symbol,
        theme,
      };
      const secret = createGiftSecret();
      const key = giftKeyOf(secret);
      let isOut = false;
      try {
        await saveGiftSecret('sent', key, secret);
        if ((await readGiftSecret('sent', key)) !== secret) {
          throw new UserCopyError(
            'We couldn’t save your gift link on this device, so nothing was sent. Please try again.',
          );
        }
        const fromBlock = await publicClient(GIFT_CHAIN.id).getBlockNumber();
        const outgoing = {
          key,
          userId: user.userId,
          theme,
          message: input.message?.trim() || undefined,
          createdAt: Date.now(),
          fromBlock: fromBlock.toString(),
        };

        const result = await operate({
          calls: depositCalls({ token: token.address, amount: giftUnits(amount, token), key }),
          failure: 'We couldn’t create your gift.',
          beforeSend: async () => {
            await confirmTotp();
            store.putOutgoing(outgoing);
            isOut = true;
          },
          onSent: userOpHash => store.patchOutgoing(key, { userOpHash }),
        });

        const index = readDepositIndex(result.transaction.logs, user.safeAddress);
        if (index === null) throw new GiftUnconfirmedError('No gift number in the receipt');
        const mined = { txHash: result.transactionHash, depositIndex: index };
        store.patchOutgoing(key, mined);
        // The link works from here on. Saving its details is retried on the
        // next visit, so a failure doesn't take the gift away from the sender.
        await registerOutgoing({ ...outgoing, ...mined }).catch(error => {
          Sentry.captureException(error, { tags: { type: 'gift_register_error' } });
        });
        track(TRACKING_EVENTS.GIFT_CREATED, { ...properties, deposit_index: index });
        return { index, link: buildGiftLink(index, secret) };
      } catch (error) {
        // Kept unless it is certain nothing was sent: the next visit looks for
        // the deposit on chain, and gives up after an hour.
        if (isOut && isKnownUnsent(error)) store.dropOutgoing(key);
        track(TRACKING_EVENTS.GIFT_CREATE_FAILED, {
          ...properties,
          cancelled: error instanceof GiftCancelledError,
          error_name: errorKind(error),
        });
        if (isOut && isAnswerLost(error)) {
          throw new UserCopyError(
            'We lost the connection, so we can’t tell yet whether your gift was created. Check Your gifts before trying again.',
          );
        }
        throw error;
      } finally {
        setIsPending(false);
        refresh();
      }
    },
    [confirmTotp, operate, refresh, user],
  );

  return { create, isPending, totpModal };
};

/** Collect a gift into the user's own wallet, with the key in its link. */
export const useClaimGift = () => {
  const { user } = useUser();
  const operate = useGiftOperation();
  const refresh = useRefreshGifts();
  const [isPending, setIsPending] = useState(false);

  const finish = useCallback(
    async (index: number, key: string, txHash: `0x${string}`): Promise<GiftClaimResult | null> => {
      if (!user) throw new Error('User not found');
      // The money is in the wallet whatever happens next; the report is kept
      // and sent again on the next visit if it can't be delivered now.
      const result = await reportClaim(index, txHash, user.userId).catch(error => {
        Sentry.captureException(error, { tags: { type: 'gift_claim_report_error' } });
        return null;
      });
      await forgetReceivedGift(index, key);
      refresh();
      return result;
    },
    [refresh, user],
  );

  const claim = useCallback(
    async (index: number, key: string, secret: string): Promise<GiftClaimResult | null> => {
      if (!user) throw new Error('User not found');
      setIsPending(true);
      try {
        const { transactionHash } = await operate({
          calls: [await claimCall(index, user.safeAddress, secret)],
          failure: 'We couldn’t add this gift to your wallet.',
          onSent: claimUserOpHash =>
            useGiftStore.getState().patchWaiting(index, {
              claimUserOpHash,
              claimUserId: user.userId,
              claimSentAt: Date.now(),
            }),
        });
        track(TRACKING_EVENTS.GIFT_CLAIMED, { deposit_index: index });
        return await finish(index, key, transactionHash);
      } catch (error) {
        if (error instanceof UserOperationRevertedError) useGiftStore.getState().dropClaim(index);
        track(TRACKING_EVENTS.GIFT_CLAIM_FAILED, {
          deposit_index: index,
          cancelled: error instanceof GiftCancelledError,
          error_name: errorKind(error),
        });
        throw error;
      } finally {
        setIsPending(false);
      }
    },
    [finish, operate, user],
  );

  /**
   * Collecting this gift was sent on an earlier visit that closed before the
   * answer: pick it up, or answer undefined when it didn't happen.
   */
  const resume = useCallback(
    async (index: number, key: string): Promise<GiftClaimResult | null | undefined> => {
      const waiting = waitingGift(index);
      if (!waiting?.claimUserOpHash || waiting.claimUserId !== user?.userId) return undefined;
      const operation = await findUserOperation(waiting.claimUserOpHash);
      if (operation?.success) return finish(index, key, operation.txHash);
      // Reverted, or never landed. Otherwise it is kept, and looked for next time.
      if (operation || (operation === null && isClaimLookupOver(waiting))) {
        useGiftStore.getState().dropClaim(index);
      }
      return undefined;
    },
    [finish, user],
  );

  return { claim, resume, isPending };
};

/** Bring an unopened gift's money back to the wallet that sent it. */
export const useTakeBackGift = () => {
  const { user } = useUser();
  const operate = useGiftOperation();
  const refresh = useRefreshGifts();
  const [isPending, setIsPending] = useState(false);

  const takeBack = useCallback(
    async (index: number) => {
      if (!user) throw new Error('User not found');
      setIsPending(true);
      try {
        const { transactionHash } = await operate({
          calls: [takeBackCall(index)],
          failure: 'We couldn’t take this gift back.',
        });
        track(TRACKING_EVENTS.GIFT_TAKEN_BACK, { deposit_index: index });
        await reportTakenBack(index, transactionHash, user.userId).catch(error => {
          Sentry.captureException(error, { tags: { type: 'gift_take_back_report_error' } });
        });
      } finally {
        setIsPending(false);
        refresh();
      }
    },
    [operate, refresh, user],
  );

  return { takeBack, isPending };
};
