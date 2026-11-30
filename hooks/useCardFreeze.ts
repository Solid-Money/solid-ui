import { Alert, Platform } from 'react-native';
import Toast from 'react-native-toast-message';
import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';

import { CARD_FROZEN_BY_SOLID_MESSAGE } from '@/constants/errors';
import { cardDetailsQueryOptions } from '@/hooks/cardDetailsQueryOptions';
import { cardStatusQueryOptions } from '@/hooks/useCardStatus';
import { freezeCard, unfreezeCard } from '@/lib/api';
import { CardDetailsResponseDto, CardStatus, FreezeInitiator } from '@/lib/types';
import { withRefreshToken } from '@/lib/utils';
import { canToggleCardFreeze, isCardFrozenBySolidError } from '@/lib/utils/cardHelpers';
import { selectSelectedUser, useUserStore } from '@/store/useUserStore';

export const useCardFreeze = (cardDetails: CardDetailsResponseDto | undefined) => {
  const userId = useUserStore(state => selectSelectedUser(state)?.userId);
  const queryClient = useQueryClient();
  const mutationKey = ['cardFreeze', userId];
  const mutationFilter = { mutationKey, exact: true };
  const isFreezing = useIsMutating(mutationFilter) > 0;
  const isCardFrozen = cardDetails?.status === CardStatus.FROZEN;
  const canToggleFreeze =
    !!userId &&
    (cardDetails?.status === CardStatus.ACTIVE || isCardFrozen) &&
    canToggleCardFreeze(cardDetails);
  const detailsKey = cardDetailsQueryOptions(userId).queryKey;
  const isCurrentAccount = () => selectSelectedUser(useUserStore.getState())?.userId === userId;
  const refreshCard = () => {
    const refetchType = isCurrentAccount() ? 'active' : 'none';
    return Promise.all([
      queryClient.invalidateQueries({ queryKey: detailsKey, exact: true, refetchType }),
      queryClient.invalidateQueries({
        queryKey: cardStatusQueryOptions(userId).queryKey,
        exact: true,
        refetchType,
      }),
    ]);
  };

  const { mutate } = useMutation({
    mutationKey,
    networkMode: 'always',
    retry: false,
    mutationFn: (unfreezing: boolean) =>
      withRefreshToken(() => {
        if (!isCurrentAccount()) throw new Error('The selected card account changed');
        return unfreezing ? unfreezeCard() : freezeCard();
      }),
    onSuccess: refreshCard,
    onError: async (error, unfreezing) => {
      const frozenBySolid = unfreezing && (await isCardFrozenBySolidError(error));
      if (frozenBySolid) {
        // The issuer refused the unfreeze. Drop the stale permission in both card surfaces
        // while the details refresh, including if that refresh fails.
        queryClient.setQueryData<CardDetailsResponseDto | null>(detailsKey, current =>
          current?.id === cardDetails?.id && current?.status === CardStatus.FROZEN
            ? {
                ...current,
                freezes:
                  current.freezes?.filter(
                    freeze => freeze.initiator !== FreezeInitiator.CUSTOMER,
                  ) ?? [],
              }
            : current,
        );
      }

      if (isCurrentAccount()) {
        const title = frozenBySolid ? 'Card frozen by Solid' : 'Error';
        const message = frozenBySolid
          ? CARD_FROZEN_BY_SOLID_MESSAGE
          : `Failed to ${unfreezing ? 'unfreeze' : 'freeze'} card. Please try again.`;
        if (Platform.OS === 'web') Toast.show({ type: 'error', text1: title, text2: message });
        else Alert.alert(title, message);
      }

      if (frozenBySolid) await refreshCard();
    },
  });

  const onFreezeToggle = () => {
    if (canToggleFreeze && !queryClient.isMutating(mutationFilter)) mutate(isCardFrozen);
  };

  return { isCardFrozen, canToggleFreeze, isFreezing, onFreezeToggle };
};
