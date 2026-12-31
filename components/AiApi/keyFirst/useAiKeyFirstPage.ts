import { useQuery } from '@tanstack/react-query';

import { CAN_BUY_AI_API_CREDITS } from '@/lib/aiApiCredits';
import { aiApiBaseUrl, aiApiSetupModel, fetchAiApiPricing } from '@/lib/api/ai-api';
import { type AiKeyPayMethods, fetchAiKeyOffer } from '@/lib/api/ai-key';

/** What both pages of `/ai-api-3` read: the prices, and what can be bought. */
export const useAiKeyFirstPage = () => {
  const pricing = useQuery({
    queryKey: ['ai-api-public-pricing'],
    queryFn: fetchAiApiPricing,
    enabled: CAN_BUY_AI_API_CREDITS,
    staleTime: 60_000,
    refetchInterval: 60_000,
    retry: 1,
  });
  const offer = useQuery({
    queryKey: ['ai-key-offer'],
    queryFn: fetchAiKeyOffer,
    enabled: CAN_BUY_AI_API_CREDITS,
    staleTime: 60_000,
    retry: 1,
  });
  const { data } = pricing;
  // One that doesn't say takes cards only.
  const methods: AiKeyPayMethods = offer.data?.methods ?? {
    card: !!offer.data?.available,
    crypto: false,
    cashApp: false,
  };
  const canBuy = methods.card || methods.crypto || methods.cashApp;
  return {
    data,
    offer: offer.data,
    isLoading: pricing.isLoading || offer.isLoading,
    failed: !data || !offer.data,
    canBuy,
    methods,
    optionsUsd: canBuy && Array.isArray(offer.data?.optionsUsd) ? offer.data.optionsUsd : [],
    retry: () => {
      void pricing.refetch();
      void offer.refetch();
    },
    // Credits earn no cashback, so the page is given none to show.
    terms: data ? { ...data, cashbackTier: '', cashbackRate: 0, cashbackMonthlyCapUsd: 0 } : null,
    setup: {
      baseUrl: aiApiBaseUrl(data),
      model: aiApiSetupModel(data ? { defaultModel: null, models: data.models } : null),
      models: data?.models ?? [],
    },
  };
};
