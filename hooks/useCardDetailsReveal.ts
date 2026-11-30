import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';

import { DUMMY_CARD_REVEAL, isDummyUserId } from '@/constants/dummyCard';
import { useWalletMessageSigner } from '@/hooks/useWalletMessageSigner';
import { revealCardDetailsComplete } from '@/lib/api';
import { getUserErrorMessage } from '@/lib/errors';
import { CardDetailsRevealResponse, CardProvider } from '@/lib/types';
import { useUserStore } from '@/store/useUserStore';

export interface UseCardDetailsRevealReturn {
  cardDetails: CardDetailsRevealResponse | null;
  isLoading: boolean;
  /** User copy for the failure; never the raw message. */
  error: string | null;
  /** The thrown value behind `error`, for reporting. */
  failure: unknown;
  revealDetails: () => Promise<void>;
  clearCardDetails: () => void;
}

/**
 * Hook for safely revealing card details.
 *
 * Neither issuer lets a plaintext card number pass through our backend:
 * - Rain: the backend fetches encrypted secrets and this client decrypts them.
 * - Wirex: the client calls Wirex directly with a short-lived user token, after
 *   the user signs a confirmation message with their wallet (a passkey prompt).
 *
 * Important: The revealed card details should NOT be stored persistently
 * and must be cleared from memory after use to comply with PCI DSS.
 */
export const useCardDetailsReveal = (
  provider?: CardProvider | null,
  discardStaleReveal = false,
): UseCardDetailsRevealReturn => {
  const selectedUserId = useUserStore(state => state.users.find(user => user.selected)?.userId);
  const isDummyUser = isDummyUserId(selectedUserId);
  // Store card details in local state (not in React Query cache for PCI compliance)
  const [cardDetails, setCardDetails] = useState<CardDetailsRevealResponse | null>(null);
  const requestId = useRef(0);
  // Wirex requires a signature from the card's own wallet before it releases the
  // PAN; Rain ignores this.
  const { signMessage } = useWalletMessageSigner();

  const {
    mutateAsync,
    isPending: isMutationLoading,
    error: mutationError,
    reset,
  } = useMutation({
    mutationFn: async (id: number) => {
      const details = await revealCardDetailsComplete(provider ?? undefined, signMessage);
      // A late response after leaving the card must not restore its number.
      if (!discardStaleReveal || id === requestId.current) setCardDetails(details);
    },
    onError: err => {
      console.error('Card details reveal error:', err);
    },
    // Don't retry on failure - user should explicitly retry
    retry: false,
  });

  const revealDetails = useCallback(async () => {
    if (isDummyUser) {
      setCardDetails(DUMMY_CARD_REVEAL);
      return;
    }
    await mutateAsync(++requestId.current);
  }, [isDummyUser, mutateAsync]);

  const clearCardDetails = useCallback(() => {
    requestId.current += 1;
    setCardDetails(null);
    reset(); // Clear mutation error state as well
  }, [reset]);

  useEffect(() => {
    if (!discardStaleReveal) return;
    clearCardDetails();
    return () => {
      requestId.current += 1;
    };
  }, [selectedUserId, provider, clearCardDetails, discardStaleReveal]);

  // User copy, never the raw message; `failure` keeps the thrown value for reporting.
  const error = mutationError
    ? getUserErrorMessage(mutationError, { action: 'card_reveal' }) || null
    : null;

  return {
    cardDetails,
    isLoading: isDummyUser ? false : isMutationLoading,
    error: isDummyUser ? null : error,
    failure: isDummyUser ? null : mutationError,
    revealDetails,
    clearCardDetails,
  };
};
