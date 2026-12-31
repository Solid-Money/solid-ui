import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { createMyPrivacyRequest, getMyPrivacyRequests } from '@/lib/api';
import { MyPrivacyRequests, PrivacyRequestType } from '@/lib/types';
import { withRefreshToken } from '@/lib/utils';

export const PRIVACY_REQUESTS_QUERY_KEY = ['privacyRequests'] as const;

/**
 * The signed-in customer's requests for a copy of their data or its erasure,
 * and a way to send one. Sending only records the request; the team answers
 * it within the deadline.
 */
export function usePrivacyRequests() {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: PRIVACY_REQUESTS_QUERY_KEY,
    queryFn: () => withRefreshToken(() => getMyPrivacyRequests()),
    staleTime: 60 * 1000,
  });

  const mutation = useMutation({
    mutationFn: (type: PrivacyRequestType) => withRefreshToken(() => createMyPrivacyRequest(type)),
    onSuccess: (saved: MyPrivacyRequests) => {
      queryClient.setQueryData(PRIVACY_REQUESTS_QUERY_KEY, saved);
    },
  });

  return {
    data: query.data,
    isLoading: query.isLoading,
    isError: query.isError,
    send: mutation.mutateAsync,
    isSending: mutation.isPending,
  };
}
