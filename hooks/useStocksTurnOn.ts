import { useCallback, useEffect, useRef, useState } from 'react';
import { QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getAccountNonce } from 'permissionless/actions';
import { Address, erc20Abi } from 'viem';
import { entryPoint07Address } from 'viem/account-abstraction';
import { base } from 'viem/chains';

import { BASE_SPEND_DEPLOYMENT } from '@/constants/spendModuleDeployments';
import {
  isStocksCoreConfigured,
  STOCKS_CORE_CHAIN,
  STOCKS_CORE_MODULE_ADDRESS,
  STOCKS_TERMS_VERSION,
} from '@/constants/stocksCore';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { BASE_CORE_QUERY_KEY } from '@/hooks/useBaseCore';
import { CARD_SPEND_DEPLOYMENTS_QUERY_KEY } from '@/hooks/useEuroSpendEnablement';
import { useStocksAccess } from '@/hooks/useStocksAccess';
import useUser from '@/hooks/useUser';
import { Safe_ABI } from '@/lib/abis/Safe';
import { SolidCashModuleV2_ABI } from '@/lib/abis/SolidCashModuleV2';
import { SolidCashModuleV3_ABI } from '@/lib/abis/SolidCashModuleV3';
import { track } from '@/lib/analytics';
import { getCardSpendDeployments, getCardTransactions } from '@/lib/api';
import { sanitizeTechnicalMessage } from '@/lib/errors';
import { UserCopyError } from '@/lib/errors/UserCopyError';
import {
  executeTransactions,
  isUserOperationError,
  USER_CANCELLED_TRANSACTION,
  UserOperationRevertedError,
} from '@/lib/execute';
import {
  buildStocksTurnOnTransactions,
  type EscrowedToken,
  isInFlightSettled,
  isV3Live,
  pendingCardPayments,
  settleStatusRead,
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

/** Pages the module list is read in, at most, before giving up on a Safe that will not end. */
const MAX_MODULE_PAGES = 20;

/**
 * The Safe's whole module list on Base, in list order. Paged until the Safe answers with the
 * sentinel: `enableModule` inserts at the head, so on a Safe with more modules than one page, v2
 * can sit past the first page, and a batch built without it would skip `disableModule(v2)`.
 */
const readAllModules = async (safeAddress: Address): Promise<Address[]> => {
  const client = publicClient(base.id);
  const modules: Address[] = [];
  let start: Address = SENTINEL_MODULES;

  for (let page = 0; page < MAX_MODULE_PAGES; page++) {
    const [list, next] = await client.readContract({
      address: safeAddress,
      abi: Safe_ABI,
      functionName: 'getModulesPaginated',
      args: [start, MODULE_PAGE_SIZE],
    });
    modules.push(...(list as readonly Address[]));
    if (list.length === 0 || next.toLowerCase() === SENTINEL_MODULES.toLowerCase()) {
      return modules;
    }
    start = next as Address;
  }

  throw new Error('Could not read your account modules.');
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
    isDeployed ? readAllModules(safeAddress) : Promise.resolve([] as Address[]),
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

type TurnOnOutcome =
  | { kind: 'done'; moved: boolean; transactionHash?: `0x${string}` }
  | { kind: 'unconfirmed'; moved: boolean };

/** Where the flow is, for the sheet. `idle` until Continue. */
export type StocksTurnOnPhase =
  | 'idle'
  | 'checking'
  | 'blocked'
  | 'signing'
  | 'submitting'
  | 'done'
  | 'failed'
  /** The bundler took the batch, then the wait for it failed: it may still land. */
  | 'unconfirmed';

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
  const { isEnabled: hasStocksAccess, isLoading: isAccessLoading } = useStocksAccess();
  const hasV3Core = isStocksCoreConfigured();
  // Off without a v3 core in this build, or for a user outside the server's Stocks cohort.
  const isConfigured = hasV3Core && hasStocksAccess;

  // The cohort answer as of the latest render, for the checks below that run after an await: a
  // Continue or a press made while it loads must not go on to sign before it says yes.
  const accessRef = useRef({ hasStocksAccess, isAccessLoading });
  useEffect(() => {
    accessRef.current = { hasStocksAccess, isAccessLoading };
  }, [hasStocksAccess, isAccessLoading]);

  /** Why Turn on Stocks cannot go on now, or null once the server has said this user may. */
  const accessDenial = useCallback((): string | null => {
    if (!hasV3Core) return 'Stocks are not available yet.';
    const { hasStocksAccess: allowed, isAccessLoading: loading } = accessRef.current;
    if (loading)
      return 'Still checking whether Stocks is open to you. Please try again in a moment.';
    if (!allowed) return 'Stocks are not available on your account yet.';
    return null;
  }, [hasV3Core]);

  const acceptedVersion = useStocksConsentStore(state =>
    safeAddress ? state.accepted[safeAddress.toLowerCase()] : undefined,
  );
  const markAccepted = useStocksConsentStore(state => state.markAccepted);
  const hasAcceptedTerms = acceptedVersion === STOCKS_TERMS_VERSION;

  const [phase, setPhase] = useState<StocksTurnOnPhase>('idle');
  const [blocker, setBlocker] = useState<StocksBlocker | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Each check and each submission takes a session; `reset` and the next one advance it. A check
  // or submission still running when the sheet closed, or when a newer one started, only writes
  // state while its session is current, so it can never reset a newer run's phase.
  const sessionRef = useRef(0);
  const beginSession = () => ++sessionRef.current;
  const isCurrent = (session: number) => session === sessionRef.current;

  // Every read of the two cores takes a number, and only the latest one started may publish to
  // the shared cache entry `status` reads. Two reads can overlap (a background refetch and a
  // Continue, or a stale check and a new one), and an older snapshot landing last would bring
  // back a `needs-move` the chain has already moved past.
  const readSeqRef = useRef(0);

  const query = useQuery({
    queryKey: [STOCKS_CORE_QUERY_KEY, safeAddress],
    queryFn: async () => {
      const seq = ++readSeqRef.current;
      const v2Address = await resolveV2Address(queryClient, user?.userId);
      const snapshot: StocksCoreSnapshot = await readStocksCore(safeAddress as Address, v2Address);
      // Superseded: keep what the newer read published, and publish nothing if it has not.
      return settleStatusRead(
        seq === readSeqRef.current,
        snapshot,
        queryClient.getQueryData<StocksCoreSnapshot | null>([STOCKS_CORE_QUERY_KEY, safeAddress]) ??
          undefined,
      );
    },
    enabled: isConfigured && !!safeAddress,
    staleTime: 60_000,
    retry: 1,
  });

  // Unknown while the cohort answer loads: reading it as "no access" would let a cohort user's
  // tap skip the sheet. Once it answers, a user without access gets `'on'`.
  const status: StocksStatus | undefined = !hasV3Core
    ? 'on'
    : isAccessLoading
      ? undefined
      : !hasStocksAccess
        ? 'on'
        : query.data
          ? stocksStatus(query.data, hasAcceptedTerms)
          : undefined;

  const readFresh = useCallback(async () => {
    if (!safeAddress) throw new Error('Your wallet is still setting up. Please try again shortly.');
    const seq = ++readSeqRef.current;
    const v2Address = await resolveV2Address(queryClient, user?.userId);
    const snapshot = await readStocksCore(safeAddress, v2Address);
    // The caller always gets its own read; only the latest read started reaches the cache.
    if (seq === readSeqRef.current) {
      queryClient.setQueryData([STOCKS_CORE_QUERY_KEY, safeAddress], snapshot);
    }
    return snapshot;
  }, [queryClient, safeAddress, user?.userId]);

  const setInFlight = useStocksConsentStore(state => state.setInFlight);
  const clearInFlight = useStocksConsentStore(state => state.clearInFlight);

  /**
   * True while an earlier batch the bundler accepted may still land: its nonce is unused. Nothing
   * is sent then, whatever the sheet was reopened from. Once the nonce has moved on, the record
   * is dropped and the chain read decides as usual, unless a newer batch was recorded meanwhile.
   */
  const isEarlierBatchInFlight = useCallback(async (): Promise<boolean> => {
    if (!safeAddress) return false;
    const recorded = useStocksConsentStore.getState().inFlight[safeAddress.toLowerCase()];
    if (recorded === undefined) return false;
    const current = await getAccountNonce(publicClient(base.id), {
      address: safeAddress,
      entryPointAddress: entryPoint07Address,
    });
    if (isInFlightSettled(BigInt(recorded.nonce), current, Date.now() - recorded.recordedAt)) {
      // Only this record: a newer batch recorded meanwhile keeps its own.
      clearInFlight(safeAddress, recorded.nonce);
      return useStocksConsentStore.getState().inFlight[safeAddress.toLowerCase()] !== undefined;
    }
    return true;
  }, [safeAddress, clearInFlight]);

  /**
   * Continue on the first screen. Runs the pre-checks so a blocked user sees why before they
   * agree to anything. Resolves true when the risks screen may open.
   */
  const check = useCallback(async (): Promise<boolean> => {
    const session = beginSession();
    setBlocker(null);
    // Nothing is read, and the risks screen stays shut, until the server has confirmed access.
    const denied = accessDenial();
    if (denied) {
      setPhase('idle');
      setError(denied);
      return false;
    }
    setError(null);
    setPhase('checking');
    try {
      if (await isEarlierBatchInFlight()) {
        if (isCurrent(session)) setPhase('unconfirmed');
        return false;
      }
      const snapshot = await readFresh();
      // Only a card that has to move can be held up by a payment in flight.
      const needsMove = stocksStatus(snapshot, hasAcceptedTerms) === 'needs-move';
      const pending = needsMove ? await readPendingCardPayments() : [];
      if (!isCurrent(session)) return false;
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
      if (!isCurrent(session)) return false;
      setPhase('idle');
      setError('Could not check your account. Please try again.');
      track(TRACKING_EVENTS.STOCKS_TURN_ON_FAILED, {
        stage: 'check',
        error: sanitizeTechnicalMessage(checkError as Error),
      });
      return false;
    }
  }, [readFresh, hasAcceptedTerms, isEarlierBatchInFlight, accessDenial]);

  const mutation = useMutation({
    mutationFn: async (session: number): Promise<TurnOnOutcome | null> => {
      if (!user?.suborgId || !user?.signWith || !safeAddress) {
        throw new Error('Your wallet is still setting up. Please try again shortly.');
      }
      // Neither the terms nor a batch go through without confirmed access.
      const denied = accessDenial();
      if (denied) throw new Error(denied);

      setPhase('signing');
      // Checked again here: Continue's check can be minutes old.
      if (await isEarlierBatchInFlight()) return { kind: 'unconfirmed', moved: false };
      track(TRACKING_EVENTS.STOCKS_TURN_ON_STARTED);

      // Read again at press time: the module list's pointers and the escrow can both have
      // moved since the first screen, and a stale one reverts the whole batch.
      const snapshot = await readFresh();
      const needsMove = stocksStatus(snapshot, hasAcceptedTerms) === 'needs-move';
      const pending = needsMove ? await readPendingCardPayments() : [];
      const found = stocksBlocker(snapshot, pending);
      if (found) {
        if (isCurrent(session)) {
          setBlocker(found);
          setPhase('blocked');
        }
        track(TRACKING_EVENTS.STOCKS_TURN_ON_BLOCKED, { reason: found.kind, stage: 'submit' });
        return null;
      }

      const transactions = buildStocksTurnOnTransactions(safeAddress, snapshot);
      // Nothing to move and no escrow: accepting the terms signs nothing.
      if (transactions.length === 0) return { kind: 'done', moved: false };

      // Asked again just before signing: the answer may have changed during the reads above.
      const deniedLate = accessDenial();
      if (deniedLate) throw new Error(deniedLate);

      const client = await safeAA(STOCKS_CORE_CHAIN, user.suborgId, user.signWith);

      // The batch is recorded before it can reach the bundler, not when the bundler answers: an
      // answer lost on the way back would otherwise leave no record of a batch that may land.
      const nonce = await getAccountNonce(publicClient(base.id), {
        address: safeAddress,
        entryPointAddress: entryPoint07Address,
      });
      const nonceKey = nonce.toString();
      let broadcasting = false;
      let accepted = false;

      try {
        const result = await executeTransactions(
          client,
          transactions,
          'Failed to turn on Stocks',
          STOCKS_CORE_CHAIN,
          // Accepted by the bundler: the passkey is done, and the rest is waiting for the block.
          () => {
            accepted = true;
            if (isCurrent(session)) setPhase('submitting');
          },
          async () => {
            broadcasting = true;
            setInFlight(safeAddress, { nonce: nonceKey, recordedAt: Date.now() });
          },
          nonce,
        );

        // A "cancelled" after the bundler took it is a receipt-wait error whose text matched the
        // passkey-cancel check: the operation may still land, so the record stays.
        if (result === USER_CANCELLED_TRANSACTION && accepted) {
          return { kind: 'unconfirmed', moved: needsMove };
        }

        // Landed, or never signed: either way its outcome is known.
        clearInFlight(safeAddress, nonceKey);

        if (result === USER_CANCELLED_TRANSACTION) {
          if (isCurrent(session)) setPhase('idle');
          track(TRACKING_EVENTS.STOCKS_TURN_ON_CANCELLED);
          return null;
        }

        return { kind: 'done', transactionHash: result.transactionHash, moved: needsMove };
      } catch (executeError) {
        // Known not to land: it failed before it was sent, the bundler or its simulation turned
        // it away, or it was included and reverted (atomic, so nothing changed). An ordinary
        // failure, and it can be tried again.
        if (
          !broadcasting ||
          executeError instanceof UserOperationRevertedError ||
          // A refusal is only proof of "can't land" before the bundler took it: after that, a
          // receipt-wait error can carry the same words while the operation is still pending.
          (!accepted &&
            (executeError instanceof UserCopyError || isUserOperationError(executeError)))
        ) {
          clearInFlight(safeAddress, nonceKey);
          throw executeError;
        }

        // Anything else: it may be in a block already, or still on its way. Only the chain can
        // say it landed; nothing short of that is a "nothing changed". The record stays, so no
        // second batch is sent until this nonce is used or the record expires.
        if (needsMove) {
          try {
            if (isV3Live(await readFresh())) {
              clearInFlight(safeAddress, nonceKey);
              return { kind: 'done', moved: true };
            }
          } catch {
            // Unreadable is unknown, not failed.
          }
        }
        return { kind: 'unconfirmed', moved: needsMove };
      }
    },
    onSuccess: (outcome, session) => {
      if (!outcome || !safeAddress) return;
      // Drop the pre-move answer about which Base core the Safe is on, rather than only marking it
      // stale: a later read that fails falls back to the cached answer, and a cached "v2" would
      // send a mode switch or repay to the core the Safe just left. Reset refetches it for the
      // screens that are open, and until it answers the core reads as unknown, so nothing acts.
      void queryClient.resetQueries({ queryKey: BASE_CORE_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: [STOCKS_CORE_QUERY_KEY] });

      if (outcome.kind === 'unconfirmed') {
        if (isCurrent(session)) setPhase('unconfirmed');
        track(TRACKING_EVENTS.STOCKS_TURN_ON_FAILED, { stage: 'confirm', moved: outcome.moved });
        return;
      }

      markAccepted(safeAddress, STOCKS_TERMS_VERSION);
      if (isCurrent(session)) setPhase('done');
      // The card now runs on another core: every card figure is stale.
      queryClient.invalidateQueries({ queryKey: ['cardDetails'] });
      queryClient.invalidateQueries({ queryKey: [CARD_SPEND_DEPLOYMENTS_QUERY_KEY] });
      track(TRACKING_EVENTS.STOCKS_TURN_ON_COMPLETED, {
        moved: outcome.moved,
        terms_version: STOCKS_TERMS_VERSION,
        transaction_hash: outcome.transactionHash,
      });
    },
    onError: (mutationError: Error, session) => {
      if (isCurrent(session)) {
        setPhase('failed');
        setError(mutationError.message);
      }
      track(TRACKING_EVENTS.STOCKS_TURN_ON_FAILED, {
        stage: 'submit',
        error: sanitizeTechnicalMessage(mutationError),
      });
    },
  });

  const reset = useCallback(() => {
    beginSession();
    setPhase('idle');
    setBlocker(null);
    setError(null);
  }, []);

  return {
    isConfigured,
    status,
    isLoading: isConfigured && !!safeAddress && query.isLoading,
    /**
     * A read of the two cores is in flight, so `status` may be a cached answer it is about to
     * replace: right after a move, the invalidated pre-move snapshot still reads `needs-move`.
     */
    isRefreshing: isConfigured && !!safeAddress && query.isFetching,
    /**
     * The latest read of the two cores failed. `status` may then be the snapshot it failed to
     * replace, so nothing should act on it unasked.
     */
    hasStatusError: isConfigured && !!safeAddress && query.isError,
    phase,
    blocker,
    error,
    check,
    turnOn: () => mutation.mutate(beginSession()),
    reset,
  };
};

export default useStocksTurnOn;
