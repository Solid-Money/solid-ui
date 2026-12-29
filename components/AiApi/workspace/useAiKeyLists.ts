import { useQuery } from '@tanstack/react-query';

import { canRetryAiKey, fetchAiKeyPayments, fetchAiKeys } from '@/lib/api/ai-key';

// Under the overview's key, so what clears one on signing out clears these too.
const options = {
  staleTime: 15_000,
  gcTime: 60_000,
  retry: (count: number, error: unknown) => count < 2 && canRetryAiKey(error),
};

export const aiKeysQuery = (secret: string) => ['ai-key-overview', secret, 'keys'];

export const useAiKeys = (secret: string) =>
  useQuery({ ...options, queryKey: aiKeysQuery(secret), queryFn: () => fetchAiKeys(secret) });

/** `purchasedUsd` is part of the name: a payment landing asks for the list again. */
export const useAiKeyPayments = (secret: string, purchasedUsd: number) =>
  useQuery({
    ...options,
    queryKey: ['ai-key-overview', secret, 'payments', purchasedUsd],
    queryFn: () => fetchAiKeyPayments(secret),
  });
