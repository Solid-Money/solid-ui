import { useQuery } from '@tanstack/react-query';

import { CAN_BUY_AI_API_CREDITS } from '@/lib/aiApiCredits';
import { fetchAiKeyOffer } from '@/lib/api/ai-key';

/** What can be bought, how, and what a new customer gets on top. */
export const useAiKeyOffer = () =>
  useQuery({
    queryKey: ['ai-key-offer'],
    queryFn: fetchAiKeyOffer,
    enabled: CAN_BUY_AI_API_CREDITS,
    staleTime: 60_000,
    retry: 1,
  });
