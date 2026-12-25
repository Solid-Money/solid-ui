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
import { StoppedBeforeSendError } from '@/lib/errors/StoppedBeforeSendError';
import { firstBlockWhere, MAX_LOG_BLOCK_RANGE } from '@/lib/logRanges';
import { pimlicoClient } from '@/lib/pimlico';
import { TRANSFI_ERROR_CODE, TransfiError } from '@/lib/transfiErrors';
import { withRefreshToken } from '@/lib/utils';
import { publicClient } from '@/lib/wagmi';
import {
  PENDING_QR_PAY_NONCE_CHECK_MS,
  SETTLED_QR_PAY_FUNDING_TTL_MS,
  usePendingQrPayFundingStore,
} from '@/store/usePendingQrPayFundingStore';
import { useUserStore } from '@/store/useUserStore';

import type { QrPayPayment } from '@/lib/types';
import type { PendingQrPayFunding, SettledQrPayFunding } from '@/store/usePendingQrPayFundingStore';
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
 * With `settled`, the payment the backend returns is kept as settled until
 * shown, in the same store update that forgets the record (see
 * {@link SettledQrPayFunding}).
 *
 * Resolves undefined, sending nothing, when the selected account isn't the
 * payment's owner: the request would carry someone else's session. The record
 * stays for the owner's next session.
 */
export const reportQrPayFunding = async (
  funding: {
    paymentId: string;
    txHash: string;
    userId: string;
  },
  settled?: Pick<SettledQrPayFunding, 'chainId' | 'sender' | 'settledAt'>,
): Promise<QrPayPayment | undefined> => {
  const { forget, recordSettled } = usePendingQrPayFundingStore.getState();
  try {
    const payment = await withRefreshToken(async () => {
      // Checked here, right before the request is built: the token refresh
      // above, and whatever ran before this, can wait long enough for a switch.
      if (selectedQrPayUserId() !== funding.userId) return undefined;
      return submitQrPayFunding(funding.paymentId, funding.txHash);
    });
    if (payment && settled) {
      recordSettled({ paymentId: funding.paymentId, userId: funding.userId, ...settled, payment });
    } else if (payment) {
      forget(funding.paymentId);
    }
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
 * The blocks an operation using `nonce` landed in: from the block its record was made in to the
 * head, while those are few enough for one log read. Past that (Alchemy reads at most 10,000
 * blocks a call, and a record can wait days for the app to open), the one block the nonce was
 * used in: the first whose state has the Safe's nonce past it. A nonce only grows, so that block
 * is bisected for, about 20 reads for a few days of Base. Null when the head does not show it
 * used yet: a node behind the one that read the nonce.
 */
const blocksNonceUsedIn = async (
  client: ReturnType<typeof publicClient>,
  sender: Address,
  nonce: bigint,
  recordedAt: bigint,
): Promise<{ fromBlock: bigint; toBlock: bigint } | null> => {
  const head = await client.getBlockNumber();
  if (head < recordedAt) return null;
  if (head - recordedAt < MAX_LOG_BLOCK_RANGE) return { fromBlock: recordedAt, toBlock: head };
  const usedIn = await firstBlockWhere(
    recordedAt,
    head,
    async blockNumber =>
      (await client.readContract({
        address: entryPoint07Address,
        abi: entryPoint07Abi,
        functionName: 'getNonce',
        // The nonce's key is its top 192 bits; the entry point counts each key on its own.
        args: [sender, nonce >> 64n],
        blockNumber,
      })) > nonce,
  );
  return usedIn === null ? null : { fromBlock: usedIn, toBlock: usedIn };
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
 *   operation another record was accepted with isn't this one; any other's
 *   transaction is this one's candidate, reported for the backend to accept
 *   only if it pays this payment, turning anything else away for good, which
 *   drops the record. Only the operation tells records apart: a bundle can
 *   carry other Safes' operations, so a transaction another record has proves
 *   nothing about this one, and a candidate never rules out another record.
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
    const blocks = await blocksNonceUsedIn(client, sender, nonce, BigInt(funding.block));
    if (!blocks) return undefined;
    const events = await client.getContractEvents({
      address: entryPoint07Address,
      abi: entryPoint07Abi,
      eventName: 'UserOperationEvent',
      args: { sender },
      ...blocks,
    });
    const used = events.find(({ args }) => args.nonce === nonce);
    const usedBy = used?.args.userOpHash?.toLowerCase();
    if (!used || !usedBy || used.args.success === undefined) return undefined;
    if (!used.args.success) return null;
    if (funding.userOpHash) {
      return usedBy === funding.userOpHash.toLowerCase() ? used.transactionHash : null;
    }
    const claimed = Object.values(usePendingQrPayFundingStore.getState().fundings).some(
      other => other.paymentId !== funding.paymentId && other.userOpHash?.toLowerCase() === usedBy,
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
 *
 * The bundler is asked first, by user operation; without its receipt —
 * missing, or the bundler unreachable — the chain is read instead, by nonce.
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
    } catch {
      // No receipt, or no bundler to ask: the chain may still say.
    }
  }
  return settleByNonce(funding, now, options);
};

const settleOnce = async (
  paymentId: string,
  now: number,
  options: SettleOptions,
): Promise<QrPayPayment | undefined> => {
  const store = usePendingQrPayFundingStore.getState();
  const funding = store.fundings[paymentId];
  // Settled by a caller this one waited for: its answer, if it had one.
  if (!funding) return store.settled[paymentId]?.payment;
  const txHash = await transferHashFor(funding, now, options);
  if (txHash === null) {
    lastNonceCheck.delete(paymentId);
    usePendingQrPayFundingStore.getState().forget(paymentId);
    return undefined;
  }
  if (!txHash) return undefined;
  // The record as it is now: Review may have stored the transfer's user
  // operation and receipt while the chain was read, and those win over what
  // was found from the copy read before. Gone meanwhile, it was let go.
  const latest = usePendingQrPayFundingStore.getState().fundings[paymentId];
  if (!latest) return usePendingQrPayFundingStore.getState().settled[paymentId]?.payment;
  if (!latest.txHash) {
    usePendingQrPayFundingStore.getState().remember({
      ...latest,
      txHash,
      // Found by nonce alone: a guess until the backend accepts it.
      candidate: !latest.userOpHash || undefined,
    });
  }
  // Kept as settled in the same update that drops the record.
  return reportQrPayFunding(
    { paymentId, txHash: latest.txHash ?? txHash, userId: funding.userId },
    { chainId: funding.chainId, sender: funding.sender, settledAt: now },
  );
};

/** Each record's settling under way, so callers queue rather than race. */
const settling = new Map<string, Promise<QrPayPayment | undefined>>();

/**
 * Take one pending record as far as it can go now: find its transfer's hash
 * if it has none yet, then report it. Resolves with the payment as the backend
 * has it once reported; undefined when there is nothing to report yet, the
 * owner isn't signed in, or the user operation turned out to send nothing (the
 * record goes then, and the payment simply times out). Throws what the report
 * throws.
 *
 * One record is settled by one caller at a time; the next waits, then works
 * from the record as that left it — or, if that settled it, gets its answer.
 * A payment it settles is kept as settled until shown (see
 * {@link SettledQrPayFunding}).
 */
export const settleQrPayFunding = (
  funding: PendingQrPayFunding,
  now = Date.now(),
  options: SettleOptions = {},
): Promise<QrPayPayment | undefined> => {
  const { paymentId } = funding;
  const before = settling.get(paymentId);
  const next = (before ?? Promise.resolve())
    .catch(() => undefined)
    .then(() => settleOnce(paymentId, now, options));
  settling.set(paymentId, next);
  next
    .finally(() => {
      if (settling.get(paymentId) === next) settling.delete(paymentId);
    })
    .catch(() => undefined);
  return next;
};

/**
 * Thrown before broadcast when the nonce read for a transfer was used
 * meanwhile: nothing was sent, and the checks before sending run again.
 */
export class QrPayNonceMovedError extends StoppedBeforeSendError {
  constructor() {
    super('Your wallet sent something else meanwhile. Nothing was sent — try again.');
  }
}

/**
 * Whether `nonce` is still the Safe's next one, read right before a transfer
 * goes out with it; undefined if it couldn't be read.
 */
export const isQrPayNonceCurrent = async (
  chainId: number,
  sender: string,
  nonce: bigint,
): Promise<boolean | undefined> => {
  try {
    const current = await getAccountNonce(publicClient(chainId), {
      address: sender as Address,
      entryPointAddress: entryPoint07Address,
    });
    return current === nonce;
  } catch {
    return undefined;
  }
};

/**
 * How long the checks before a new payment wait for earlier records to
 * settle. One still settling then stays a record, and is settled in the
 * background; the new payment goes on from what is known.
 */
export const QR_PAY_PREFLIGHT_SETTLE_MS = 10_000;

export type QrPayFundingStart = {
  /**
   * Earlier payments that turned out to have been paid, settled away from the
   * screen that sent them and not shown yet: shown before anything is sent,
   * whatever else this says.
   */
  paid: QrPayPayment[];
} & (
  | {
      /** Send with this nonce, and find the transfer from this block if its answer is lost. */
      kind: 'ready';
      block: string;
      nonce: bigint;
      /**
       * Other networks with an earlier transfer that isn't settled: a nonce
       * shared on one chain can't keep two transfers on different chains
       * apart, so the user is told before going ahead.
       */
      elsewhere: number[];
    }
  /**
   * An earlier transfer from this Safe on this chain may have gone out, or
   * has, and the backend doesn't have it yet.
   */
  | { kind: 'held' }
  /** The chain couldn't be read: nothing may be sent without it. */
  | { kind: 'unreachable' }
);

/**
 * What a new transfer from `sender` on `chainId` is sent with, read just
 * before it is: the latest block and the Safe's next EntryPoint nonce — and
 * what has to be said first.
 *
 * Every earlier record from this Safe is settled here first, on any chain.
 * Then:
 * - On this chain, one still there while it may be in a block — a transfer
 *   found but not reported, or one whose nonce has been used by an operation
 *   not yet identified — holds this one: paying again could pay twice. One
 *   whose nonce is still unused doesn't: the new transfer is sent with that
 *   same nonce, so at most one of the two can ever be included.
 * - On another chain, any still there is named in `elsewhere`.
 * - Any payment settled as paid and not yet shown is in `paid`, held or not,
 *   including one another caller settled meanwhile — for as long as a settled
 *   answer is kept.
 *
 * Settling waits `settleWithinMs` at most: a report that never returns can't
 * keep the user waiting. A record still settling then counts as unsettled —
 * holding this payment on this chain, named in `elsewhere` on another.
 */
export const startQrPayFunding = async (
  chainId: number,
  sender: string,
  now = Date.now(),
  { settleWithinMs = QR_PAY_PREFLIGHT_SETTLE_MS }: { settleWithinMs?: number } = {},
): Promise<QrPayFundingStart> => {
  const ours = (record: { sender?: string }) =>
    record.sender?.toLowerCase() === sender.toLowerCase();
  const settledPaid = () =>
    Object.values(usePendingQrPayFundingStore.getState().settled)
      .filter(entry => ours(entry) && now - entry.settledAt < SETTLED_QR_PAY_FUNDING_TTL_MS)
      .map(entry => entry.payment);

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
    return { kind: 'unreachable', paid: settledPaid() };
  }
  const blocking = (funding: PendingQrPayFunding) =>
    funding.chainId !== chainId ||
    Boolean(funding.txHash) ||
    (funding.nonce !== undefined && BigInt(funding.nonce) < nonce);
  const earlier = Object.values(usePendingQrPayFundingStore.getState().fundings).filter(
    funding => ours(funding) && blocking(funding),
  );
  let deadline: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    Promise.all(
      earlier.map(funding =>
        settleQrPayFunding(funding, now, { force: true }).catch(() => undefined),
      ),
    ),
    new Promise<void>(resolve => {
      deadline = setTimeout(resolve, settleWithinMs);
    }),
  ]);
  clearTimeout(deadline);

  const left = Object.values(usePendingQrPayFundingStore.getState().fundings).filter(
    funding => ours(funding) && blocking(funding),
  );
  const paid = settledPaid();
  if (left.some(funding => funding.chainId === chainId)) return { kind: 'held', paid };
  return {
    kind: 'ready',
    block: block.toString(),
    nonce,
    elsewhere: [...new Set(left.map(funding => funding.chainId))],
    paid,
  };
};
