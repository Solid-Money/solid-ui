import { useCallback, useState } from 'react';
import { QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Address, erc20Abi } from 'viem';
import { base } from 'viem/chains';

import { BASE_SPEND_DEPLOYMENT } from '@/constants/spendModuleDeployments';
import {
  isStocksCoreConfigured,
  STOCKS_CORE_CHAIN,
  STOCKS_CORE_MODULE_ADDRESS,
  STOCKS_TERMS_HASH,
  STOCKS_TERMS_VERSION,
} from '@/constants/stocksCore';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { CARD_SPEND_DEPLOYMENTS_QUERY_KEY } from '@/hooks/useEuroSpendEnablement';
import useUser from '@/hooks/useUser';
import { Safe_ABI } from '@/lib/abis/Safe';
import { SolidCashModuleV2_ABI } from '@/lib/abis/SolidCashModuleV2';
import { SolidCashModuleV3_ABI } from '@/lib/abis/SolidCashModuleV3';
import { track } from '@/lib/analytics';
import { getCardSpendDeployments, getCardTransactions } from '@/lib/api';
import { sanitizeTechnicalMessage } from '@/lib/errors';
import { executeTransactions, USER_CANCELLED_TRANSACTION } from '@/lib/execute';
import {
  buildStocksTurnOnTransactions,
  type EscrowedToken,
  pendingCardPayments,
  type StocksBlocker,
  stocksBlocker,
  type StocksCoreSnapshot,
  type StocksStatus,
  stocksStatus,
  type StocksV2Snapshot,
} from '@/lib/stocksTurnOn';
import { SENTINEL_MODULES } from '@/lib/utils/safeModules';
import { publicClient } from '@/lib/wagmi';
import { useStocksConsentStore } from '@/store/useStocksConsentStore';

export const STOCKS_CORE_QUERY_KEY = 'stocksCore';

const MODULE_PAGE_SIZE = 50n;

/**
 * The v2 Base core the Safe would move off. The backend's address wins over the build's, as in
 * `useEuroSpendEnablement`: the app can be weeks behind a redeploy. A failed request falls back
 * to whatever is cached, then to the build.
 */
const resolveV2Address = async (
  queryClient: QueryClient,
  userId: string | undefined,
): Promise<Address | undefined> => {
  const queryKey = [CARD_SPEND_DEPLOYMENTS_QUERY_KEY, userId];
  let deployments: Awaited<ReturnType<typeof getCardSpendDeployments>> | undefined;
  try {
    deployments = await queryClient.fetchQuery({ queryKey, queryFn: getCardSpendDeployments });
  } catch {
    deployments = queryClient.getQueryData(queryKey);
  }
  const fromBackend = deployments?.deployments.find(entry => entry.chainId === base.id)
    ?.moduleAddress as Address | null | undefined;
  return fromBackend ?? BASE_SPEND_DEPLOYMENT.moduleAddress;
};

const readV2 = async (safeAddress: Address, v2Address: Address): Promise<StocksV2Snapshot> => {
  const client = publicClient(base.id);
  const module = { address: v2Address, abi: SolidCashModuleV2_ABI } as const;

  const [registered, moduleEnabled, debtUsd, paused, pendingWithdrawal, limit, allowedTokens] =
    await client.multicall({
      allowFailure: false,
      contracts: [
        { ...module, functionName: 'isRegistered', args: [safeAddress] },
        { ...module, functionName: 'isModuleEnabledOn', args: [safeAddress] },
        { ...module, functionName: 'debtUsd', args: [safeAddress] },
        { ...module, functionName: 'safePaused', args: [safeAddress] },
        { ...module, functionName: 'getPendingWithdrawal', args: [safeAddress] },
        { ...module, functionName: 'applicableSpendingLimit', args: [safeAddress] },
        { ...module, functionName: 'allowedTokens' },
      ],
    });

  // A Safe that never registered has never escrowed anything.
  let escrow: EscrowedToken[] = [];
  if (registered && allowedTokens.length > 0) {
    const balances = await client.multicall({
      allowFailure: false,
      contracts: allowedTokens.map(token => ({
        ...module,
        functionName: 'collateralOf' as const,
        args: [safeAddress, token] as const,
      })),
    });
    const held = allowedTokens
      .map((token, index) => ({ token, amount: balances[index] as bigint }))
      .filter(entry => entry.amount > 0n);

    // Symbols are only for the Blocked sheet, so a failed read leaves them out.
    const metadata = await client.multicall({
      allowFailure: true,
      contracts: held.flatMap(({ token }) => [
        { address: token, abi: erc20Abi, functionName: 'symbol' as const },
        { address: token, abi: erc20Abi, functionName: 'decimals' as const },
      ]),
    });
    escrow = held.map((entry, index) => ({
      ...entry,
      symbol: metadata[index * 2]?.result as string | undefined,
      decimals: metadata[index * 2 + 1]?.result as number | undefined,
    }));
  }

  return {
    address: v2Address,
    registered,
    moduleEnabled,
    debtUsd,
    paused,
    hasPendingWithdrawal: pendingWithdrawal.readyAt !== 0n,
    escrow,
    dailyLimitUsd: limit.dailyLimit,
    monthlyLimitUsd: limit.monthlyLimit,
    timezoneOffset: limit.timezoneOffset,
  };
};

/** Both Base cores' view of the Safe, read fresh. */
export const readStocksCore = async (
  safeAddress: Address,
  v2Address: Address | undefined,
): Promise<StocksCoreSnapshot> => {
  const v3Address = STOCKS_CORE_MODULE_ADDRESS;
  if (!v3Address) throw new Error('Stocks are not available yet.');

  const client = publicClient(base.id);
  const code = await client.getCode({ address: safeAddress });
  const isDeployed = !!code && code !== '0x';

  const [modules, v3State, v2] = await Promise.all([
    isDeployed
      ? client
          .readContract({
            address: safeAddress,
            abi: Safe_ABI,
            functionName: 'getModulesPaginated',
            args: [SENTINEL_MODULES, MODULE_PAGE_SIZE],
          })
          .then(([list]) => [...list] as Address[])
      : Promise.resolve([] as Address[]),
    client.multicall({
      allowFailure: false,
      contracts: [
        {
          address: v3Address,
          abi: SolidCashModuleV3_ABI,
          functionName: 'isRegistered',
          args: [safeAddress],
        },
        {
          address: v3Address,
          abi: SolidCashModuleV3_ABI,
          functionName: 'isModuleEnabledOn',
          args: [safeAddress],
        },
      ],
    }),
    // An undeployed Safe has nothing on v2 either.
    isDeployed && v2Address ? readV2(safeAddress, v2Address) : Promise.resolve(null),
  ]);

  return {
    v2,
    v3: { address: v3Address, registered: v3State[0], moduleEnabled: v3State[1] },
    modules,
  };
};

/** Only the first page: a payment pending long enough to fall off it is not one the move waits on. */
const readPendingCardPayments = async () => {
  const response = await getCardTransactions();
  return pendingCardPayments(response.data ?? []);
};

/** Where the flow is, for the sheet. `idle` until Continue. */
export type StocksTurnOnPhase =
  | 'idle'
  | 'checking'
  | 'blocked'
  | 'signing'
  | 'submitting'
  | 'done'
  | 'failed';

/**
 * Turn on Stocks: read whether the Safe needs it, check what would block it, and run the one
 * passkey batch (see {@link buildStocksTurnOnTransactions}).
 *
 * `status` is undefined while it loads, and `'on'` for a build without the v3 core: with nothing
 * to move to, stocks open as they did before this flow existed.
 */
export const useStocksTurnOn = () => {
  const { user, safeAA } = useUser();
  const queryClient = useQueryClient();
  const safeAddress = user?.safeAddress as Address | undefined;
  const isConfigured = isStocksCoreConfigured();

  const acceptedVersion = useStocksConsentStore(state =>
    safeAddress ? state.accepted[safeAddress.toLowerCase()] : undefined,
  );
  const markAccepted = useStocksConsentStore(state => state.markAccepted);
  const hasAcceptedTerms = acceptedVersion === STOCKS_TERMS_VERSION;

  const [phase, setPhase] = useState<StocksTurnOnPhase>('idle');
  const [blocker, setBlocker] = useState<StocksBlocker | null>(null);
  const [error, setError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: [STOCKS_CORE_QUERY_KEY, safeAddress],
    queryFn: async () => {
      const v2Address = await resolveV2Address(queryClient, user?.userId);
      return readStocksCore(safeAddress as Address, v2Address);
    },
    enabled: isConfigured && !!safeAddress,
    staleTime: 60_000,
    retry: 1,
  });

  const status: StocksStatus | undefined = !isConfigured
    ? 'on'
    : query.data
      ? stocksStatus(query.data, hasAcceptedTerms)
      : undefined;

  const readFresh = useCallback(async () => {
    if (!safeAddress) throw new Error('Your wallet is still setting up. Please try again shortly.');
    const v2Address = await resolveV2Address(queryClient, user?.userId);
    const snapshot = await readStocksCore(safeAddress, v2Address);
    queryClient.setQueryData([STOCKS_CORE_QUERY_KEY, safeAddress], snapshot);
    return snapshot;
  }, [queryClient, safeAddress, user?.userId]);

  /**
   * Continue on the first screen. Runs the pre-checks so a blocked user sees why before they
   * agree to anything. Resolves true when the risks screen may open.
   */
  const check = useCallback(async (): Promise<boolean> => {
    setError(null);
    setBlocker(null);
    setPhase('checking');
    try {
      const snapshot = await readFresh();
      // Only a card that has to move can be held up by a payment in flight.
      const needsMove = stocksStatus(snapshot, hasAcceptedTerms) === 'needs-move';
      const pending = needsMove ? await readPendingCardPayments() : [];
      const found = stocksBlocker(snapshot, pending);
      if (found) {
        setBlocker(found);
        setPhase('blocked');
        track(TRACKING_EVENTS.STOCKS_TURN_ON_BLOCKED, { reason: found.kind });
        return false;
      }
      setPhase('idle');
      return true;
    } catch (checkError) {
      setPhase('idle');
      setError('Could not check your account. Please try again.');
      track(TRACKING_EVENTS.STOCKS_TURN_ON_FAILED, {
        stage: 'check',
        error: sanitizeTechnicalMessage(checkError as Error),
      });
      return false;
    }
  }, [readFresh, hasAcceptedTerms]);

  const mutation = useMutation({
    mutationFn: async () => {
      if (!user?.suborgId || !user?.signWith || !safeAddress) {
        throw new Error('Your wallet is still setting up. Please try again shortly.');
      }

      setPhase('signing');
      track(TRACKING_EVENTS.STOCKS_TURN_ON_STARTED);

      // Read again at press time: the module list's pointers and the escrow can both have
      // moved since the first screen, and a stale one reverts the whole batch.
      const snapshot = await readFresh();
      const needsMove = stocksStatus(snapshot, hasAcceptedTerms) === 'needs-move';
      const pending = needsMove ? await readPendingCardPayments() : [];
      const found = stocksBlocker(snapshot, pending);
      if (found) {
        setBlocker(found);
        setPhase('blocked');
        track(TRACKING_EVENTS.STOCKS_TURN_ON_BLOCKED, { reason: found.kind, stage: 'submit' });
        return null;
      }

      const transactions = buildStocksTurnOnTransactions(safeAddress, snapshot, STOCKS_TERMS_HASH);
      const client = await safeAA(STOCKS_CORE_CHAIN, user.suborgId, user.signWith);
      const result = await executeTransactions(
        client,
        transactions,
        'Failed to turn on Stocks',
        STOCKS_CORE_CHAIN,
        // Accepted by the bundler: the passkey is done, and the rest is waiting for the block.
        () => setPhase('submitting'),
      );

      if (result === USER_CANCELLED_TRANSACTION) {
        setPhase('idle');
        track(TRACKING_EVENTS.STOCKS_TURN_ON_CANCELLED);
        return null;
      }

      return { transactionHash: result.transactionHash, moved: needsMove };
    },
    onSuccess: result => {
      if (!result || !safeAddress) return;
      markAccepted(safeAddress, STOCKS_TERMS_VERSION);
      setPhase('done');
      queryClient.invalidateQueries({ queryKey: [STOCKS_CORE_QUERY_KEY] });
      // The card now runs on another core: every card figure is stale.
      queryClient.invalidateQueries({ queryKey: ['cardDetails'] });
      queryClient.invalidateQueries({ queryKey: [CARD_SPEND_DEPLOYMENTS_QUERY_KEY] });
      track(TRACKING_EVENTS.STOCKS_TURN_ON_COMPLETED, {
        moved: result.moved,
        terms_version: STOCKS_TERMS_VERSION,
        transaction_hash: result.transactionHash,
      });
    },
    onError: (mutationError: Error) => {
      setPhase('failed');
      setError(mutationError.message);
      track(TRACKING_EVENTS.STOCKS_TURN_ON_FAILED, {
        stage: 'submit',
        error: sanitizeTechnicalMessage(mutationError),
      });
    },
  });

  const reset = useCallback(() => {
    setPhase('idle');
    setBlocker(null);
    setError(null);
  }, []);

  return {
    isConfigured,
    status,
    isLoading: isConfigured && !!safeAddress && query.isLoading,
    phase,
    blocker,
    error,
    check,
    turnOn: () => mutation.mutate(),
    reset,
  };
};

export default useStocksTurnOn;
