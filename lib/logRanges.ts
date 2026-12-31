/**
 * Log reads an RPC will answer.
 *
 * Alchemy, behind every chain the app reads but Fuse, refuses an `eth_getLogs` over more than
 * 10,000 blocks on our plan from February 2027 (a paid add-on raises that to 1M; a week on Base
 * is already 3M). So a range is read in windows of at most that many blocks, or first narrowed to
 * the one block an event has to be in.
 */

/** The most blocks, both ends counted, one `eth_getLogs` asks for. */
export const MAX_LOG_BLOCK_RANGE = 10_000n;

export interface BlockRange {
  fromBlock: bigint;
  toBlock: bigint;
}

/** `[fromBlock, toBlock]` cut into windows of at most `size` blocks, oldest first. */
export const blockRanges = (
  fromBlock: bigint,
  toBlock: bigint,
  size: bigint = MAX_LOG_BLOCK_RANGE,
): BlockRange[] => {
  if (size <= 0n) throw new Error('A block range needs at least one block');
  const ranges: BlockRange[] = [];
  for (let from = fromBlock; from <= toBlock; from += size) {
    const to = from + size - 1n;
    ranges.push({ fromBlock: from, toBlock: to < toBlock ? to : toBlock });
  }
  return ranges;
};

/**
 * Everything `read` finds over `[fromBlock, toBlock]`, read window by window, oldest first,
 * `concurrency` windows at a time.
 *
 * After each batch, `onBatch` gets what that batch found and the last block it covered, so a
 * caller can keep its progress should a later window fail; returning true stops the scan there.
 * A failed window fails the scan.
 */
export const scanBlockRanges = async <T>({
  fromBlock,
  toBlock,
  read,
  onBatch,
  concurrency = 1,
}: {
  fromBlock: bigint;
  toBlock: bigint;
  read: (range: BlockRange) => Promise<T[]>;
  onBatch?: (found: T[], readTo: bigint) => boolean | void | Promise<boolean | void>;
  concurrency?: number;
}): Promise<T[]> => {
  const ranges = blockRanges(fromBlock, toBlock);
  const step = Math.max(1, Math.floor(concurrency));
  const found: T[] = [];
  for (let i = 0; i < ranges.length; i += step) {
    const batch = ranges.slice(i, i + step);
    const batchFound = (await Promise.all(batch.map(range => read(range)))).flat();
    found.push(...batchFound);
    if (await onBatch?.(batchFound, batch[batch.length - 1].toBlock)) break;
  }
  return found;
};

/**
 * The first block in `[fromBlock, toBlock]` at whose end `reached` holds, for a state that, once
 * reached, holds at every later block: a nonce used, a request gone from a queue. Null when it
 * does not hold at `toBlock` yet (or the range is empty).
 *
 * Bisects, so it takes about log2 of the range's width in reads (25 for 30M blocks) where a log
 * scan of the same range would take one call per 10,000 blocks. The state is read at past
 * blocks, so the RPC has to keep them (an archive node, as Alchemy's are).
 */
export const firstBlockWhere = async (
  fromBlock: bigint,
  toBlock: bigint,
  reached: (blockNumber: bigint) => Promise<boolean>,
): Promise<bigint | null> => {
  if (toBlock < fromBlock || !(await reached(toBlock))) return null;
  if (await reached(fromBlock)) return fromBlock;
  // Not reached at `low`, reached at `high`.
  let low = fromBlock;
  let high = toBlock;
  while (high - low > 1n) {
    const middle = low + (high - low) / 2n;
    if (await reached(middle)) high = middle;
    else low = middle;
  }
  return high;
};
