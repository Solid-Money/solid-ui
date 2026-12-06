import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { CARD_STATUS_QUERY_KEY } from '@/hooks/useCardStatus';
import { getWirexQuestionnaire, submitWirexQuestionnaire } from '@/lib/api';
import { withRefreshToken } from '@/lib/utils';
import { useUserStore } from '@/store/useUserStore';

export const WIREX_QUESTIONNAIRE_QUERY_KEY = 'wirexQuestionnaire';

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

/** Send the answers; the card status then drops or updates its notice. */
export const useSubmitWirexQuestionnaire = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: Parameters<typeof submitWirexQuestionnaire>[0]) =>
      withRefreshToken(() => submitWirexQuestionnaire(body)),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [CARD_STATUS_QUERY_KEY] });
      void queryClient.invalidateQueries({ queryKey: [WIREX_QUESTIONNAIRE_QUERY_KEY] });
    },
  });
};
