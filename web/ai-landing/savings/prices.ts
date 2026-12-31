import { aiApiModelIsFree } from '@/components/AiApi/aiApiFormat';
import { priceReference, referenceLabel } from '@/components/AiApi/aiApiPage';
import { guideModel } from '@/components/AiApi/aiApiSnippets';

import type { AiApiModel, AiApiPublicPricing } from '@/lib/types/ai-api';

// Families define the artwork slots. All versions, names, IDs and prices
// come from Solid's current public response, including publisher-prefixed IDs.
export const openFamilies = ['GLM', 'DeepSeek', 'Kimi', 'MiniMax', 'Qwen'] as const;
const families = [...openFamilies, 'Claude', 'GPT'] as const;
type Family = (typeof families)[number];

export function familyOf(model: AiApiModel) {
  if (model.serviceKind) return;
  const id = model.id.slice(model.id.lastIndexOf('/') + 1);
  const family = families.find(name => new RegExp('^' + name + '(?=$|[- .0-9])', 'i').test(id));
  if (family === 'GPT' && !/^gpt[- .]?\d/i.test(id)) return; // Exclude GPT OSS.
  if (
    (family === 'Claude' || family === 'GPT') &&
    model.capabilities?.length &&
    !model.capabilities.includes('chat')
  )
    return;
  return family;
}

export type Quote = {
  family: Family;
  model: AiApiModel;
  ratio: number;
  percent: number;
};

// Only compare benchmarks in the current catalog. Exclude tiered prompt rates
// and static video estimates, which aren't part of the live price feed.
export function catalogComparison(model: AiApiModel) {
  if (aiApiModelIsFree(model) || model.openRouterMinPromptTokens || model.serviceKind === 'video')
    return;
  const ref = priceReference(model);
  if (!ref || !(ref.input > 0)) return;
  let ratio: number;
  if (model.serviceKind) {
    if (!ref.unit || !ref.walletPrice || !(ref.walletPrice > 0)) return;
    ratio = ref.walletPrice / ref.input;
  } else {
    const { inputUsdPerMTok: input, outputUsdPerMTok: output } = model;
    if (
      ref.output == null ||
      ![input, output, ref.input, ref.output].every(n => Number.isFinite(n) && n > 0)
    )
      return;
    ratio = (4 * input + output) / (4 * ref.input + ref.output);
  }
  if (!Number.isFinite(ratio) || ratio <= 0) return;
  return { ratio, percent: (1 - ratio) * 100, source: referenceLabel(model) ?? ref.source };
}

export function compare(family: Family, model: AiApiModel): Quote | undefined {
  const result = catalogComparison(model);
  if (result?.source !== 'OpenRouter') return;
  return { family, model, ratio: result.ratio, percent: result.percent };
}

export const MAX_CATALOG_AGE_MS = 24 * 60 * 60 * 1000;

/** A stale or withdrawn offer must leave both the calculator and the catalog. */
export function currentCatalog(data?: AiApiPublicPricing, now = Date.now()) {
  const updated = Date.parse(data?.updatedAt ?? '');
  return data?.available && Number.isFinite(updated) && now - updated <= MAX_CATALOG_AGE_MS
    ? data
    : undefined;
}

function pickOffer(family: Family, offers: Quote[]) {
  // Use the setup guide's model if it has comparable live rates, otherwise the
  // first ranked chat model from the same family. Never display a fallback ID.
  if (family === 'Claude' || family === 'GPT') {
    const id = guideModel(
      offers.map(q => q.model),
      family === 'Claude' ? 'claude-code' : 'codex',
    );
    return offers.find(q => q.model.id === id);
  }
  // For open models prefer savings on input (as on /ai2) and on the calculator mix.
  const savings = offers.filter(q => q.percent > 0);
  return (
    savings.find(q => q.model.inputUsdPerMTok < q.model.openRouterInputUsdPerMTok!) ??
    savings[0] ??
    offers[0]
  );
}

export function comparisons(data?: AiApiPublicPricing, now = Date.now()) {
  const featured: Quote[] = [];
  const extra: Quote[] = [];
  const current = currentCatalog(data, now);
  if (!current) return { featured, extra };
  const eligible = new Map<string, Quote>();
  for (const model of current.models) {
    const family = familyOf(model);
    const quote = family && compare(family, model);
    if (quote) eligible.set(model.id, quote);
  }

  for (const family of families) {
    const offers = [...eligible.values()].filter(q => q.family === family);
    const lead = pickOffer(family, offers);
    if (!lead) continue;
    featured.push(lead);
    eligible.delete(lead.model.id);
  }
  extra.push(...eligible.values());
  return { featured, extra };
}

export const spendOptions = [100, 1000, 10000];

export function monthly({ ratio }: Pick<Quote, 'ratio'>, spend: number) {
  const cents = Math.round(spend * ratio * 100);
  return { cost: cents / 100, difference: (spend * 100 - cents) / 100 };
}

export const dollars = (amount: number, digits = 2) =>
  amount.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

export const rate = (amount: number) =>
  amount.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 8,
  });

export const percentLabel = (percent: number) => {
  const rounded = Math.round(Math.abs(percent));
  if (percent > 0 && rounded === 100) return '>99%';
  return (rounded || '<1') + '%';
};

export const differenceLabel = (percent: number) => {
  if (Math.abs(percent) < 0.000001) return 'Same price';
  return percentLabel(percent) + (percent > 0 ? ' less' : ' more');
};
