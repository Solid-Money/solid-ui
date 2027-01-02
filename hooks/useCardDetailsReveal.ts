import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';

import { DUMMY_CARD_REVEAL, isDummyUserId } from '@/constants/dummyCard';
import { useWalletMessageSigner } from '@/hooks/useWalletMessageSigner';
import { revealCardDetailsComplete } from '@/lib/api';
import { getUserErrorMessage } from '@/lib/errors';
import { CardDetailsRevealResponse, CardProvider } from '@/lib/types';
import { useUserStore } from '@/store/useUserStore';

import type { WirexSdkRevealGrant } from '@/lib/wirexRevealSdk.types';

export interface UseCardDetailsRevealReturn {
  /** The values, when this app reads them (Rain, and Wirex without the SDK). */
  cardDetails: CardDetailsRevealResponse | null;
  /**
   * Set instead of `cardDetails` when Wirex's PCI SDK draws the values: the
   * credentials it runs with, and nothing of the card itself.
   */
  sdkGrant: WirexSdkRevealGrant | null;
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
 * - Wirex: the user signs a confirmation message with their wallet (a passkey
 *   prompt). Where Wirex's PCI SDK is rolled out, the SDK then fetches and
 *   draws the values itself and this hook only holds its credentials
 *   (`sdkGrant`); elsewhere the client reads them directly from Wirex with a
 *   short-lived user token.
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
  const [sdkGrant, setSdkGrant] = useState<WirexSdkRevealGrant | null>(null);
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
      const reveal = await revealCardDetailsComplete(provider ?? undefined, signMessage);
      // A late response after leaving the card must not restore its number. An
      // SDK grant is always dropped then: it would start drawing on a hidden card.
      if (id !== requestId.current && (discardStaleReveal || reveal.kind === 'sdk')) return;
      if (reveal.kind === 'sdk') {
        setCardDetails(null);
        setSdkGrant(reveal.grant);
      } else {
        setSdkGrant(null);
        setCardDetails(reveal.details);
      }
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
    setSdkGrant(null);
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
    sdkGrant: isDummyUser ? null : sdkGrant,
    isLoading: isDummyUser ? false : isMutationLoading,
    error: isDummyUser ? null : error,
    failure: isDummyUser ? null : mutationError,
    revealDetails,
    clearCardDetails,
  };
};
