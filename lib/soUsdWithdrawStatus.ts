import { type Address, decodeEventLog, formatUnits, Hex, isAddressEqual } from 'viem';
import { base } from 'viem/chains';

import BoringQueue_ABI from '@/lib/abis/BoringQueue';
import { ADDRESSES } from '@/lib/config';
import { firstBlockWhere, MAX_LOG_BLOCK_RANGE } from '@/lib/logRanges';
import { WBTC_ETHEREUM } from '@/lib/soBtc';
import { publicClient } from '@/lib/wagmi';

/**
 * Where a withdraw request on a Base queue stands: soUSD's, soETH's or a stock vault's
 * (and soBTC's, on its Ethereum queue).
 *
 * The mainnet queue's requests are tracked by the subgraph. Base has none, so
 * this reads the queue itself: a request is pending while its id is still in
 * the queue's outstanding set, and finished once it left it.
 *
 * The outstanding set records nothing more: a solve and a cancel both just remove
 * the id. Finished therefore means solved or cancelled, and for soUSD the caller
 * tells them apart from the user's own cancel activity — a request the solver
 * cancels after its deadline has no such activity, so it reads as solved.
 *
 * A stock vault's request is told apart on chain instead (`readOutcome`): the queue
 * emits `OnChainWithdrawSolved` or `OnChainWithdrawCancelled` with the request id,
 * once, so a finished request is looked up in those logs. Should the lookup fail
 * or find neither event, it is `unresolved`: not yet known, so it is read again rather
 * than shown as solved (see
 * {@link isBaseWithdrawRequestSettled}).
 */
export type BaseWithdrawRequestStatus =
  | 'pending'
  | 'finished'
  | 'solved'
  | 'cancelled'
  | 'unresolved';

/**
 * Whether a request's status is final, so it need not be read again: anything but a
 * request still in the queue, or a stock vault's whose ending could not be read yet.
 */
export const isBaseWithdrawRequestSettled = (status: BaseWithdrawRequestStatus): boolean =>
  status !== 'pending' && status !== 'unresolved';

export type BaseWithdrawRequest = {
  requestId: Hex;
  status: BaseWithdrawRequestStatus;
  /**
   * The USDC the request pays out, fixed when it was made. Undefined if it asked
   * for another asset (soETH's WETH). A plain number so the query stays JSON-safe.
   */
  amountUsd?: number;
  /**
   * The WETH a soETH request pays out, fixed when it was made, in wei as a decimal string (exact
   * and JSON-safe); priced by the caller.
   */
  amountWethWei?: string;
  /** The WBTC a soBTC request pays out, in satoshis (8 decimals) as a decimal string. */
  amountBtcSats?: string;
};

/** Base USDC, what soUSD requests pay out. */
const USDC_DECIMALS = 6;

/**
 * The blocks a request's ending is in: from the block it was made in to the head, while those
 * are few enough for one log read. Past that (Alchemy reads at most 10,000 blocks a call, and a
 * request can end weeks after it was made), the one block it left the queue in: the first whose
 * outstanding set no longer holds it. An id leaves the set once and never returns, so that block
 * is bisected for, about 25 reads for a month of Base. Null while the head still holds it: a
 * node behind the one that said it left.
 */
async function blocksRequestEndedIn(
  client: ReturnType<typeof publicClient>,
  queue: Address,
  requestId: Hex,
  madeIn: bigint,
): Promise<{ fromBlock: bigint; toBlock: bigint } | null> {
  const head = await client.getBlockNumber();
  if (head < madeIn) return null;
  if (head - madeIn < MAX_LOG_BLOCK_RANGE) return { fromBlock: madeIn, toBlock: head };
  const left = await firstBlockWhere(madeIn, head, async blockNumber => {
    const outstanding = await client.readContract({
      address: queue,
      abi: BoringQueue_ABI,
      functionName: 'getRequestIds',
      blockNumber,
    });
    return !outstanding.some(id => id.toLowerCase() === requestId.toLowerCase());
  });
  return left === null ? null : { fromBlock: left, toBlock: left };
}

/**
 * How a request that left `queue` ended: solved or cancelled, read from the queue's own events
 * after the block it was made in. `unresolved` when neither is found or the chain cannot be
 * read: a cancel must never read as a solve for want of a log.
 */
async function readFinishedOutcome(
  queue: Address,
  requestId: Hex,
  fromBlock: bigint,
  chainId: number,
): Promise<BaseWithdrawRequestStatus> {
  const client = publicClient(chainId);
  try {
    const blocks = await blocksRequestEndedIn(client, queue, requestId, fromBlock);
    if (!blocks) return 'unresolved';
    const [cancelled, solved] = await Promise.all(
      (['OnChainWithdrawCancelled', 'OnChainWithdrawSolved'] as const).map(eventName =>
        client.getContractEvents({
          address: queue,
          abi: BoringQueue_ABI,
          eventName,
          args: { requestId },
          ...blocks,
        }),
      ),
    );
    if (cancelled.length > 0) return 'cancelled';
    if (solved.length > 0) return 'solved';
  } catch (error) {
    console.warn('Could not read how a Base withdraw request ended:', error);
  }
  return 'unresolved';
}

/**
 * The request a withdraw transaction made on a queue (soUSD's Base queue unless another
 * is named: soETH's, a stock vault's, or soBTC's on Ethereum), and its status.
 * `readOutcome` resolves a finished request to solved or cancelled from the queue's
 * events (see {@link BaseWithdrawRequestStatus}).
 *
 * Returns null when the transaction made no request on that queue.
 */
export async function readBaseWithdrawRequest(
  requestTxHash: Hex,
  queue: Address = ADDRESSES.base.boringQueue,
  // Base for every queue but soBTC's Ethereum one, which pays WBTC the same way.
  chainId: number = base.id,
  { readOutcome = false }: { readOutcome?: boolean } = {},
): Promise<BaseWithdrawRequest | null> {
  const client = publicClient(chainId);

  const receipt = await client.getTransactionReceipt({ hash: requestTxHash });
  let requestId: Hex | undefined;
  let amountUsd: number | undefined;
  let amountWethWei: string | undefined;
  let amountBtcSats: string | undefined;
  for (const log of receipt.logs) {
    if (!isAddressEqual(log.address, queue)) continue;
    try {
      const event = decodeEventLog({ abi: BoringQueue_ABI, data: log.data, topics: log.topics });
      if (event.eventName === 'OnChainWithdrawRequested') {
        requestId = event.args.requestId;
        if (isAddressEqual(event.args.assetOut, ADDRESSES.base.usdc)) {
          amountUsd = Number(formatUnits(event.args.amountOfAssets, USDC_DECIMALS));
        } else if (isAddressEqual(event.args.assetOut, ADDRESSES.base.weth)) {
          amountWethWei = event.args.amountOfAssets.toString();
        } else if (isAddressEqual(event.args.assetOut, WBTC_ETHEREUM)) {
          amountBtcSats = event.args.amountOfAssets.toString();
        }
        break;
      }
    } catch {
      // Another queue event (e.g. the share transfer's); keep looking.
    }
  }
  if (!requestId) return null;

  const outstanding = await client.readContract({
    address: queue,
    abi: BoringQueue_ABI,
    functionName: 'getRequestIds',
  });
  const isPending = outstanding.some(id => id.toLowerCase() === requestId.toLowerCase());
  const status = isPending
    ? 'pending'
    : readOutcome
      ? await readFinishedOutcome(queue, requestId, receipt.blockNumber, chainId)
      : 'finished';
  return {
    requestId,
    status,
    amountUsd,
    amountWethWei,
    amountBtcSats,
  };
}
