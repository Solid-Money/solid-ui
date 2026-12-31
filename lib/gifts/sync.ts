import { type Address, isAddressEqual } from 'viem';
import { UserOperationReceiptNotFoundError } from 'viem/account-abstraction';

import { pimlicoClient } from '@/lib/pimlico';
import { withRefreshToken } from '@/lib/utils';
import { publicClient } from '@/lib/wagmi';
import { type GiftReport, type OutgoingGift, useGiftStore } from '@/store/useGiftStore';

import { registerGift, reportGiftClaim, reportGiftTakenBack } from './api';
import { GIFT_CHAIN, GIFT_ESCROW, GIFT_ESCROW_ABI, readDepositIndex } from './link';

import type { GiftClaimResult, SentGift } from './types';

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * The backend reads the chain through its own node, which can be a moment
 * behind ours: it answers 409 until it sees the transaction.
 */
const untilMined = async <T>(call: () => Promise<T>, attempts = 6): Promise<T> => {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await withRefreshToken(call);
    } catch (error) {
      if ((error as { status?: number })?.status !== 409 || attempt >= attempts) throw error;
      await wait(attempt * 800);
    }
  }
};

/** Put a gift whose deposit is mined on record, and make its link shareable here. */
export const registerOutgoing = async (
  gift: OutgoingGift & { txHash: `0x${string}`; depositIndex: number },
) => {
  const store = useGiftStore.getState();
  // First: even if the backend can't be reached, this device can share it.
  store.rememberSentKey(gift.depositIndex, gift.key);
  await untilMined(() =>
    registerGift({
      depositTxHash: gift.txHash,
      depositIndex: gift.depositIndex,
      theme: gift.theme,
      message: gift.message,
    }),
  );
  store.dropOutgoing(gift.key);
};

/** Kept until it is delivered, so a report the network ate goes out on the next visit. */
const deliver = async <T>(report: GiftReport, call: () => Promise<T>): Promise<T> => {
  const store = useGiftStore.getState();
  store.addReport(report);
  const result = await untilMined(call);
  store.dropReport(report.index);
  return result;
};

export const reportClaim = (
  index: number,
  txHash: `0x${string}`,
  userId: string,
): Promise<GiftClaimResult> =>
  deliver({ kind: 'claim', index, txHash, userId }, () =>
    reportGiftClaim({ depositIndex: index, claimTxHash: txHash }),
  );

export const reportTakenBack = (
  index: number,
  txHash: `0x${string}`,
  userId: string,
): Promise<SentGift> =>
  deliver({ kind: 'take_back', index, txHash, userId }, () => reportGiftTakenBack(index, txHash));

/**
 * The outcome of an operation sent earlier; null when the bundler has none, and
 * undefined when it couldn't be asked.
 */
export const findUserOperation = async (hash: `0x${string}`) => {
  const receipt = await pimlicoClient(GIFT_CHAIN.id)
    .getUserOperationReceipt({ hash })
    .catch(error => (error instanceof UserOperationReceiptNotFoundError ? null : undefined));
  if (!receipt) return receipt;
  return {
    success: receipt.success,
    txHash: receipt.receipt.transactionHash,
    logs: receipt.logs,
  };
};

/** Long past when an operation could still be included. */
const GIVE_UP_AFTER_MS = 60 * 60 * 1000;
/** Base makes several blocks a second; an operation lands within minutes. */
const SEARCH_BLOCKS = 5_000n;

/**
 * Find a deposit we never saw land (the app closed, or the connection dropped)
 * by its sender, among the blocks right after it was sent. The link key on the
 * escrow's record says which gift it is.
 */
const findDeposit = async (gift: OutgoingGift, sender: Address) => {
  const client = publicClient(GIFT_CHAIN.id);
  const from = BigInt(gift.fromBlock);
  const latest = await client.getBlockNumber();
  const events = await client.getContractEvents({
    address: GIFT_ESCROW,
    abi: GIFT_ESCROW_ABI,
    eventName: 'DepositEvent',
    args: { _senderAddress: sender },
    fromBlock: from,
    toBlock: latest < from + SEARCH_BLOCKS ? latest : from + SEARCH_BLOCKS,
  });
  for (const event of events) {
    const index = event.args._index;
    if (index === undefined) continue;
    const deposit = await client.readContract({
      address: GIFT_ESCROW,
      abi: GIFT_ESCROW_ABI,
      functionName: 'getDeposit',
      args: [index],
    });
    if (isAddressEqual(deposit.pubKey20, gift.key as Address)) {
      return { depositIndex: Number(index), txHash: event.transactionHash };
    }
  }
  return null;
};

const recoverOutgoing = async (gift: OutgoingGift, sender: Address) => {
  const store = useGiftStore.getState();
  let { txHash, depositIndex } = gift;

  if ((!txHash || depositIndex === undefined) && gift.userOpHash) {
    const operation = await findUserOperation(gift.userOpHash);
    if (operation && !operation.success) return store.dropOutgoing(gift.key);
    const index = operation && readDepositIndex(operation.logs as never, sender);
    if (operation && index !== null) {
      txHash = operation.txHash;
      depositIndex = index;
    }
  }
  if (!txHash || depositIndex === undefined) {
    const found = await findDeposit(gift, sender);
    if (!found) {
      // Never sent. Its secret stays in secure storage, in case we're wrong.
      if (Date.now() - gift.createdAt > GIVE_UP_AFTER_MS) store.dropOutgoing(gift.key);
      return;
    }
    ({ txHash, depositIndex } = found);
  }
  store.patchOutgoing(gift.key, { txHash, depositIndex });
  await registerOutgoing({ ...gift, txHash, depositIndex });
};

let running: Promise<boolean> | null = null;

/**
 * Finish what an earlier visit started and couldn't: gifts not yet on record,
 * and collected gifts not yet reported. Answers whether anything changed. Safe
 * to call often; runs once at a time, and a failure waits for the next call.
 */
export const syncGifts = (userId: string, safeAddress: Address): Promise<boolean> => {
  running ??= (async () => {
    const { outgoing, reports } = useGiftStore.getState();
    const jobs = [
      ...outgoing
        .filter(gift => gift.userId === userId)
        .map(gift => () => recoverOutgoing(gift, safeAddress)),
      ...reports
        .filter(report => report.userId === userId)
        .map(({ kind, index, txHash }) => async () => {
          await (kind === 'claim' ? reportClaim : reportTakenBack)(index, txHash, userId);
        }),
    ];
    for (const job of jobs) {
      await job().catch(error => console.warn('Gift sync will retry:', error?.message));
    }
    return jobs.length > 0;
  })().finally(() => {
    running = null;
  });
  return running;
};
