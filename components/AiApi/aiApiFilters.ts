import { modelMaker } from './modelBrand';

import type { AiApiModel } from '@/lib/types/ai-api';

export type AiApiFilters = { maker: string; seller: string };

export const EMPTY_AI_API_FILTERS: AiApiFilters = { maker: '', seller: '' };

export function filterAiApiModels(models: AiApiModel[], filters: AiApiFilters) {
  return models.filter(
    model =>
      (!filters.maker || modelMaker(model) === filters.maker) &&
      (!filters.seller || model.sellerName?.trim() === filters.seller),
  );
}

export function aiApiFilterOptions(models: AiApiModel[]) {
  const unique = (values: string[]) =>
    [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));

  return {
    maker: unique(models.map(modelMaker)),
    seller: unique(models.map(model => model.sellerName?.trim() ?? '')),
  };
}
