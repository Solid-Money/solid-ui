import { useCallback } from 'react';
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

/** The account selected right now, read outside React. */
const selectedUserIdNow = () => useUserStore.getState().users.find(user => user.selected)?.userId;

/** The user switched accounts while their company details were being sent. */
export class BusinessPreorderAccountChangedError extends Error {
  constructor() {
    super('The account changed before the details were sent');
    this.name = 'BusinessPreorderAccountChangedError';
  }
}

type SaveForAccount = SaveBusinessPreorderDetails & { account: string | undefined };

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

/**
 * Save the company details, as a draft or sent.
 *
 * The account selected when the user saves is bound to the request, and every
 * attempt (including the retry after a token refresh) is sent only while it is
 * still the selected one: the request carries the selected account's token at
 * the moment it goes out, and must not save these details to another account.
 */
export const useSaveBusinessPreorderDetails = () => {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: ({ account, ...details }: SaveForAccount) =>
      withRefreshToken(() =>
        account && selectedUserIdNow() === account
          ? saveBusinessPreorderDetails(details)
          : Promise.reject(new BusinessPreorderAccountChangedError()),
      ),
    onSuccess: (preorder, { account }) => {
      queryClient.setQueryData<MyBusinessPreorder>(myBusinessPreorderQueryKey(account), current => {
        if (!current) return current;
        // A draft answered after the details were sent must not show them as unsent.
        if (current.preorder?.detailsSubmittedAt && !preorder.detailsSubmittedAt) return current;
        return { ...current, preorder };
      });
    },
  });
  const { mutateAsync } = mutation;
  const save = useCallback(
    (details: SaveBusinessPreorderDetails) =>
      mutateAsync({ ...details, account: selectedUserIdNow() }),
    [mutateAsync],
  );
  return { ...mutation, mutateAsync: save };
};
