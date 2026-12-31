import { QueryClient } from '@tanstack/react-query';

import { currentCatalog } from '@/web/ai-landing/savings/prices';

import type { AiApiPublicPricing } from '@/lib/types/ai-api';

export type Snapshot = {
  checkedAt: number;
  pricing: AiApiPublicPricing;
  ranking: { model: string; display: string }[];
};

// Use the exact same prices before and after React starts. Mark prices stale on
// purpose so the usual live query runs immediately, including on a first visit.
export function priceClient(snapshot?: Snapshot) {
  const client = new QueryClient();
  if (snapshot && currentCatalog(snapshot.pricing)) {
    client.setQueryData(['ai-api-public-pricing'], snapshot.pricing, { updatedAt: 0 });
    if (snapshot.ranking.length) {
      client.setQueryData(['antseed-model-popularity'], snapshot.ranking, {
        updatedAt: snapshot.checkedAt,
      });
    }
  }
  return client;
}
