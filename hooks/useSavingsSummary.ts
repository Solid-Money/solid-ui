import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { fetchSavingsSummary } from '@/lib/api';
import { isInterestReliable } from '@/lib/savingsSummary';
import { SavingsSummaryResponse } from '@/lib/types';

/**
 * The backend's savings summary for one vault. One it could not work out in full counts as a
 * failed read: the last good summary stays, and the poll tries again.
 */
export function useSavingsSummary(vault: string = 'USDC', enabled: boolean = true) {
  return useQuery<SavingsSummaryResponse>({
    queryKey: ['savings-summary', vault],
    queryFn: async () => {
      const summary = await fetchSavingsSummary(vault);
      if (!isInterestReliable(summary)) throw new Error(`Incomplete ${vault} savings summary`);
      return summary;
    },
    enabled,
    staleTime: 30_000,
    refetchInterval: 30_000,
    placeholderData: keepPreviousData,
  });
}
