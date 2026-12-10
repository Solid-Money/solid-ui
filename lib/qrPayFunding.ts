/**
 * Getting a sent Scan to Pay transfer to the backend: the user operation
 * turned into its on-chain hash once it lands, and that hash reported under
 * the payment owner's own session. Shared by Review (right after sending), the
 * status screen and the reconciler (for whatever those left behind).
 */

import { getAccountNonce } from 'permissionless/actions';
import { entryPoint07Abi, entryPoint07Address } from 'viem/account-abstraction';

import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { track } from '@/lib/analytics';
import { submitQrPayFunding } from '@/lib/api';
import { pimlicoClient } from '@/lib/pimlico';
import { TRANSFI_ERROR_CODE, TransfiError } from '@/lib/transfiErrors';
import { withRefreshToken } from '@/lib/utils';
import { publicClient } from '@/lib/wagmi';
import {
  PENDING_QR_PAY_NONCE_CHECK_MS,
  usePendingQrPayFundingStore,
} from '@/store/usePendingQrPayFundingStore';
import { useUserStore } from '@/store/useUserStore';

import type { QrPayPayment } from '@/lib/types';
import type { PendingQrPayFunding } from '@/store/usePendingQrPayFundingStore';
import type { Address } from 'viem';

/** The account whose session the next request goes out under. */
export const selectedQrPayUserId = (): string | undefined =>
  useUserStore.getState().users.find(user => user.selected)?.userId;

/**
 * The backend's final word on a reported hash: the transfer doesn't fund this
 * payment, or already funded another. Anything else — a dropped request, a
 * 5xx, a 429, a 404 a stale session can get — may go differently next time, so
 * the record is kept for it.
 */
const PERMANENT_REFUSALS: ReadonlySet<string> = new Set([
  TRANSFI_ERROR_CODE.QR_PAY_FUNDING_NOT_FOUND,
  TRANSFI_ERROR_CODE.QR_PAY_FUNDING_MISMATCH,
]);

export const isPermanentFundingRefusal = (error: unknown): boolean =>
  error instanceof TransfiError && PERMANENT_REFUSALS.has(error.code);

/**
 * Tell the backend which transaction paid for a payment, and forget the
 * pending record once it has it, or once it refuses it for good — then the
 * user needs support, and the hash goes with the analytics event.
 *
 * Resolves undefined, sending nothing, when the selected account isn't the
 * payment's owner: the request would carry someone else's session. The record
 * stays for the owner's next session.
 */
export const reportQrPayFunding = async (funding: {
  paymentId: string;
  txHash: string;
  userId: string;
}): Promise<QrPayPayment | undefined> => {
  const { forget } = usePendingQrPayFundingStore.getState();
  try {
    const payment = await withRefreshToken(async () => {
      // Checked here, right before the request is built: the token refresh
      // above, and whatever ran before this, can wait long enough for a switch.
      if (selectedQrPayUserId() !== funding.userId) return undefined;
      return submitQrPayFunding(funding.paymentId, funding.txHash);
    });
    if (payment) forget(funding.paymentId);
    return payment;
  } catch (error) {
    const final = isPermanentFundingRefusal(error);
    track(TRACKING_EVENTS.QR_PAY_FUNDING_REPORT_FAILED, {
      payment_id: funding.paymentId,
      tx_hash: funding.txHash,
      code: error instanceof TransfiError ? error.code : undefined,
      status: error instanceof TransfiError ? error.status : undefined,
      final,
    });
    if (final) forget(funding.paymentId);
    throw error;
  }
};

/** viem's "the bundler has no receipt for this hash (yet)". */
const isReceiptNotFound = (error: unknown): boolean => {
  for (let e = error as { name?: string; cause?: unknown } | undefined; e; ) {
    if (e.name === 'UserOperationReceiptNotFoundError') return true;
    e = e.cause as typeof e;
  }
  return false;
};

/** The latest block, as a string, or undefined if it couldn't be read. Taken just before a send. */
export const qrPayFundingBlock = async (chainId: number): Promise<string | undefined> => {
  try {
    return (await publicClient(chainId).getBlockNumber()).toString();
  } catch {
    return undefined;
  }
};

/** When each record was last settled by its nonce, so the chain isn't read every run. */
const lastNonceCheck = new Map<string, number>();

/**
 * A user operation the bundler has no receipt for, settled by the Safe's
 * nonce — a missing receipt says nothing by itself: the bundler only answers
 * for operations it remembers, and one with no expiry of ours can land for as
 * long as its nonce is unused.
 *
 * - Not used yet: it can still land. Kept.
 * - Used: exactly one operation used it, found on the chain from the record's
 *   block. This one: its hash, or `null` if it reverted. Another: this one can
 *   never land, and sent nothing.
 * - Anything unreadable, or the operation not found yet (a node behind the
 *   one that read the nonce): kept, and asked again later.
 */
const settleByNonce = async (
  funding: PendingQrPayFunding & { userOpHash: string },
  now: number,
): Promise<string | null | undefined> => {
  // Review never sends without these; a record lacking them is kept rather
  // than forgotten on a guess.
  if (!funding.sender || funding.nonce === undefined || funding.block === undefined) {
    return undefined;
  }
  if (now - funding.sentAt < PENDING_QR_PAY_NONCE_CHECK_MS) return undefined;
  const last = lastNonceCheck.get(funding.paymentId);
  if (last !== undefined && now - last < PENDING_QR_PAY_NONCE_CHECK_MS) return undefined;
  lastNonceCheck.set(funding.paymentId, now);

  const client = publicClient(funding.chainId);
  const sender = funding.sender as Address;
  const nonce = BigInt(funding.nonce);
  try {
    const current = await getAccountNonce(client, {
      address: sender,
      entryPointAddress: entryPoint07Address,
    });
    if (current <= nonce) return undefined;
    const events = await client.getContractEvents({
      address: entryPoint07Address,
      abi: entryPoint07Abi,
      eventName: 'UserOperationEvent',
      args: { sender },
      fromBlock: BigInt(funding.block),
      toBlock: 'latest',
    });
    const used = events.find(({ args }) => args.nonce === nonce);
    if (!used?.args.userOpHash || used.args.success === undefined) return undefined;
    if (used.args.userOpHash.toLowerCase() !== funding.userOpHash.toLowerCase()) return null;
    return used.args.success ? used.transactionHash : null;
  } catch {
    return undefined;
  }
};

/**
 * The transfer's hash for a record: the one it has, or its user operation's
 * once that has landed. `null` when the operation is known to have sent
 * nothing; `undefined` while that isn't known yet.
 */
const transferHashFor = async (
  funding: PendingQrPayFunding,
  now: number,
): Promise<string | null | undefined> => {
  if (funding.txHash) return funding.txHash;
  if (!funding.userOpHash) return undefined;
  try {
    const receipt = await pimlicoClient(funding.chainId).getUserOperationReceipt({
      hash: funding.userOpHash as `0x${string}`,
    });
    return receipt.success ? receipt.receipt.transactionHash : null;
  } catch (error) {
    // The bundler couldn't be reached: ask again later.
    if (!isReceiptNotFound(error)) return undefined;
  }
  return settleByNonce({ ...funding, userOpHash: funding.userOpHash }, now);
};

/**
 * Take one pending record as far as it can go now: find its transfer's hash
 * if it has none yet, then report it. Resolves with the payment as the backend
 * has it once reported; undefined when there is nothing to report yet, the
 * owner isn't signed in, or the user operation turned out to send nothing (the
 * record goes then, and the payment simply times out). Throws what the report
 * throws.
 */
export const settleQrPayFunding = async (
  funding: PendingQrPayFunding,
  now = Date.now(),
): Promise<QrPayPayment | undefined> => {
  const txHash = await transferHashFor(funding, now);
  const store = usePendingQrPayFundingStore.getState();
  if (txHash === null) {
    lastNonceCheck.delete(funding.paymentId);
    store.forget(funding.paymentId);
    return undefined;
  }
  if (!txHash) return undefined;
  if (!funding.txHash) store.remember({ ...funding, txHash });
  return reportQrPayFunding({ paymentId: funding.paymentId, txHash, userId: funding.userId });
};
