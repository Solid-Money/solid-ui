import { minimumUnitPrice } from '@/components/AiApi/aiApiPage';

import type { AiApiModel } from '@/lib/types/ai-api';

export const types = ['text', 'image', 'video', 'audio', 'decision'] as const;
export type Kind = (typeof types)[number];
export type Media = Exclude<Kind, 'text' | 'decision'>;

export function groupModels(models: AiApiModel[]) {
  const groups: Record<Kind, AiApiModel[]> = {
    text: [],
    image: [],
    video: [],
    audio: [],
    decision: [],
  };
  for (const model of models) groups[model.serviceKind ?? 'text'].push(model);
  return groups;
}

export const mediaUnits = {
  image: {
    unit: 'output_images',
    per: 'image',
    label: 'Images per month',
    description: 'Choose how many images you generate each month to estimate your cost on Solid.',
  },
  video: {
    unit: 'video_seconds',
    per: 'second',
    label: 'Video seconds per month',
    description: 'Choose how many seconds of video you generate to estimate your monthly cost.',
  },
  audio: {
    unit: 'input_characters',
    per: '1M characters',
    label: 'Characters per month',
    description: 'Choose how much text you turn into speech to estimate your monthly cost.',
  },
} as const;

// An unconditional rate is the base. Matched rates are additions, not alternatives
// to that base. Never estimate a per-generation rate as a per-second charge.
export function mediaRate(kind: Media, model: AiApiModel) {
  const rates = model.unitPrices;
  if (model.serviceKind !== kind || !rates?.length) return;
  const quote = minimumUnitPrice(rates);
  if (!quote || quote.unit !== mediaUnits[kind].unit || !Number.isFinite(quote.minimum)) return;
  const { minimum, variable } = quote;
  return { price: minimum * (kind === 'audio' ? 1_000_000 : 1), variable };
}

export function hasFirstTopUpBonus(
  offer:
    | {
        available: boolean;
        optionsUsd: number[];
        firstTopUpBonus?: { bonusUsd: number; minimumUsd: number } | null;
      }
    | undefined,
) {
  return (
    !!offer?.available &&
    offer.firstTopUpBonus?.bonusUsd === 5 &&
    offer.firstTopUpBonus.minimumUsd === 25 &&
    offer.optionsUsd?.includes(25)
  );
}
