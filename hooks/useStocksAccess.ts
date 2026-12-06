import { useQuery } from '@tanstack/react-query';

import useUser from '@/hooks/useUser';
import { getStocksAccess } from '@/lib/api';

export const STOCKS_ACCESS_QUERY_KEY = 'stocksAccess';

/** How long the gate is trusted before it is asked again. */
const STALE_MS = 5 * 60 * 1000;

/**
 * Whether this user may be offered Turn on Stocks: the consent sheet and the move to the v3
 * Base cash core.
 *
 * The server decides: while `STOCKS_COHORT_ONLY` stages it, only the internal team members
 * (`wirexTeamMembers`) tagged "Stocks" on the admin dashboard get it, so a tester is added
 * without a release.
 *
 * Fails closed, like `useDepositTokensAccess`: `false` until the request answers, and `false`
 * while the latest request has failed. Without access, stock taps behave as they did before the
 * flow existed.
 */
export const useStocksAccess = (): { isEnabled: boolean; isLoading: boolean } => {
  const { user } = useUser();

  const { data, isLoading, isError } = useQuery({
    queryKey: [STOCKS_ACCESS_QUERY_KEY, user?.userId],
    queryFn: getStocksAccess,
    // Nothing to ask without a signed-in user, and the request would 401.
    enabled: !!user?.userId,
    staleTime: STALE_MS,
    retry: 1,
  });

  return {
    isEnabled: !isError && data?.enabled === true,
    isLoading: !!user?.userId && isLoading,
  };
};

export default useStocksAccess;
