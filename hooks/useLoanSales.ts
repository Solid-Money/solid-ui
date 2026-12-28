import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { type Address } from 'viem';
import { base, fuse } from 'viem/chains';

import { useCreditInstanceAddresses } from '@/hooks/useCardCreditPositions';
import { CARD_SPEND_REGISTRATION_QUERY_KEY } from '@/hooks/useCardSpendRegistration';
import useUser from '@/hooks/useUser';
import { SolidCashModuleV2_ABI } from '@/lib/abis/SolidCashModuleV2';
import { scanBlockRanges } from '@/lib/logRanges';
import { publicClient } from '@/lib/wagmi';

/** A sale of locked collateral to cover part of a loan (`Liquidated`). */
export interface LoanSaleEvent {
  chainId: number;
  /** The asset that was sold. */
  token: Address;
  /** Debt it covered, 6-decimal USD. */
  repaidUsd: bigint;
  /** Token units taken, the penalty included. */
  seized: bigint;
  transactionHash: `0x${string}`;
  /** Unix seconds. */
  timestamp: number;
  /**
   * The penalty the sale took: the token's `liquidationBonusBps`, when it was the same before and
   * after the sale's block — so it is what the sale ran under. Null when the two differ or either
   * block's state could not be read: the penalty is then not shown.
   */
  bonusBps: number | null;
  /** For ordering sales in the same second. */
  blockNumber: bigint;
  logIndex: number;
}

/** How far back a sale is still news on the Credit page. */
export const SALE_LOOKBACK_SECONDS = 7 * 24 * 60 * 60;

/** Blocks sampled to measure a chain's block time; block times change (Base went to 0.2s). */
const BLOCK_TIME_SAMPLE = 10_000n;

/** Doublings of the lookback allowed when its start block is still inside the week. */
const MAX_LOOKBACK_STEPS = 4;

/** How often the open Credit page looks for a new sale: nothing else reports one. */
const SALES_REFRESH_MS = 60_000;

/**
 * Blocks below the head that every read takes again rather than keeps: one of them could still
 * be reorganised, dropping or moving a sale.
 */
const UNSETTLED_BLOCKS = 64n;

/** Log windows read at once on a first read of the week: about 330 of them on Base. */
const FIRST_READ_CONCURRENCY = 4;

/**
 * The sales already read, per chain, module and Safe: up to which block, as of which head time,
 * and what those blocks held.
 *
 * A refresh then reads only the blocks since (a minute on Base is 300, one log call) instead of
 * the whole week: Alchemy answers at most 10,000 blocks a call, so the week takes about 330.
 */
const salesRead = new Map<string, { readTo: bigint; readAt: number; sales: LoanSaleEvent[] }>();

/**
 * The read in progress, per chain, module and Safe. A second caller while one runs (a refetch
 * that replaced an earlier one, say) shares it: two scans of the same blocks would both add their
 * sales to the one {@link salesRead} entry, and show each sale twice.
 */
const salesReading = new Map<string, Promise<LoanSaleEvent[]>>();

type ChainClient = ReturnType<typeof publicClient>;

/** A `Liquidated` log, as read. */
interface LiquidatedLog {
  args: { collateralToken?: Address; repaidUsd?: bigint; collateralSeized?: bigint };
  blockNumber: bigint;
  transactionHash: `0x${string}`;
  logIndex: number;
}

/**
 * The block a week before `head`, or a little before it: where a first read of the week starts.
 *
 * The lookback in blocks, from the chain's measured block time rather than an assumed one, with
 * a tenth spare; sales are then cut to the week by their own timestamps.
 */
const weekStartBlock = async (
  client: ChainClient,
  head: { number: bigint; timestamp: bigint },
  since: number,
): Promise<bigint> => {
  const latest = head.number;
  const sampleFrom = latest > BLOCK_TIME_SAMPLE ? latest - BLOCK_TIME_SAMPLE : 0n;
  const sample = await client.getBlock({ blockNumber: sampleFrom });
  const sampledBlocks = Number(latest - sampleFrom);
  const secondsPerBlock =
    sampledBlocks > 0
      ? Math.max(Number(head.timestamp - sample.timestamp) / sampledBlocks, 0.05)
      : 1;
  // The estimate is only a starting point: blocks may have been slower earlier in the week. Step
  // further back until the start block is at or before the week's start, so no sale is missed;
  // anything older is cut by timestamp later. Usually one read confirms the estimate.
  let span = BigInt(Math.ceil((SALE_LOOKBACK_SECONDS / secondsPerBlock) * 1.1));
  let fromBlock = latest > span ? latest - span : 0n;
  for (let step = 0; step < MAX_LOOKBACK_STEPS && fromBlock > 0n; step += 1) {
    const start = await client.getBlock({ blockNumber: fromBlock });
    if (Number(start.timestamp) <= since) break;
    span *= 2n;
    fromBlock = latest > span ? latest - span : 0n;
  }
  return fromBlock;
};

/** `Liquidated` logs as sales: each with its block's time and the penalty it ran under. */
const toSales = async (
  client: ChainClient,
  chainId: number,
  moduleAddress: Address,
  events: LiquidatedLog[],
): Promise<LoanSaleEvent[]> => {
  if (events.length === 0) return [];

  const blocks = [...new Set(events.map(event => event.blockNumber))];
  const timestamps = new Map(
    await Promise.all(
      blocks.map(
        async blockNumber =>
          [blockNumber, Number((await client.getBlock({ blockNumber })).timestamp)] as const,
      ),
    ),
  );

  // The bonus as configured at each sale's block, one historical read per token and block.
  const bonusKey = (token: Address, blockNumber: bigint) => `${token.toLowerCase()}:${blockNumber}`;
  const bonusReads = [
    ...new Map(
      events.flatMap(event =>
        event.args.collateralToken
          ? [
              [
                bonusKey(event.args.collateralToken, event.blockNumber),
                { token: event.args.collateralToken, blockNumber: event.blockNumber },
              ] as const,
            ]
          : [],
      ),
    ).entries(),
  ];
  const bonuses = new Map(
    await Promise.all(
      bonusReads.map(async ([key, { token, blockNumber }]) => {
        // End-of-block state alone could include a change made after the sale in the same block;
        // unchanged across the block, it is the value the sale ran under.
        const bonusAt = (at: bigint) =>
          client
            .readContract({
              address: moduleAddress,
              abi: SolidCashModuleV2_ABI,
              functionName: 'getTokenConfig',
              args: [token],
              blockNumber: at,
            })
            .then(config => Number(config.liquidationBonusBps))
            .catch(() => null);
        const [before, after] = await Promise.all([
          bonusAt(blockNumber - 1n),
          bonusAt(blockNumber),
        ]);
        return [key, before !== null && before === after ? after : null] as const;
      }),
    ),
  );

  return events.flatMap(event => {
    const { collateralToken, repaidUsd, collateralSeized } = event.args;
    if (!collateralToken || repaidUsd === undefined || collateralSeized === undefined) return [];
    return [
      {
        chainId,
        token: collateralToken,
        repaidUsd,
        seized: collateralSeized,
        transactionHash: event.transactionHash,
        timestamp: timestamps.get(event.blockNumber) ?? 0,
        bonusBps: bonuses.get(bonusKey(collateralToken, event.blockNumber)) ?? null,
        blockNumber: event.blockNumber,
        logIndex: event.logIndex,
      },
    ];
  });
};

/** Newest first; within one second, the later block, then the later log. */
const newestFirst = (a: LoanSaleEvent, b: LoanSaleEvent) =>
  a.timestamp !== b.timestamp
    ? b.timestamp - a.timestamp
    : a.blockNumber !== b.blockNumber
      ? a.blockNumber > b.blockNumber
        ? -1
        : 1
      : b.logIndex - a.logIndex;

/**
 * The sales on one instance in the last week, newest first.
 *
 * `Liquidated` indexes the Safe, so the filter is by topic and each response stays small. The
 * first read of the week goes through it 10,000 blocks at a time; later reads take only the
 * blocks since (see {@link salesRead}). A call while a read of the same Safe runs gets that read
 * (see {@link salesReading}).
 */
export const readLoanSales = (
  chainId: number,
  moduleAddress: Address,
  safe: Address,
): Promise<LoanSaleEvent[]> => {
  const key = `${chainId}:${moduleAddress.toLowerCase()}:${safe.toLowerCase()}`;
  const running = salesReading.get(key);
  if (running) return running;

  const reading = scanLoanSales(chainId, moduleAddress, safe, key).finally(() => {
    salesReading.delete(key);
  });
  salesReading.set(key, reading);
  return reading;
};

const scanLoanSales = async (
  chainId: number,
  moduleAddress: Address,
  safe: Address,
  key: string,
): Promise<LoanSaleEvent[]> => {
  const client = publicClient(chainId);
  const head = await client.getBlock({ blockTag: 'latest' });
  const now = Number(head.timestamp);
  const since = now - SALE_LOOKBACK_SECONDS;

  const previous = salesRead.get(key);
  // Read more than a week ago (the app was away): what it kept is past news, start the week over.
  const known: { readTo: bigint; readAt: number; sales: LoanSaleEvent[] } =
    previous && previous.readAt >= since
      ? previous
      : { readTo: (await weekStartBlock(client, head, since)) - 1n, readAt: now, sales: [] };

  // Sales in the newest blocks are returned but not kept: the next read takes those blocks again.
  const settledTo = head.number > UNSETTLED_BLOCKS ? head.number - UNSETTLED_BLOCKS : 0n;
  const unsettled: LoanSaleEvent[] = [];
  await scanBlockRanges<LiquidatedLog>({
    fromBlock: known.readTo + 1n,
    toBlock: head.number,
    concurrency: FIRST_READ_CONCURRENCY,
    read: range =>
      client.getContractEvents({
        address: moduleAddress,
        abi: SolidCashModuleV2_ABI,
        eventName: 'Liquidated',
        args: { safe },
        ...range,
      }),
    // Kept as each batch is read, so a failed window costs only the windows from it on.
    onBatch: async (events, readTo) => {
      for (const sale of await toSales(client, chainId, moduleAddress, events)) {
        (sale.blockNumber <= settledTo ? known.sales : unsettled).push(sale);
      }
      const keptTo = readTo < settledTo ? readTo : settledTo;
      if (keptTo > known.readTo) known.readTo = keptTo;
      known.readAt = now;
      salesRead.set(key, known);
    },
  });

  known.sales = known.sales.filter(sale => sale.timestamp >= since);
  return [...known.sales, ...unsettled].filter(sale => sale.timestamp >= since).sort(newestFirst);
};

/**
 * Recent sales of the cardholder's collateral, per instance.
 *
 * Nothing else tells a cardholder that part of a loan was sold, so the Credit page reads the
 * chain for it. A failed read shows nothing rather than an error: the loan itself still reads
 * correctly, only the note about a past sale is missing.
 */
export const useLoanSales = ({ enabled }: { enabled: boolean }) => {
  const { user } = useUser();
  const safe = user?.safeAddress as Address | undefined;
  const addresses = useCreditInstanceAddresses();

  const query = (chainId: number) => {
    const instance = addresses[chainId];
    return {
      queryKey: [
        CARD_SPEND_REGISTRATION_QUERY_KEY,
        'loan-sales',
        chainId,
        safe,
        instance?.moduleAddress,
      ],
      queryFn: () => readLoanSales(chainId, instance!.moduleAddress!, safe!),
      enabled: enabled && Boolean(instance?.live && instance.moduleAddress && safe),
      staleTime: 60_000,
      refetchInterval: SALES_REFRESH_MS,
      retry: 1,
    };
  };

  const fuseSales = useQuery(query(fuse.id));
  const baseSales = useQuery(query(base.id));

  return useMemo(
    () =>
      ({
        [fuse.id]: fuseSales.data ?? [],
        [base.id]: baseSales.data ?? [],
      }) as Record<number, LoanSaleEvent[]>,
    [fuseSales.data, baseSales.data],
  );
};

export default useLoanSales;
