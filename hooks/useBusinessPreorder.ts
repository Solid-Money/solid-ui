import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { minutesToMilliseconds, secondsToMilliseconds } from 'date-fns';

import {
  fetchBusinessPreorderOffer,
  fetchMyBusinessPreorder,
  saveBusinessPreorderDetails,
} from '@/lib/api/business-preorder';
import { withRefreshToken } from '@/lib/utils';
import { useUserStore } from '@/store/useUserStore';

import type {
  MyBusinessPreorder,
  SaveBusinessPreorderDetails,
} from '@/lib/types/business-preorder';

const BUSINESS_PREORDER = 'businessPreorder';

const useSelectedUserId = () =>
  useUserStore(state => state.users.find(user => user.selected)?.userId);

export const myBusinessPreorderQueryKey = (userId?: string) =>
  [BUSINESS_PREORDER, 'me', userId] as const;

/** The public offer: price, discount and launch. No sign-in needed. */
export const useBusinessPreorderOffer = (enabled = true) =>
  useQuery({
    queryKey: [BUSINESS_PREORDER, 'offer'],
    queryFn: fetchBusinessPreorderOffer,
    staleTime: minutesToMilliseconds(1),
    retry: 1,
    enabled,
  });

/**
 * This user's view of the offer, and their pre-order. Keyed by user id: the
 * endpoint reads the account from the token, so accounts must not share it.
 */
export const useMyBusinessPreorder = (enabled = true) => {
  const userId = useSelectedUserId();
  return useQuery({
    queryKey: myBusinessPreorderQueryKey(userId),
    queryFn: () => withRefreshToken(fetchMyBusinessPreorder),
    staleTime: secondsToMilliseconds(30),
    enabled: Boolean(userId) && enabled,
  });
};

/** Save the company details, as a draft or sent. */
export const useSaveBusinessPreorderDetails = () => {
  const queryClient = useQueryClient();
  const userId = useSelectedUserId();
  return useMutation({
    mutationFn: (details: SaveBusinessPreorderDetails) =>
      withRefreshToken(() => saveBusinessPreorderDetails(details)),
    onSuccess: preorder => {
      queryClient.setQueryData<MyBusinessPreorder>(myBusinessPreorderQueryKey(userId), current =>
        current ? { ...current, preorder } : current,
      );
    },
  });
};
