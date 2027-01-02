import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { createMyPrivacyRequest, getMyPrivacyRequests } from '@/lib/api';
import { sendForAccount } from '@/lib/sendForAccount';
import { PrivacyRequestType } from '@/lib/types';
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
 * it within the deadline. Reads and requests go out only for the account they
 * were made for (never with another account's token after a switch), and a
 * response is kept for that account.
 */
export function usePrivacyRequests() {
  const queryClient = useQueryClient();
  const userId = useUserStore(state => state.users.find(user => user.selected)?.userId);
  const key = privacyRequestsQueryKey(userId);

  const query = useQuery({
    queryKey: key,
    queryFn: () => sendForAccount(userId, account => getMyPrivacyRequests(account)),
    staleTime: 60 * 1000,
    enabled: !!userId,
  });

  const mutation = useMutation({
    mutationFn: ({ type, key: sentFor }: SendRequest) =>
      sendForAccount(sentFor[1], account => createMyPrivacyRequest(type, account)),
    onSuccess: async (saved, { key: sentFor }) => {
      // A list read that started before the request must not land after it.
      await queryClient.cancelQueries({ queryKey: sentFor, exact: true });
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
