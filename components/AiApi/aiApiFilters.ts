import { modelMaker } from './modelBrand';

import type { AiApiModel, AiApiModelCapability } from '@/lib/types/ai-api';

export type AiApiFilters = { maker: string; capabilities: AiApiModelCapability[] };

export const EMPTY_AI_API_FILTERS: AiApiFilters = { maker: '', capabilities: [] };

export const AI_API_CAPABILITY_LABELS = [
  ['chat', 'Chat'],
  ['coding', 'Coding'],
  ['reasoning', 'Reasoning'],
  ['vision', 'Vision'],
  ['image', 'Image'],
  ['image-video', 'Video'],
  ['audio', 'Audio'],
  ['decision', 'Decision'],
  ['tools', 'Tools'],
  ['long-context', 'Long context'],
  ['web', 'Web research'],
  ['translation', 'Translation'],
] as const satisfies readonly (readonly [AiApiModelCapability, string])[];

export function filterAiApiModels(models: AiApiModel[], filters: AiApiFilters) {
  return models.filter(
    model =>
      (!filters.maker || modelMaker(model) === filters.maker) &&
      filters.capabilities.every(capability => model.capabilities?.includes(capability)),
  );
}

export function countAiApiLabs(models: AiApiModel[]) {
  const counts = new Map<string, number>();
  for (const model of models) {
    const lab = modelMaker(model);
    if (lab) counts.set(lab, (counts.get(lab) ?? 0) + 1);
  }
  return [...counts]
    .map(([lab, count]) => ({ lab, count }))
    .sort((a, b) => b.count - a.count || a.lab.localeCompare(b.lab));
}
