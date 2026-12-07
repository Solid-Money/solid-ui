import { type QueryClient, useQuery } from '@tanstack/react-query';
import { type Address } from 'viem';
import { base } from 'viem/chains';

import {
  BASE_V3_DEPLOYED,
  STOCKS_CORE_LENS_ADDRESS,
  STOCKS_CORE_MODULE_ADDRESS,
} from '@/constants/stocksCore';
import { useCardSpendDeployments } from '@/hooks/useEuroSpendEnablement';
import useUser from '@/hooks/useUser';
import { SolidCashModuleV3_ABI } from '@/lib/abis/SolidCashModuleV3';
import { type CardSpendDeployment } from '@/lib/types';
import { publicClient } from '@/lib/wagmi';

/**
 * Which Base cash core operates the cardholder's Safe: v2, where every card started, or v3, the
 * uncapped core a Safe moves to when its owner turns on Stocks.
 *
 * Asked of the chain, never assumed: a Safe registered on v3 is v3's whether or not its module is
 * enabled there (the lens reports `V3_INERT` then), exactly as `SolidSpendLensV3.cohortOf` decides.
 * Every card read and write on Base follows the answer: the module the credit position, repay,
 * unlock, mode switch and limit change go to, and the lens the credit position is read through.
 * v3 keeps every function v2 has, with the same signature, so the v2 ABI works on both.
 *
 * Under the Stocks core query key, so the move's own invalidation refreshes it the moment it lands.
 */
export const BASE_CORE_QUERY_KEY = ['stocksCore', 'baseCore'] as const;

/**
 * The v3 core and lens: the backend's addresses first, as for v2, then the build's env, then the
 * mainnet deployment. A build without the env still has to see that a Safe moved.
 */
export const baseV3Addresses = (
  deployment: Pick<CardSpendDeployment, 'moduleV3Address' | 'spendLensV3Address'> | undefined,
): { module: Address; lens: Address } => ({
  module: (deployment?.moduleV3Address ??
    STOCKS_CORE_MODULE_ADDRESS ??
    BASE_V3_DEPLOYED.module) as Address,
  lens: (deployment?.spendLensV3Address ??
    STOCKS_CORE_LENS_ADDRESS ??
    BASE_V3_DEPLOYED.lens) as Address,
});

/** Whether `safe` is registered on the v3 core at `module`. */
export const readRegisteredOnV3 = (module: Address, safe: Address): Promise<boolean> =>
  publicClient(base.id).readContract({
    address: module,
    abi: SolidCashModuleV3_ABI,
    functionName: 'isRegistered',
    args: [safe],
  });

/** One empty list, so a memo keyed on `v3SpendTokens` is not rebuilt on every render. */
const NO_TOKENS: readonly string[] = [];

const baseCoreQueryOptions = (module: Address | undefined, safe: Address | undefined) => ({
  queryKey: [...BASE_CORE_QUERY_KEY, module, safe],
  queryFn: () => readRegisteredOnV3(module!, safe!),
  enabled: !!module && !!safe,
  staleTime: 60_000,
});

/**
 * The Base core this Safe is on, for code outside React (a mode switch builds its batch there).
 * v2 when no v3 core is configured or the Safe is not registered on it. A read that fails with no
 * earlier answer throws: sending a write to the wrong core would revert, or worse, reach v2 for a
 * Safe that has left it.
 */
export const resolveBaseCore = async (
  queryClient: QueryClient,
  deployment: CardSpendDeployment | undefined,
  safe: Address | undefined,
): Promise<{ onV3: boolean; module?: Address; lens?: Address }> => {
  const v3 = baseV3Addresses(deployment);
  if (!safe) return { onV3: false };
  const options = baseCoreQueryOptions(v3.module, safe);
  let onV3: boolean;
  try {
    onV3 = await queryClient.fetchQuery(options);
  } catch (error) {
    const cached = queryClient.getQueryData<boolean>(options.queryKey);
    if (cached === undefined) throw error;
    onV3 = cached;
  }
  return onV3 ? { onV3, module: v3.module, lens: v3.lens } : { onV3: false };
};

/**
 * The Base core this cardholder's Safe is on. `onV3` is false while that is not known yet, so a
 * caller that must not guess (anything that reads a position or writes) waits on `isUnknown`: no
 * answer yet, or a first read that failed with none cached. Unknown is never v2. An answer already
 * read stays in force when a later refetch fails.
 *
 * `v3SpendTokens` is what only v3 spends (the stocks), served by the backend: added to the Base
 * spend list only for a Safe on v3, so a v2 card never lists a stock it cannot spend.
 */
export const useBaseCore = () => {
  const { user } = useUser();
  const { data } = useCardSpendDeployments();
  const deployment = data?.deployments.find(entry => entry.chainId === base.id);
  const v3 = baseV3Addresses(deployment);
  const safe = (deployment?.safeAddress ?? user?.safeAddress) as Address | undefined;
  const query = useQuery(baseCoreQueryOptions(v3.module, safe));
  const onV3 = query.data === true;

  return {
    onV3,
    /** Waiting on the answer: a Safe to ask about, and no answer yet. */
    isPending: !!safe && query.isPending,
    /** A Safe to ask about and no answer at all, still loading or failed: neither core is known. */
    isUnknown: !!safe && query.data === undefined,
    /** The read failed with no answer to fall back on. Retry with `refetch`. */
    isUnanswered: !!safe && query.isError && query.data === undefined,
    isError: query.isError,
    refetch: query.refetch,
    v3ModuleAddress: onV3 ? v3.module : undefined,
    v3LensAddress: onV3 ? v3.lens : undefined,
    v3SpendTokens: (onV3 && deployment?.v3SpendTokens) || NO_TOKENS,
  };
};
