import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { getMarketingConsent, updateMarketingConsent } from '@/lib/api';
import { MarketingConsent } from '@/lib/types';
import { withRefreshToken } from '@/lib/utils';

export const MARKETING_CONSENT_QUERY_KEY = ['marketingConsent'] as const;

/**
 * The signed-in user's marketing email choice, and a way to change it.
 *
 * The switch moves as soon as it is pressed and moves back if the server
 * refuses, so the screen never shows a choice that was not saved.
 */
export function useMarketingConsent() {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: MARKETING_CONSENT_QUERY_KEY,
    queryFn: () => withRefreshToken(() => getMarketingConsent()),
    staleTime: 60 * 1000,
  });

  const mutation = useMutation({
    mutationFn: (marketingConsent: boolean) =>
      withRefreshToken(() => updateMarketingConsent(marketingConsent)),
    onMutate: async (marketingConsent: boolean) => {
      await queryClient.cancelQueries({ queryKey: MARKETING_CONSENT_QUERY_KEY });
      const previous = queryClient.getQueryData<MarketingConsent>(MARKETING_CONSENT_QUERY_KEY);
      if (previous) {
        queryClient.setQueryData<MarketingConsent>(MARKETING_CONSENT_QUERY_KEY, {
          ...previous,
          marketingConsent,
        });
      }
      return { previous };
    },
    onError: (_error, _consent, context) => {
      if (context?.previous) {
        queryClient.setQueryData(MARKETING_CONSENT_QUERY_KEY, context.previous);
      }
    },
    onSuccess: saved => {
      queryClient.setQueryData(MARKETING_CONSENT_QUERY_KEY, saved);
    },
  });

  return {
    consent: query.data,
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
    setConsent: mutation.mutate,
    isSaving: mutation.isPending,
    saveFailed: mutation.isError,
  };
}
