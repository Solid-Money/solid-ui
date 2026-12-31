import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';

import { orderByAntseedPopularity } from './aiApiPage';

import type { AiApiModel } from '@/lib/types/ai-api';

const ANTS_MODEL_RANKING =
  'https://antseedstats.com/api/v1/models?view=organic&sort=tokens&limit=250';

export async function fetchAntseedRanking(signal: AbortSignal) {
  const response = await fetch(ANTS_MODEL_RANKING, {
    signal,
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  });
  if (!response.ok) throw new Error('Antseed model ranking is unavailable');
  const body = (await response.json()) as {
    data?: { models?: { model?: string; display?: string; usage?: { tokens?: number } }[] };
  };
  const rows = body?.data?.models;
  if (!Array.isArray(rows)) return [];
  return rows.flatMap(row =>
    typeof row?.model === 'string' &&
    typeof row.display === 'string' &&
    Number(row.usage?.tokens) > 0
      ? [{ model: row.model, display: row.display }]
      : [],
  );
}

/** Public ranking data. Prices and availability always come from the Solid catalog. */
export function useAntseedPopularModels(models: AiApiModel[], enabled = true) {
  const { data: ranking } = useQuery({
    queryKey: ['antseed-model-popularity'],
    enabled: enabled && models.length > 0,
    staleTime: 15 * 60 * 1000,
    retry: false,
    queryFn: ({ signal }) => fetchAntseedRanking(signal),
  });

  return useMemo(
    () => (ranking ? orderByAntseedPopularity(models, ranking) : models),
    [models, ranking],
  );
}
