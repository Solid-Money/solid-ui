import { useQuery } from '@tanstack/react-query';

import { useRewardsConfig } from '@/hooks/useRewards';
import { getHoldingFundsPointsMultiplier } from '@/lib/api';

/**
 * Points per $1 of savings per hour, as the backend sets it. Undefined until it is read: screens
 * show a dash rather than a guessed figure.
 */
export const useHoldingFundsPointsMultiplier = () => {
  const { data, isLoading, error } = useQuery({
    queryKey: ['holding-funds-points-multiplier'],
    queryFn: getHoldingFundsPointsMultiplier,
    staleTime: 1000 * 60 * 5, // 5 minutes
  });
  const { data: config } = useRewardsConfig();

  return {
    /** Season 1 points per $1 deposited per hour. */
    multiplier: data?.holdingFundsPointsMultiplier ?? config?.points.holdingFundsMultiplier,
    isLoading,
    error,
  };
};
