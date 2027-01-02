import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { getMarketingConsent, updateMarketingConsent } from '@/lib/api';
import { sendForAccount } from '@/lib/sendForAccount';
import { MarketingConsent } from '@/lib/types';
import { useUserStore } from '@/store/useUserStore';

/**
 * Per account, and per email address: adding an email (Settings → Email)
 * changes the key, so the choice is read again and the switch replaces
 * "Add an email address" without a manual refresh.
 */
export const marketingConsentQueryKey = (userId?: string, email?: string) =>
  ['marketingConsent', userId ?? null, email ?? null] as const;

type MarketingConsentKey = ReturnType<typeof marketingConsentQueryKey>;

interface SaveConsent {
  marketingConsent: boolean;
  /** The account the save started for; its result is written only there. */
  key: MarketingConsentKey;
}

/**
 * The signed-in user's marketing email choice, and a way to change it.
 *
 * The switch moves as soon as it is pressed and moves back if the server
 * refuses, so the screen never shows a choice that was not saved. A save is
 * sent only for the account that started it (never with another account's
 * token after a switch), and its result is written only to that account.
 */
export function useMarketingConsent() {
  const queryClient = useQueryClient();
  const userId = useUserStore(state => state.users.find(user => user.selected)?.userId);
  const email = useUserStore(state => state.users.find(user => user.selected)?.email);
  const key = marketingConsentQueryKey(userId, email);

  const query = useQuery({
    queryKey: key,
    queryFn: () => sendForAccount(userId, account => getMarketingConsent(account)),
    staleTime: 60 * 1000,
    enabled: !!userId,
  });

  const mutation = useMutation({
    mutationFn: ({ marketingConsent, key: savedFor }: SaveConsent) =>
      sendForAccount(savedFor[1], account => updateMarketingConsent(marketingConsent, account)),
    onMutate: async ({ marketingConsent, key: savedFor }: SaveConsent) => {
      await queryClient.cancelQueries({ queryKey: savedFor, exact: true });
      const previous = queryClient.getQueryData<MarketingConsent>(savedFor);
      if (previous) {
        queryClient.setQueryData<MarketingConsent>(savedFor, {
          ...previous,
          marketingConsent,
        });
      }
      return { previous };
    },
    onError: (_error, { key: savedFor }, context) => {
      if (context?.previous) {
        queryClient.setQueryData(savedFor, context.previous);
      }
    },
    onSuccess: async (saved, { key: savedFor }) => {
      // A read that started before the save must not land after it.
      await queryClient.cancelQueries({ queryKey: savedFor, exact: true });
      queryClient.setQueryData(savedFor, saved);
    },
  });

  return {
    consent: query.data,
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
    setConsent: (marketingConsent: boolean) => mutation.mutate({ marketingConsent, key }),
    isSaving: mutation.isPending,
    saveFailed: mutation.isError,
  };
}
