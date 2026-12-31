import { useEffect, useMemo, useState } from 'react';
import { focusManager, keepPreviousData, QueryClient, useQuery } from '@tanstack/react-query';
import { secondsToMilliseconds } from 'date-fns';
import { formatUnits } from 'viem';
import { fuse, mainnet } from 'viem/chains';

import { explorerUrls, layerzero } from '@/constants/explorers';
import { getStockVault } from '@/constants/stockVaults';
import {
  getInfoClient,
  getInfoClientEth,
  getInfoClientEur,
  getInfoClientFuse,
} from '@/graphql/clients';
import {
  GetUserTransactionsDocument,
  GetUserTransactionsQuery,
} from '@/graphql/generated/user-info';
import { isStockVaultRow } from '@/graphql/queries/stockVaults';
import {
  bridgeDepositTransactions,
  depositTransactions,
  fetchAPYs,
  fetchHistoricalAPY,
  fetchLayerZeroBridgeTransactions,
  fetchTokenTransfer,
  fetchTotalAPY,
  fetchTVL,
  fetchVaultBreakdown,
  getBankTransfers,
} from '@/lib/api';
import { ADDRESSES } from '@/lib/config';
import { displayApy, newVaultChangesAt } from '@/lib/displayApy';
import {
  APYs,
  BankTransferActivityItem,
  BankTransferStatus,
  BlockscoutTransaction,
  BlockscoutTransactions,
  BridgeTransaction,
  BridgeTransactionStatus,
  DepositTransaction,
  DepositTransactionStatus,
  LayerZeroTransactionStatus,
  Transaction,
  TransactionStatus,
  TransactionType,
  VaultBreakdown,
  VaultType,
} from '@/lib/types';
import { BridgeApiTransfer } from '@/lib/types/bank-transfer';
import { withRefreshToken } from '@/lib/utils';

import { fetchStockVaultTransactions } from './useStockVaultTransactions';

const ANALYTICS = 'analytics';
/** setTimeout's longest delay; a longer one fires at once. */
const MAX_TIMEOUT_MS = 2 ** 31 - 1;

/**
 * The analytics key for a vault: the vault itself, or the USD vault when none is
 * given. Every vault answers for its own rate — soEURC used to fall through to
 * soUSD's here and would have shown the USD vault's APY as its own.
 */
const getAnalyticsVaultKey = (vault?: VaultType): VaultType => vault ?? VaultType.USDC;

const safeFormatUnits = (
  value: string | number | bigint | null | undefined,
  decimals: number,
): string => {
  try {
    const asBigInt = typeof value === 'bigint' ? value : BigInt(String(value ?? '0'));
    return formatUnits(asBigInt, decimals);
  } catch {
    return '0';
  }
};

const mapToTransactionStatus = (
  status: LayerZeroTransactionStatus | BankTransferStatus,
): TransactionStatus => {
  if (
    status === LayerZeroTransactionStatus.DELIVERED ||
    status === BankTransferStatus.PAYMENT_PROCESSED
  ) {
    return TransactionStatus.SUCCESS;
  }

  if (
    status === LayerZeroTransactionStatus.INFLIGHT ||
    status === LayerZeroTransactionStatus.CONFIRMING ||
    status === BankTransferStatus.AWAITING_FUNDS ||
    status === BankTransferStatus.FUNDS_RECEIVED
  ) {
    return TransactionStatus.PENDING;
  }

  return TransactionStatus.FAILED;
};

export const useTotalAPY = (vault?: VaultType) => {
  const vaultKey = getAnalyticsVaultKey(vault);
  return useQuery({
    queryKey: [ANALYTICS, 'totalAPY'],
    queryFn: fetchTotalAPY,
    // `eur` is 0 until soEURC earns, and absent or null on older APIs: no APY. The
    // same for a stock vault until it has a rate history.
    select: data => data[vaultKey] ?? undefined,
  });
};

export const useLatestTokenTransfer = (address: string, token: string) => {
  return useQuery({
    queryKey: [ANALYTICS, 'latestTokenTransfer', address, token],
    queryFn: async () => {
      const response = await fetchTokenTransfer({ address, token });
      const items = response?.items ?? [];
      if (items.length === 0) return 0;
      const latest = items.reduce((prev, curr) =>
        new Date(curr.timestamp) > new Date(prev.timestamp) ? curr : prev,
      );
      return Math.floor(new Date(latest.timestamp).getTime() / 1000);
    },
    enabled: !!address,
    staleTime: secondsToMilliseconds(30),
    refetchInterval: secondsToMilliseconds(30),
  });
};

const filterTransfers = (transfers: BlockscoutTransactions) => {
  return (transfers?.items ?? []).filter(transfer => {
    const name = transfer.to.name;
    const isSafe = name?.toLowerCase().includes('safe');
    const isTokenTransfer = transfer.type === 'token_transfer';
    const toAddress = transfer.to.hash.toLowerCase();

    if (
      (!name || isSafe) &&
      isTokenTransfer &&
      toAddress !== ADDRESSES.ethereum.bridgePaymasterAddress.toLowerCase() &&
      toAddress !== ADDRESSES.fuse.bridgePaymasterAddress.toLowerCase()
    ) {
      return transfer;
    }
  });
};

const EMPTY_USER_TRANSACTIONS: GetUserTransactionsQuery = {
  deposits: [],
  withdraws: [],
  bridges: [],
};

export const userTransactionsQueryOptions = (
  safeAddress: string | undefined,
  vault?: VaultType,
) => ({
  queryKey: ['user-transactions', safeAddress?.toLowerCase(), vault],
  queryFn: async () => {
    if (!safeAddress) return undefined;
    // The stock vaults share one subgraph: this vault's rows of it, or an empty history
    // where this build has none — never the USD vault's.
    const stock = getStockVault(vault);
    if (stock) {
      const data = await fetchStockVaultTransactions(safeAddress);
      if (!data) return EMPTY_USER_TRANSACTIONS;
      return {
        deposits: data.deposits.filter(row => isStockVaultRow(row, stock.vault)),
        withdraws: data.withdraws.filter(row => isStockVaultRow(row, stock.vault)),
        bridges: [],
      };
    }
    // soBTC has no subgraph: an empty history, never the USD vault's.
    if (vault === VaultType.BTC) return EMPTY_USER_TRANSACTIONS;
    const client =
      vault === VaultType.ETH
        ? getInfoClientEth()
        : vault === VaultType.FUSE
          ? getInfoClientFuse()
          : vault === VaultType.EUR
            ? getInfoClientEur()
            : getInfoClient();
    // No soEURC subgraph in this build: an empty history, rather than the USD vault's.
    if (!client) return EMPTY_USER_TRANSACTIONS;
    const { data } = await client.query<GetUserTransactionsQuery>({
      query: GetUserTransactionsDocument,
      variables: {
        address: safeAddress.toLowerCase(),
      },
      // React Query owns the freshness window. An Apollo cache hit here would
      // defeat manual invalidation and keep deposits/withdrawals stale forever.
      fetchPolicy: 'network-only',
    });
    return data;
  },
  enabled: !!safeAddress,
  staleTime: secondsToMilliseconds(30), // Data is fresh for 30 seconds
  gcTime: secondsToMilliseconds(300), // Keep in cache for 5 minutes
  refetchInterval: secondsToMilliseconds(30), // Poll every 30 seconds
  // placeholderData: vault ? undefined : keepPreviousData, // Disable placeholder when vault changes to avoid cross-vault data contamination
});

export const useUserTransactions = (safeAddress: string | undefined, vault?: VaultType) => {
  return useQuery(userTransactionsQueryOptions(safeAddress, vault));
};

export const useSendTransactions = (address: string) => {
  return useQuery({
    queryKey: [ANALYTICS, 'sendTransactions', address],
    queryFn: async () => {
      const fuseTransfers = await fetchTokenTransfer({
        address,
        chainId: fuse.id,
        filter: 'from',
      });

      const ethereumTransfers = await fetchTokenTransfer({
        address,
        chainId: mainnet.id,
        filter: 'from',
        explorerUrl: explorerUrls[mainnet.id].blockscout,
      });

      const filteredFuseTransfers = filterTransfers(fuseTransfers);
      const filteredEthereumTransfers = filterTransfers(ethereumTransfers);

      return {
        fuse: filteredFuseTransfers,
        ethereum: filteredEthereumTransfers,
      };
    },
    enabled: !!address,
    staleTime: secondsToMilliseconds(30),
  });
};

const constructSendTransaction = (
  transfer: BlockscoutTransaction,
  rawStatus: LayerZeroTransactionStatus,
  explorerUrl?: string,
) => {
  const hash = transfer.transaction_hash;
  const symbol = transfer.token.symbol;

  return {
    title: `Send ${symbol}`,
    timestamp: (new Date(transfer.timestamp).getTime() / 1000).toString(),
    amount: safeFormatUnits(transfer.total.value, Number(transfer.total.decimals)),
    symbol,
    status: mapToTransactionStatus(rawStatus),
    hash,
    url: `${explorerUrl}/tx/${hash}`,
    type: TransactionType.SEND,
    logoUrl: transfer.token.icon_url,
  };
};

export const useDepositTransactions = (safeAddress: string) => {
  return useQuery({
    queryKey: [ANALYTICS, 'depositTransactions', safeAddress],
    queryFn: async () => {
      return await depositTransactions(safeAddress);
    },
    enabled: !!safeAddress,
    staleTime: secondsToMilliseconds(30),
  });
};

export const useBridgeDepositTransactions = (safeAddress: string) => {
  return useQuery({
    queryKey: [ANALYTICS, 'bridgeDepositTransactions', safeAddress],
    queryFn: async () => {
      return await bridgeDepositTransactions(safeAddress);
    },
    enabled: !!safeAddress,
    staleTime: secondsToMilliseconds(30),
  });
};

export const useBankTransferTransactions = () => {
  return useQuery({
    queryKey: [ANALYTICS, 'bankTransferTransactions'],
    queryFn: async () => {
      const data = (await withRefreshToken(() => getBankTransfers())) ?? [];

      const items: BankTransferActivityItem[] = data.map((it: BridgeApiTransfer) => ({
        id: it.id,
        amount: Number(it.amount || '0'),
        currency: String(it.currency || 'usd').toUpperCase(),
        method: it.source?.payment_rail as any,
        status: (it.state as string).toLowerCase() as BankTransferStatus,
        timestamp: Math.floor(new Date(it.created_at).getTime() / 1000),
        url: undefined,
        sourceDepositInstructions: it.source_deposit_instructions,
      }));
      return items;
    },
    enabled: true,
    staleTime: secondsToMilliseconds(30),
  });
};

const constructDepositTransaction = (transaction: DepositTransaction) => {
  const isCompleted = transaction.status === DepositTransactionStatus.DEPOSIT_COMPLETED;
  const isFailed =
    transaction.status === DepositTransactionStatus.FAILED ||
    transaction.status === DepositTransactionStatus.DEPOSIT_FAILED;

  const hash = transaction.depositTxHash;
  const explorerUrl = explorerUrls[layerzero.id].layerzeroscan;
  const url = hash ? `${explorerUrl}/tx/${hash}` : undefined;

  const rawStatus = isCompleted
    ? LayerZeroTransactionStatus.DELIVERED
    : isFailed
      ? LayerZeroTransactionStatus.FAILED
      : LayerZeroTransactionStatus.INFLIGHT;

  const status = mapToTransactionStatus(rawStatus);

  return {
    title: 'Deposit USDC',
    timestamp: Math.floor(new Date(transaction.createdAt).getTime() / 1000).toString(),
    amount: safeFormatUnits(transaction.amount, transaction.decimals),
    symbol: 'USDC',
    status,
    hash,
    url,
    type: TransactionType.DEPOSIT,
    trackingId: transaction.trackingId,
    failureReason: transaction.errorMessage,
  };
};

const constructBridgeDepositTransaction = (transaction: BridgeTransaction) => {
  const isCompleted = transaction.status === BridgeTransactionStatus.DEPOSIT_COMPLETED;
  const isFailed =
    transaction.status === BridgeTransactionStatus.FAILED ||
    transaction.status === BridgeTransactionStatus.BRIDGE_FAILED ||
    transaction.status === BridgeTransactionStatus.DEPOSIT_FAILED;

  const hash = transaction.depositTxHash;
  const explorerUrl = explorerUrls[layerzero.id].layerzeroscan;
  const url = hash ? `${explorerUrl}/tx/${hash}` : undefined;

  const rawStatus = isCompleted
    ? LayerZeroTransactionStatus.DELIVERED
    : isFailed
      ? LayerZeroTransactionStatus.FAILED
      : LayerZeroTransactionStatus.INFLIGHT;

  const status = mapToTransactionStatus(rawStatus);

  return {
    title: 'Deposit USDC',
    timestamp: Math.floor(new Date(transaction.createdAt).getTime() / 1000).toString(),
    amount: safeFormatUnits(transaction.toAmount, transaction.decimals),
    symbol: 'USDC',
    status,
    hash,
    url,
    type: TransactionType.DEPOSIT,
    trackingId: transaction.trackingId,
    failureReason: transaction.errorMessage,
  };
};

export const formatTransactions = async (
  transactions: GetUserTransactionsQuery | undefined,
  sendTransactions:
    | {
        fuse: BlockscoutTransaction[];
        ethereum: BlockscoutTransaction[];
      }
    | undefined,
  depositTransactions: DepositTransaction[] | undefined,
  bridgeDepositTransactions: BridgeTransaction[] | undefined,
  bankTransfers: BankTransferActivityItem[] | undefined,
  minimumAmount: string = '100',
): Promise<Transaction[]> => {
  const unsponsorDepositTransactionPromises = transactions?.deposits?.map(
    async internalTransaction => {
      const hash = internalTransaction.transactionHash;
      const amount = safeFormatUnits(internalTransaction.depositAmount, 6);

      const isSponsor = Number(amount) >= Number(minimumAmount);
      if (isSponsor) {
        return;
      }

      try {
        const lzTransactions = await fetchLayerZeroBridgeTransactions(hash);

        const rawStatus =
          lzTransactions?.data?.[0]?.status?.name || LayerZeroTransactionStatus.INFLIGHT;
        const status = mapToTransactionStatus(rawStatus);

        return {
          title: 'Deposit USDC',
          timestamp: internalTransaction.depositTimestamp,
          amount,
          symbol: 'USDC',
          status,
          hash,
          url: `${explorerUrls[layerzero.id].layerzeroscan}/tx/${hash}`,
          type: TransactionType.DEPOSIT,
        };
      } catch (error: any) {
        console.error('Failed to fetch LZ transaction:', error);
        return {
          title: 'Deposit USDC',
          timestamp: internalTransaction.depositTimestamp,
          amount,
          symbol: 'USDC',
          status: mapToTransactionStatus(
            error.response.status === 404
              ? LayerZeroTransactionStatus.INFLIGHT
              : LayerZeroTransactionStatus.FAILED,
          ),
          hash,
          url: `${explorerUrls[layerzero.id].layerzeroscan}/tx/${hash}`,
          type: TransactionType.DEPOSIT,
        };
      }
    },
  );

  const bridgeTransactionPromises = transactions?.bridges?.map(async internalTransaction => {
    const hash = internalTransaction.transactionHash;
    try {
      const lzTransactions = await fetchLayerZeroBridgeTransactions(hash);

      const rawStatus =
        lzTransactions?.data?.[0]?.status?.name || LayerZeroTransactionStatus.INFLIGHT;
      const status = mapToTransactionStatus(rawStatus);

      return {
        title: 'Withdraw USDC',
        timestamp: internalTransaction.blockTimestamp,
        amount: safeFormatUnits(internalTransaction.shareAmount, 6),
        symbol: 'soUSD',
        status,
        hash,
        url: `${explorerUrls[layerzero.id].layerzeroscan}/tx/${hash}`,
        type: TransactionType.UNSTAKE,
      };
    } catch (error: any) {
      console.error('Failed to fetch LZ transaction:', error);
      return {
        title: 'Withdraw USDC',
        timestamp: internalTransaction.blockTimestamp,
        amount: safeFormatUnits(internalTransaction.shareAmount, 6),
        symbol: 'soUSD',
        status: mapToTransactionStatus(
          error.response.status === 404
            ? LayerZeroTransactionStatus.INFLIGHT
            : LayerZeroTransactionStatus.FAILED,
        ),
        hash,
        url: `${explorerUrls[layerzero.id].layerzeroscan}/tx/${hash}`,
        type: TransactionType.UNSTAKE,
      };
    }
  });

  const withdrawTransactionPromises = transactions?.withdraws?.map(async internalTransaction => {
    const hash =
      internalTransaction.requestStatus === 'SOLVED'
        ? internalTransaction.solveTxHash
        : internalTransaction.requestTxHash;

    return {
      title: 'Withdraw soUSD',
      timestamp: internalTransaction.creationTime,
      amount: safeFormatUnits(internalTransaction.amountOfAssets, 6),
      symbol: 'soUSD',
      status: mapToTransactionStatus(
        internalTransaction.requestStatus === 'SOLVED'
          ? LayerZeroTransactionStatus.DELIVERED
          : internalTransaction.requestStatus === 'CANCELLED'
            ? LayerZeroTransactionStatus.FAILED
            : LayerZeroTransactionStatus.INFLIGHT,
      ),
      hash,
      url: `${explorerUrls[mainnet.id].etherscan}/tx/${hash}`,
      type: TransactionType.WITHDRAW,
      requestId: internalTransaction.requestId as `0x${string}`,
    };
  });

  const sendTransactionPromises = [
    ...(sendTransactions?.fuse.map(async transfer => {
      const explorerUrl = explorerUrls[fuse.id].blockscout;
      try {
        return constructSendTransaction(
          transfer,
          LayerZeroTransactionStatus.DELIVERED,
          explorerUrl,
        );
      } catch (error: any) {
        console.error('Failed to fetch Fuse send transaction:', error);
        return constructSendTransaction(transfer, LayerZeroTransactionStatus.FAILED, explorerUrl);
      }
    }) || []),
    ...(sendTransactions?.ethereum.map(async transfer => {
      const explorerUrl = explorerUrls[mainnet.id].etherscan;
      try {
        return constructSendTransaction(
          transfer,
          LayerZeroTransactionStatus.DELIVERED,
          explorerUrl,
        );
      } catch (error: any) {
        console.error('Failed to fetch Ethereum send transaction:', error);
        return constructSendTransaction(transfer, LayerZeroTransactionStatus.FAILED, explorerUrl);
      }
    }) || []),
  ];

  const depositTransactionPromises = depositTransactions?.map(async transaction => {
    return constructDepositTransaction(transaction);
  });

  const bridgeDepositTransactionPromises = bridgeDepositTransactions?.map(async transaction => {
    return constructBridgeDepositTransaction(transaction);
  });

  const bankTransferTransactionPromises =
    bankTransfers?.map(async t => {
      return {
        title: 'Bank transfer',
        shortTitle: 'Bank transfer',
        timestamp: t.timestamp.toString(),
        amount: t.amount,
        symbol: t.currency,
        status: mapToTransactionStatus(t.status),
        type: TransactionType.BANK_TRANSFER,
        url: t.url,
        sourceDepositInstructions: t.sourceDepositInstructions,
      };
    }) || [];

  const allPromises: Promise<Transaction | undefined>[] = [
    ...(unsponsorDepositTransactionPromises || []),
    ...(bridgeTransactionPromises || []),
    ...(withdrawTransactionPromises || []),
    ...(sendTransactionPromises || []),
    ...(bridgeDepositTransactionPromises || []),
    ...(depositTransactionPromises || []),
    ...bankTransferTransactionPromises,
  ] as unknown as Promise<Transaction | undefined>[];

  const results = await Promise.allSettled(allPromises);

  const formattedTransactions: Transaction[] = results.reduce((acc: Transaction[], r) => {
    if (r.status === 'fulfilled' && r.value) {
      acc.push(r.value);
    }
    return acc;
  }, []);

  // Sort by timestamp (newest first)
  return formattedTransactions.sort((a, b) => Number(b.timestamp) - Number(a.timestamp));
};

export const isDepositedQueryOptions = (safeAddress: string | undefined) => {
  return {
    queryKey: [ANALYTICS, 'isDeposited', safeAddress],
    queryFn: async () => {
      const { data } = await getInfoClient().query<GetUserTransactionsQuery>({
        query: GetUserTransactionsDocument,
        variables: {
          address: safeAddress,
        },
      });

      return data?.deposits?.length ?? 0;
    },
    enabled: !!safeAddress,
  };
};

export const fetchIsDeposited = (queryClient: QueryClient, safeAddress: string | undefined) => {
  if (!safeAddress) return Promise.resolve(0);
  return queryClient.fetchQuery(isDepositedQueryOptions(safeAddress));
};

export const useTVL = () => {
  return useQuery({
    queryKey: [ANALYTICS, 'tvl'],
    queryFn: fetchTVL,
  });
};

// Shared so the Earn screen can prefetch this on exactly the same key the
// vault detail screen will read it from.
export const vaultBreakdownQueryOptions = (vault?: string) => ({
  queryKey: [ANALYTICS, 'vaultBreakdown', vault ?? 'usdc'],
  queryFn: async () => {
    // A stock vault's strategies come from the vault manager like any other's (it
    // answers [] for a vault whose strategies it does not know).
    const vaultBreakdown = await fetchVaultBreakdown(vault);
    return formatVaultBreakdown(vaultBreakdown);
  },
});

export const useVaultBreakdown = (vault?: string) => {
  return useQuery(vaultBreakdownQueryOptions(vault));
};

// Query options for prefetching APYs
export const apysQueryOptions = () => ({
  queryKey: [ANALYTICS, 'apys'],
  queryFn: fetchAPYs,
  staleTime: secondsToMilliseconds(30),
  refetchInterval: secondsToMilliseconds(30),
});

export const useAPYsByAsset = () => {
  return useQuery(apysQueryOptions());
};

export const useAPYs = (vault?: VaultType) => {
  const vaultKey = getAnalyticsVaultKey(vault);
  return useQuery({
    ...apysQueryOptions(),
    // `eur` is 0 until soEURC earns, and absent or null on older APIs: no APY. A stock
    // vault's key is absent until the API knows it, and 0 until it has a rate history.
    select: (data): APYs | undefined => data[vaultKey] ?? undefined,
  });
};

export type MaxAPY = { maxAPY: number; maxAPYDays: number; isAPYsLoading: boolean };

/**
 * The APY a vault is shown at: its all-time rate while it is under 15 days old,
 * otherwise the best of its 7, 15 and 30-day windows (see displayApy).
 */
export const useMaxAPY = (vault?: VaultType): MaxAPY => {
  const { data: apys, dataUpdatedAt, isLoading: isAPYsLoading } = useAPYs(vault);
  // Whether the vault counts as new turns on the clock, not the data: re-render when
  // it changes, which an unchanged poll would not do.
  const [now, setNow] = useState(() => Date.now());
  // Polls can return structurally identical data; their update timestamp still
  // refreshes the device clock. Focus also handles clock corrections while away.
  useEffect(() => {
    setNow(Date.now());
  }, [apys, dataUpdatedAt]);
  useEffect(
    () =>
      focusManager.subscribe(focused => {
        if (focused) setNow(Date.now());
      }),
    [],
  );
  const changesAt = newVaultChangesAt(apys, now);
  useEffect(() => {
    if (changesAt === undefined) return;
    const refresh = () => {
      const currentTime = Date.now();
      if (currentTime < changesAt) {
        timer = setTimeout(refresh, Math.min(changesAt - currentTime, MAX_TIMEOUT_MS));
      } else {
        setNow(currentTime);
      }
    };
    let timer = setTimeout(refresh, Math.min(Math.max(changesAt - Date.now(), 0), MAX_TIMEOUT_MS));
    return () => clearTimeout(timer);
  }, [changesAt, now]);
  const { apy, days } = displayApy(apys, now);

  return {
    maxAPY: apy,
    maxAPYDays: days,
    isAPYsLoading,
  };
};

/**
 * {@link useMaxAPY} for every vault at once, from the one APY read: for the screens
 * that list the stock vaults, where a hook call per vault would not do. Each rate is
 * read as `useMaxAPY` reads it (see displayApy), as of the latest poll.
 */
export const useMaxAPYs = (): Record<VaultType, MaxAPY> => {
  const { data, dataUpdatedAt, isLoading } = useAPYsByAsset();
  return useMemo(() => {
    const now = dataUpdatedAt || Date.now();
    return Object.fromEntries(
      Object.values(VaultType).map(type => {
        const { apy, days } = displayApy(data?.[type] ?? undefined, now);
        return [type, { maxAPY: apy, maxAPYDays: days, isAPYsLoading: isLoading }];
      }),
    ) as Record<VaultType, MaxAPY>;
  }, [data, dataUpdatedAt, isLoading]);
};

export const formatVaultBreakdown = (vaultBreakdown: VaultBreakdown[]): VaultBreakdown[] => {
  return vaultBreakdown.map(vault => ({
    name: vault.name,
    title: vault.title,
    type: vault.type,
    image: vault.image,
    expiryDate: vault.expiryDate,
    amountUSD: vault.amountUSD,
    allocation: vault.allocation,
    effectivePositionAPY: vault.effectivePositionAPY < 0 ? 0 : vault.effectivePositionAPY,
    positionMaxAPY: vault.positionMaxAPY < 0 ? 0 : vault.positionMaxAPY,
    risk: vault.risk,
    chain: vault.chain,
    link: vault.link,
  }));
};

/**
 * The period the vault detail chart opens on. Lives here rather than in the
 * card so a prefetch keyed on it cannot silently drift from what the card
 * actually requests — a mismatch just wastes the fetch, invisibly.
 */
export const DEFAULT_HISTORICAL_APY_DAYS = '7';

// Shared so the Earn screen can prefetch this on exactly the same key the
// vault detail screen will read it from.
export const historicalApyQueryOptions = (days: string = '30', vault?: VaultType) => ({
  queryKey: [ANALYTICS, 'historicalAPY', days, getAnalyticsVaultKey(vault)],
  queryFn: async () => fetchHistoricalAPY(days, vault),
});

export const useHistoricalAPY = (days: string = '30', vault?: VaultType) =>
  useQuery(historicalApyQueryOptions(days, vault));
