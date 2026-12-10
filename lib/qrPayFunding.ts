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

/** When each record was last settled by its nonce, so the chain isn't read every run. */
const lastNonceCheck = new Map<string, number>();

type SettleOptions = {
  /**
   * Read the chain now, whatever the record's age or its last check: the
   * caller already knows its nonce has been used.
   */
  force?: boolean;
};

/**
 * A transfer the bundler has no receipt for, settled by the Safe's nonce — a
 * missing receipt says nothing by itself: the bundler only answers for
 * operations it remembers, one with no expiry of ours can land for as long as
 * its nonce is unused, and a record made before the bundler answered has no
 * user operation to ask about at all.
 *
 * - Not used yet: it can still land. Kept.
 * - Used: exactly one operation used it, found on the chain from the record's
 *   block. Reverted: nothing was sent. With the record's user operation: its
 *   hash if it is that one; another can never let it land. Without one: an
 *   operation another record holds isn't this one; any other's transaction is
 *   reported, and the backend accepts it only if it pays this payment, turning
 *   anything else away for good, which drops the record.
 * - Anything unreadable, or the operation not found yet (a node behind the
 *   one that read the nonce): kept, and asked again later.
 */
const settleByNonce = async (
  funding: PendingQrPayFunding,
  now: number,
  { force = false }: SettleOptions = {},
): Promise<string | null | undefined> => {
  // Review never sends without these; a record lacking them is kept rather
  // than forgotten on a guess.
  if (!funding.sender || funding.nonce === undefined || funding.block === undefined) {
    return undefined;
  }
  if (!force) {
    if (now - funding.sentAt < PENDING_QR_PAY_NONCE_CHECK_MS) return undefined;
    const last = lastNonceCheck.get(funding.paymentId);
    if (last !== undefined && now - last < PENDING_QR_PAY_NONCE_CHECK_MS) return undefined;
  }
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
    const usedBy = used?.args.userOpHash?.toLowerCase();
    if (!used || !usedBy || used.args.success === undefined) return undefined;
    if (!used.args.success) return null;
    if (funding.userOpHash) {
      return usedBy === funding.userOpHash.toLowerCase() ? used.transactionHash : null;
    }
    const transaction = used.transactionHash.toLowerCase();
    const claimed = Object.values(usePendingQrPayFundingStore.getState().fundings).some(
      other =>
        other.paymentId !== funding.paymentId &&
        (other.userOpHash?.toLowerCase() === usedBy || other.txHash?.toLowerCase() === transaction),
    );
    return claimed ? null : used.transactionHash;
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
  options: SettleOptions,
): Promise<string | null | undefined> => {
  if (funding.txHash) return funding.txHash;
  if (funding.userOpHash) {
    try {
      const receipt = await pimlicoClient(funding.chainId).getUserOperationReceipt({
        hash: funding.userOpHash as `0x${string}`,
      });
      return receipt.success ? receipt.receipt.transactionHash : null;
    } catch (error) {
      // The bundler couldn't be reached: ask again later.
      if (!isReceiptNotFound(error)) return undefined;
    }
  }
  return settleByNonce(funding, now, options);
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
  options: SettleOptions = {},
): Promise<QrPayPayment | undefined> => {
  const txHash = await transferHashFor(funding, now, options);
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

export type QrPayFundingStart =
  /** Send with this nonce, and find the transfer from this block if its answer is lost. */
  | { kind: 'ready'; block: string; nonce: bigint }
  /**
   * An earlier transfer from this Safe on this chain may have gone out, or
   * has, and the backend doesn't have it yet.
   */
  | { kind: 'held' }
  /** An earlier transfer turned out, just now, to pay this payment: shown before another is sent. */
  | { kind: 'paid'; payment: QrPayPayment }
  /** The chain couldn't be read: nothing may be sent without it. */
  | { kind: 'unreachable' };

/**
 * What a new transfer from `sender` on `chainId` is sent with, read just
 * before it is: the latest block and the Safe's next EntryPoint nonce.
 *
 * An earlier transfer the backend doesn't have yet holds it back while it may
 * be in a block — a transfer found but not reported, or one whose nonce has
 * been used by an operation not yet identified — since paying again could pay
 * twice. Such a record is settled here first: one still there after that
 * holds; one the backend just took as its payment's funding is returned, to
 * be shown before anything else is sent. One whose nonce is still unused
 * doesn't hold: the new transfer is sent with that same nonce, so at most one
 * of the two can ever be included.
 */
export const startQrPayFunding = async (
  chainId: number,
  sender: string,
  now = Date.now(),
): Promise<QrPayFundingStart> => {
  const client = publicClient(chainId);
  let block: bigint;
  let nonce: bigint;
  try {
    [block, nonce] = await Promise.all([
      client.getBlockNumber(),
      getAccountNonce(client, {
        address: sender as Address,
        entryPointAddress: entryPoint07Address,
      }),
    ]);
  } catch {
    return { kind: 'unreachable' };
  }
  const earlier = Object.values(usePendingQrPayFundingStore.getState().fundings).filter(
    funding =>
      funding.chainId === chainId &&
      funding.sender?.toLowerCase() === sender.toLowerCase() &&
      (Boolean(funding.txHash) || (funding.nonce !== undefined && BigInt(funding.nonce) < nonce)),
  );
  const settled = await Promise.all(
    earlier.map(funding =>
      settleQrPayFunding(funding, now, { force: true }).catch(() => undefined),
    ),
  );
  const left = usePendingQrPayFundingStore.getState().fundings;
  if (earlier.some(funding => left[funding.paymentId])) return { kind: 'held' };
  const paid = settled.find((payment): payment is QrPayPayment => payment !== undefined);
  if (paid) return { kind: 'paid', payment: paid };
  return { kind: 'ready', block: block.toString(), nonce };
};
