import { base } from 'viem/chains';

import { readLoanSales, SALE_LOOKBACK_SECONDS } from '@/hooks/useLoanSales';
import { MAX_LOG_BLOCK_RANGE } from '@/lib/logRanges';

import type { Address } from 'viem';

jest.mock('@/hooks/useCardCreditPositions', () => ({ useCreditInstanceAddresses: jest.fn() }));
jest.mock('@/hooks/useCardSpendRegistration', () => ({
  CARD_SPEND_REGISTRATION_QUERY_KEY: 'card-spend-registration',
}));
jest.mock('@/hooks/useUser', () => ({ __esModule: true, default: () => ({ user: undefined }) }));

/** A Base-like chain: 0.2 seconds a block, so a week is about 3M blocks. */
const START_HEAD = 72_000_000n;
const START_TIME = 1_800_000_000;
const chain = { head: START_HEAD };
const timeOf = (blockNumber: bigint) => START_TIME - Number(START_HEAD - blockNumber) / 5;

const MODULE = '0x00000000000000000000000000000000000c4511' as Address;
const TOKEN = '0x0000000000000000000000000000000000000a11' as Address;

/** `Liquidated` logs on the chain, for any Safe. */
let sales: { safe: Address; blockNumber: bigint }[] = [];

const mockClient = {
  getBlock: jest.fn(async ({ blockNumber }: { blockNumber?: bigint; blockTag?: string }) => {
    const number = blockNumber ?? chain.head;
    return { number, timestamp: BigInt(Math.floor(timeOf(number))) };
  }),
  getContractEvents: jest.fn(
    async ({
      args,
      fromBlock,
      toBlock,
    }: {
      args: { safe: Address };
      fromBlock: bigint;
      toBlock: bigint;
    }) =>
      sales
        .filter(
          sale =>
            sale.safe === args.safe && sale.blockNumber >= fromBlock && sale.blockNumber <= toBlock,
        )
        .map(sale => ({
          args: {
            safe: sale.safe,
            collateralToken: TOKEN,
            repaidUsd: 1_000_000n,
            collateralSeized: 5n,
          },
          blockNumber: sale.blockNumber,
          transactionHash: `0x${sale.blockNumber.toString(16).padStart(64, '0')}`,
          logIndex: 0,
        })),
  ),
  readContract: jest.fn(async () => ({ liquidationBonusBps: 500 })),
};

jest.mock('@/lib/wagmi', () => ({ publicClient: () => mockClient }));

/** A Safe per test: what one read keeps is kept per Safe. */
let safeCount = 0;
const newSafe = () => `0x${(++safeCount).toString(16).padStart(40, '5')}` as Address;

const logRanges = () =>
  mockClient.getContractEvents.mock.calls.map(([{ fromBlock, toBlock }]) => ({
    fromBlock,
    toBlock,
  }));

beforeEach(() => {
  jest.clearAllMocks();
  chain.head = START_HEAD;
  sales = [];
});

it('reads the week 10,000 blocks at a time, and returns its sales newest first', async () => {
  const safe = newSafe();
  const weekAgo = START_HEAD - BigInt(SALE_LOOKBACK_SECONDS * 5);
  sales = [
    { safe, blockNumber: START_HEAD - 2_000_000n },
    { safe, blockNumber: START_HEAD - 100_000n },
    // Older than the week: read, then cut by its time.
    { safe, blockNumber: weekAgo - 1_000n },
    { safe: newSafe(), blockNumber: START_HEAD - 100_000n },
  ];

  const read = await readLoanSales(base.id, MODULE, safe);

  expect(read.map(sale => sale.blockNumber)).toEqual([
    START_HEAD - 100_000n,
    START_HEAD - 2_000_000n,
  ]);
  expect(read[0]).toMatchObject({ chainId: base.id, token: TOKEN, bonusBps: 500 });

  const ranges = logRanges();
  for (const { fromBlock, toBlock } of ranges) {
    expect(toBlock - fromBlock + 1n).toBeLessThanOrEqual(MAX_LOG_BLOCK_RANGE);
  }
  // Contiguous, from before the week's start to the head.
  ranges.forEach((range, i) => {
    if (i > 0) expect(range.fromBlock).toBe(ranges[i - 1].toBlock + 1n);
  });
  expect(ranges[0].fromBlock).toBeLessThanOrEqual(weekAgo);
  expect(ranges[ranges.length - 1].toBlock).toBe(START_HEAD);
});

it('reads only the blocks since on a refresh, keeping what it read before', async () => {
  const safe = newSafe();
  sales = [
    { safe, blockNumber: START_HEAD - 100_000n },
    // In the newest blocks: returned, and read again next time rather than kept.
    { safe, blockNumber: START_HEAD - 10n },
  ];
  await readLoanSales(base.id, MODULE, safe);
  mockClient.getContractEvents.mockClear();

  // A minute later on Base, and a new sale in it.
  chain.head = START_HEAD + 300n;
  sales.push({ safe, blockNumber: START_HEAD + 200n });
  const read = await readLoanSales(base.id, MODULE, safe);

  expect(logRanges()).toEqual([{ fromBlock: START_HEAD - 63n, toBlock: START_HEAD + 300n }]);
  expect(read.map(sale => sale.blockNumber)).toEqual([
    START_HEAD + 200n,
    START_HEAD - 10n,
    START_HEAD - 100_000n,
  ]);
});

it('shares a read in progress, so overlapping refreshes keep each sale once', async () => {
  const safe = newSafe();
  sales = [{ safe, blockNumber: START_HEAD - 100_000n }];
  await readLoanSales(base.id, MODULE, safe);
  mockClient.getContractEvents.mockClear();

  // Two refreshes at once, over a new sale: one scan, and the sale once.
  chain.head = START_HEAD + 300n;
  sales.push({ safe, blockNumber: START_HEAD + 200n });
  const [first, second] = await Promise.all([
    readLoanSales(base.id, MODULE, safe),
    readLoanSales(base.id, MODULE, safe),
  ]);

  expect(second).toBe(first);
  expect(logRanges()).toHaveLength(1);
  expect(first.map(sale => sale.blockNumber)).toEqual([START_HEAD + 200n, START_HEAD - 100_000n]);

  // Once it is done, the next refresh reads again, and still keeps each sale once.
  mockClient.getContractEvents.mockClear();
  chain.head = START_HEAD + 600n;
  const later = await readLoanSales(base.id, MODULE, safe);
  expect(logRanges()).toHaveLength(1);
  expect(later.map(sale => sale.blockNumber)).toEqual([START_HEAD + 200n, START_HEAD - 100_000n]);
});

it('keeps the windows read before a failed one, and goes on from there', async () => {
  const safe = newSafe();
  sales = [{ safe, blockNumber: START_HEAD - 2_500_000n }];
  const failFrom = START_HEAD - 1_000_000n;
  const original = mockClient.getContractEvents.getMockImplementation()!;
  mockClient.getContractEvents.mockImplementation(async query => {
    if (query.fromBlock >= failFrom) throw new Error('refused');
    return original(query);
  });

  await expect(readLoanSales(base.id, MODULE, safe)).rejects.toThrow('refused');
  const firstRead = logRanges();

  mockClient.getContractEvents.mockImplementation(original);
  mockClient.getContractEvents.mockClear();
  const read = await readLoanSales(base.id, MODULE, safe);

  // Picked up near where it failed, not from the week's start again.
  expect(logRanges()[0].fromBlock).toBeGreaterThan(firstRead[0].fromBlock + 2_000_000n);
  expect(logRanges()[0].fromBlock).toBeLessThanOrEqual(failFrom);
  expect(read.map(sale => sale.blockNumber)).toEqual([START_HEAD - 2_500_000n]);
});

it('starts the week over when its last read was more than a week ago', async () => {
  const safe = newSafe();
  await readLoanSales(base.id, MODULE, safe);
  mockClient.getContractEvents.mockClear();

  chain.head = START_HEAD + BigInt(SALE_LOOKBACK_SECONDS * 5) + 5_000n;
  await readLoanSales(base.id, MODULE, safe);

  // From the new week's start (with its tenth spare), not from where the old read stopped.
  const weekBlocks = BigInt(SALE_LOOKBACK_SECONDS * 5);
  const [first] = logRanges();
  expect(first.fromBlock).toBeLessThanOrEqual(chain.head - weekBlocks);
  expect(first.fromBlock).toBeGreaterThanOrEqual(chain.head - (weekBlocks * 12n) / 10n);
});
