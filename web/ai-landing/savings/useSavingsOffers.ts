import { useEffect, useReducer } from 'react';

import { useAntseedPopularModels } from '@/components/AiApi/useAntseedPopularModels';

import { comparisons, currentCatalog, MAX_CATALOG_AGE_MS } from './prices';

import type { AiApiPublicPricing } from '@/lib/types/ai-api';

export function useSavingsOffers(data?: AiApiPublicPricing) {
  const [, refresh] = useReducer((tick: number) => tick + 1, 0);
  const catalog = currentCatalog(data);
  const updatedAt = catalog?.updatedAt;

  // Identical responses need not re-render the page. Expire the snapshot even
  // if a poll returns the same data or the network goes offline.
  useEffect(() => {
    if (!updatedAt) return;
    const expires = Date.parse(updatedAt) + MAX_CATALOG_AGE_MS + 1;
    const timer = setTimeout(refresh, Math.max(0, expires - Date.now()));
    return () => clearTimeout(timer);
  }, [updatedAt]);

  const ranked = useAntseedPopularModels(catalog?.models ?? []);
  const { featured } = comparisons(catalog && { ...catalog, models: ranked });
  return { featured, ranked, updatedAt };
}
