import {
  blockRanges,
  firstBlockWhere,
  MAX_LOG_BLOCK_RANGE,
  scanBlockRanges,
} from '@/lib/logRanges';

describe('blockRanges', () => {
  it('cuts a range into windows of at most 10,000 blocks, both ends counted', () => {
    const ranges = blockRanges(100n, 25_099n);
    expect(ranges).toEqual([
      { fromBlock: 100n, toBlock: 10_099n },
      { fromBlock: 10_100n, toBlock: 20_099n },
      { fromBlock: 20_100n, toBlock: 25_099n },
    ]);
    for (const { fromBlock, toBlock } of ranges) {
      expect(toBlock - fromBlock + 1n).toBeLessThanOrEqual(MAX_LOG_BLOCK_RANGE);
    }
  });

  it('is one window for a single block, and none for an empty range', () => {
    expect(blockRanges(7n, 7n)).toEqual([{ fromBlock: 7n, toBlock: 7n }]);
    expect(blockRanges(8n, 7n)).toEqual([]);
  });
});

describe('scanBlockRanges', () => {
  it('reads every window, oldest first, and returns what they found', async () => {
    const read = jest.fn(async ({ fromBlock }: { fromBlock: bigint }) => [fromBlock]);
    await expect(scanBlockRanges({ fromBlock: 0n, toBlock: 29_999n, read })).resolves.toEqual([
      0n,
      10_000n,
      20_000n,
    ]);
    expect(read).toHaveBeenCalledTimes(3);
  });

  it('reports each batch with the last block it covered, and stops when told to', async () => {
    const read = jest.fn(async ({ fromBlock }: { fromBlock: bigint }) => [fromBlock]);
    const batches: [bigint[], bigint][] = [];
    const found = await scanBlockRanges({
      fromBlock: 0n,
      toBlock: 49_999n,
      read,
      concurrency: 2,
      onBatch: (items, readTo) => {
        batches.push([items, readTo]);
        return readTo >= 39_999n;
      },
    });
    expect(batches).toEqual([
      [[0n, 10_000n], 19_999n],
      [[20_000n, 30_000n], 39_999n],
    ]);
    expect(found).toEqual([0n, 10_000n, 20_000n, 30_000n]);
    expect(read).toHaveBeenCalledTimes(4);
  });

  it('fails when a window fails, after reporting the batches before it', async () => {
    const onBatch = jest.fn();
    const read = jest.fn(async ({ fromBlock }: { fromBlock: bigint }) => {
      if (fromBlock === 10_000n) throw new Error('refused');
      return [fromBlock];
    });
    await expect(
      scanBlockRanges({ fromBlock: 0n, toBlock: 29_999n, read, onBatch }),
    ).rejects.toThrow('refused');
    expect(onBatch).toHaveBeenCalledTimes(1);
    expect(onBatch).toHaveBeenCalledWith([0n], 9_999n);
  });
});

describe('firstBlockWhere', () => {
  const from = (block: bigint) => jest.fn(async (at: bigint) => at >= block);

  it('finds the first block a lasting state holds at, in about log2(width) reads', async () => {
    const reached = from(31_337_042n);
    await expect(firstBlockWhere(1_000_000n, 72_000_000n, reached)).resolves.toBe(31_337_042n);
    expect(reached.mock.calls.length).toBeLessThanOrEqual(30);
  });

  it('is the range start when the state already held there', async () => {
    await expect(firstBlockWhere(500n, 900n, from(10n))).resolves.toBe(500n);
  });

  it('is the range end when the state was reached there', async () => {
    await expect(firstBlockWhere(500n, 900n, from(900n))).resolves.toBe(900n);
  });

  it('is null when the state does not hold at the range end yet', async () => {
    await expect(firstBlockWhere(500n, 900n, from(901n))).resolves.toBeNull();
    await expect(firstBlockWhere(900n, 500n, from(0n))).resolves.toBeNull();
  });
});
