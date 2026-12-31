import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { createMyPrivacyRequest, getMyPrivacyRequests } from '@/lib/api';
import { PrivacyRequestType } from '@/lib/types';
import { withRefreshToken } from '@/lib/utils';
import { useUserStore } from '@/store/useUserStore';

export const privacyRequestsQueryKey = (userId?: string) =>
  ['privacyRequests', userId ?? null] as const;

interface SendRequest {
  type: PrivacyRequestType;
  /** The account the request was sent for; its result is written only there. */
  key: ReturnType<typeof privacyRequestsQueryKey>;
}

/**
 * The signed-in customer's requests for a copy of their data or its erasure,
 * and a way to send one. Sending only records the request; the team answers
 * it within the deadline. A response that arrives after an account switch is
 * kept for the account that sent it.
 */
export function usePrivacyRequests() {
  const queryClient = useQueryClient();
  const userId = useUserStore(state => state.users.find(user => user.selected)?.userId);
  const key = privacyRequestsQueryKey(userId);

  const query = useQuery({
    queryKey: key,
    queryFn: () => withRefreshToken(() => getMyPrivacyRequests()),
    staleTime: 60 * 1000,
    enabled: !!userId,
  });

  const mutation = useMutation({
    mutationFn: ({ type }: SendRequest) => withRefreshToken(() => createMyPrivacyRequest(type)),
    onSuccess: (saved, { key: sentFor }) => {
      queryClient.setQueryData(sentFor, saved);
    },
  });

  return {
    data: query.data,
    isLoading: query.isLoading,
    isError: query.isError,
    send: (type: PrivacyRequestType) => mutation.mutateAsync({ type, key }),
    isSending: mutation.isPending,
  };
}
