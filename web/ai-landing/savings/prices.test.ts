import {
  catalogComparison,
  compare,
  comparisons,
  currentCatalog,
  differenceLabel,
  monthly,
  percentLabel,
} from './prices';

import type { AiApiModel, AiApiPublicPricing } from '@/lib/types/ai-api';

const model: AiApiModel = {
  id: 'glm-5.3-flash',
  name: 'GLM 5.3 Flash',
  provider: null,
  logoUrl: null,
  inputUsdPerMTok: 0.0233,
  outputUsdPerMTok: 0.0577,
  openRouterInputUsdPerMTok: 0.075,
  openRouterOutputUsdPerMTok: 0.25,
  officialInputUsdPerMTok: null,
  officialOutputUsdPerMTok: null,
};
const updatedAt = '2026-12-30T11:00:00Z';
const now = Date.parse(updatedAt);
const catalog: AiApiPublicPricing = {
  available: true,
  updatedAt,
  models: [model],
  baseUrl: null,
  cashbackTiers: [],
  cashbackSettlementDays: 0,
};

it('uses the full four-to-one ratio for money and rounds only the displayed percentage', () => {
  const quote = comparisons(catalog, now).featured[0];
  expect(differenceLabel(quote.percent)).toBe('73% less');
  expect(monthly(quote, 100)).toEqual({ cost: 27.44, difference: 72.56 });
  expect(monthly(quote, 1000)).toEqual({ cost: 274.36, difference: 725.64 });
  expect(monthly(quote, 10000)).toEqual({ cost: 2743.64, difference: 7256.36 });
});

it('shows higher costs and includes each model only once', () => {
  const other = {
    ...model,
    id: 'glm-5.3',
    name: 'GLM 5.3',
    inputUsdPerMTok: 0.6678,
    outputUsdPerMTok: 2.2674,
    openRouterInputUsdPerMTok: 0.0774,
    openRouterOutputUsdPerMTok: 1.554,
  };
  const { featured, extra } = comparisons({ ...catalog, models: [other, model] }, now);
  expect(featured.map(q => q.model.id)).toEqual([model.id]);
  expect(extra.map(q => q.model.id)).toEqual([other.id]);
  expect(differenceLabel(extra[0].percent)).toBe('165% more');
  expect(monthly(extra[0], 1000)).toEqual({ cost: 2650.03, difference: -1650.03 });
  expect(comparisons({ ...catalog, models: [other] }, now).extra).toEqual([]);
});

it('keeps the dated DeepSeek release separate from the standard edition', () => {
  const standard = {
    ...model,
    id: 'deepseek-v4.1-flash',
    inputUsdPerMTok: 0.052,
    outputUsdPerMTok: 0.208,
    openRouterInputUsdPerMTok: 0.05,
    openRouterOutputUsdPerMTok: 0.24,
  };
  const dated = {
    ...model,
    id: 'deepseek/deepseek-v4.1-flash-1214',
    name: 'DeepSeek V4.1 Flash 1214',
    inputUsdPerMTok: 0.075,
    outputUsdPerMTok: 0.3,
    openRouterInputUsdPerMTok: 0.15,
    openRouterOutputUsdPerMTok: 0.6,
  };
  const { featured, extra } = comparisons({ ...catalog, models: [standard, dated] }, now);
  expect(featured[0].model).toBe(dated);
  expect(differenceLabel(featured[0].percent)).toBe('50% less');
  expect(differenceLabel(extra[0].percent)).toBe('5% less');
  expect(comparisons({ ...catalog, models: [standard] }, now).featured).toEqual(extra);
});

it('skips missing, stale, unavailable or incomparable offers', () => {
  for (const data of [
    undefined,
    { ...catalog, updatedAt: undefined },
    { ...catalog, available: false },
    { ...catalog, updatedAt: '2026-12-29T09:00:00Z' },
  ]) {
    expect(currentCatalog(data, now)).toBeUndefined();
    expect(comparisons(data, now)).toEqual({ featured: [], extra: [] });
  }
  for (const fields of [
    { free: true },
    { openRouterMinPromptTokens: 500 },
    { openRouterInputUsdPerMTok: NaN },
    { openRouterOutputUsdPerMTok: undefined },
    { outputUsdPerMTok: 0 },
    { serviceKind: 'video' as const },
  ]) {
    expect(compare('GLM', { ...model, ...fields })).toBeUndefined();
  }
});

it('accepts new releases in ranking order and drops offers that disappeared', () => {
  const newer = { ...model, id: 'publisher/glm-6.2', name: 'GLM 6.2' };
  const unrelated = { ...model, id: 'publisher/not-glm' };
  const { featured, extra } = comparisons(
    { ...catalog, models: [unrelated, newer, model, newer] },
    now,
  );
  expect(featured.map(quote => quote.model)).toEqual([newer]);
  expect(extra.map(quote => quote.model)).toEqual([model]);
  expect(comparisons(catalog, now).featured.map(quote => quote.model)).toEqual([model]);
  expect(comparisons({ ...catalog, models: [] }, now)).toEqual({ featured: [], extra: [] });
});

it('keeps models outside the savings calculator available in the live catalog', () => {
  const models = [
    { ...model, id: 'other-provider/other-model' },
    { ...model, id: 'glm-demo', free: true },
    { ...model, id: 'media/video', serviceKind: 'video' as const },
    { ...model, id: 'qwen-latest', openRouterOutputUsdPerMTok: undefined },
  ];
  const data = { ...catalog, models };
  expect(currentCatalog(data, now)?.models).toEqual(models);
  expect(comparisons(data, now)).toEqual({ featured: [], extra: [] });
});

it('shares token estimates with the dialog and names the provider used for each row', () => {
  const quote = compare('GLM', model)!;
  expect(catalogComparison(model)).toEqual({
    ratio: quote.ratio,
    percent: quote.percent,
    source: 'OpenRouter',
  });
  const venice = {
    ...model,
    id: 'other/test',
    openRouterInputUsdPerMTok: undefined,
    openRouterOutputUsdPerMTok: undefined,
    veniceInputUsdPerMTok: 0.01,
    veniceOutputUsdPerMTok: 0.06,
  };
  expect(catalogComparison(venice)?.source).toBe('Venice');
  expect(monthly(catalogComparison(venice)!, 100)).toEqual({ cost: 150.9, difference: -50.9 });
  expect(compare('GLM', venice)).toBeUndefined();
  expect(catalogComparison({ ...model, free: true })).toBeUndefined();
  expect(catalogComparison({ ...model, openRouterMinPromptTokens: 1234 })).toBeUndefined();
  expect(catalogComparison({ ...model, openRouterOutputUsdPerMTok: undefined })).toBeUndefined();
});

it('compares media only with a matching live unit and does not round a paid price to 100% off', () => {
  const image: AiApiModel = {
    ...model,
    serviceKind: 'image',
    unitPrices: [{ unit: 'output_images', priceUsd: 0.02 }],
    veniceUnitPrice: { unit: 'output_images', priceUsd: 0.04 },
  };
  expect(catalogComparison(image)).toEqual({ source: 'Venice', ratio: 0.5, percent: 50 });
  expect(
    catalogComparison({ ...image, veniceUnitPrice: { unit: 'video_seconds', priceUsd: 0.04 } }),
  ).toBeUndefined();
  expect(
    catalogComparison({
      ...image,
      serviceKind: 'video',
      id: 'fal-ai/kling-video/v3/pro/text-to-video',
      unitPrices: [{ unit: 'video_seconds', priceUsd: 0.02 }],
    }),
  ).toBeUndefined();
  expect(percentLabel(99.9)).toBe('>99%');
  expect(percentLabel(72.56)).toBe('73%');
  expect(differenceLabel(99.998)).toBe('>99% less');
  expect(differenceLabel(-99.9)).toBe('100% more');
});

it('keeps the five open families first, with Claude and GPT from the live setup guides', () => {
  const open = ['glm-5', 'deepseek-v4', 'kimi-k3', 'minimax-m4', 'qwen3'].map(id => ({
    ...model,
    id,
  }));
  const claude = {
    ...model,
    id: 'claude-sonnet-5-5',
    name: 'Claude Sonnet 5.5',
    inputUsdPerMTok: 1,
    outputUsdPerMTok: 5,
    openRouterInputUsdPerMTok: 2,
    openRouterOutputUsdPerMTok: 10,
  };
  const gpt = {
    ...claude,
    id: 'gpt-6.1-sol',
    name: 'GPT 6.1 Sol',
    inputUsdPerMTok: 0.6,
    outputUsdPerMTok: 2.7,
  };
  const models = [
    { ...gpt, id: 'gpt-6-luna' },
    { ...claude, id: 'claude-haiku-5.5' },
    gpt,
    claude,
    ...open,
  ];
  const { featured } = comparisons({ ...catalog, models }, now);
  expect(featured.map(q => q.model)).toEqual([...open, claude, gpt]);
  expect(monthly(featured[5], 1000)).toEqual({ cost: 500, difference: 500 });
  expect(monthly(featured[6], 1000)).toEqual({ cost: 283.33, difference: 716.67 });
  expect(differenceLabel(featured[6].percent)).toBe('72% less');
});

it('uses only comparable chat offers from each family and drops missing rows', () => {
  const claude = { ...model, id: 'anthropic/claude-opus-5-5' };
  const gpt = { ...model, id: 'openai/gpt-6.2-sol' };
  const excluded: AiApiModel[] = [
    { ...model, id: 'claude-sonnet-5-5', openRouterOutputUsdPerMTok: undefined },
    { ...model, id: 'gpt-6.1-sol', openRouterMinPromptTokens: 100000 },
    { ...model, id: 'gpt-oss-20b' },
    { ...model, id: 'gpt-6-audio', serviceKind: 'audio' },
    { ...model, id: 'gpt-6-coding', capabilities: ['coding'] },
    { ...model, id: 'claude-free', free: true },
  ];
  for (const offers of [[], [claude], [gpt], [claude, gpt]]) {
    const { featured } = comparisons({ ...catalog, models: [...excluded, ...offers] }, now);
    expect(featured.map(q => q.model)).toEqual(offers);
  }
});
