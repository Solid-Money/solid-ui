import { useQuery } from '@tanstack/react-query';

import { getHoldingFundsPointsMultiplier } from '@/lib/api';

export const useHoldingFundsPointsMultiplier = () => {
  const { data, isLoading, error } = useQuery({
    queryKey: ['holding-funds-points-multiplier'],
    queryFn: getHoldingFundsPointsMultiplier,
    staleTime: 1000 * 60 * 5, // 5 minutes
  });

  return {
    /** Season 1 points per $1 deposited per hour; undefined until the backend answers. */
    multiplier: data?.holdingFundsPointsMultiplier,
    isLoading,
    error,
  };
};
