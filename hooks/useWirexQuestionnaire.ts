import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { CARD_STATUS_QUERY_KEY } from '@/hooks/useCardStatus';
import { getWirexQuestionnaire, submitWirexQuestionnaire } from '@/lib/api';
import { UserCopyError } from '@/lib/errors';
import { withRefreshToken } from '@/lib/utils';
import { useUserStore } from '@/store/useUserStore';

export const WIREX_QUESTIONNAIRE_QUERY_KEY = 'wirexQuestionnaire';

const selectedUserId = () => useUserStore.getState().users.find(user => user.selected)?.userId;

/**
 * Wirex's KYC questionnaire for the signed-in user. `null` when they are not
 * asked. Not refetched on focus: a refetch mid-answer would not lose the
 * answers (they live in the screen), but there is nothing new to read.
 */
export const useWirexQuestionnaire = () => {
  const userId = useUserStore(state => state.users.find(user => user.selected)?.userId);
  return useQuery({
    queryKey: [WIREX_QUESTIONNAIRE_QUERY_KEY, userId],
    queryFn: () => withRefreshToken(() => getWirexQuestionnaire()),
    enabled: !!userId,
    retry: false,
    refetchOnWindowFocus: false,
  });
};

/**
 * Send the answers; the card status then drops or updates its notice.
 *
 * The answers belong to the account that was selected when they were sent.
 * The token is read only when the request starts, after any refresh, so each
 * attempt first checks that the same account is still selected: answers are
 * never sent with another account's token.
 */
export const useSubmitWirexQuestionnaire = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: Parameters<typeof submitWirexQuestionnaire>[0]) => {
      const userId = selectedUserId();
      return withRefreshToken(() => {
        if (!userId || selectedUserId() !== userId) {
          return Promise.reject(
            new UserCopyError(
              'You switched accounts, so these answers were not sent. Open the questions again to answer for this account.',
            ),
          );
        }
        return submitWirexQuestionnaire(body);
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [CARD_STATUS_QUERY_KEY] });
      void queryClient.invalidateQueries({ queryKey: [WIREX_QUESTIONNAIRE_QUERY_KEY] });
    },
  });
};
