import { aiApiModelIsFree, formatAiApiLimit, formatAiApiRate, formatAiApiUsd } from './aiApiFormat';
import { getAntseedModelSlug } from './aiApiLinks';
import { modelMaker } from './modelBrand';

import type {
  AiApiCashbackTier,
  AiApiModel,
  AiApiOverview,
  AiApiUnitPrice,
} from '@/lib/types/ai-api';

export type AiApiOffer = Pick<
  AiApiOverview,
  | 'models'
  | 'cashbackTiers'
  | 'cashbackRate'
  | 'cashbackTier'
  | 'cashbackMonthlyCapUsd'
  | 'cashbackSettlementDays'
  | 'walletMinimumUsd'
  | 'freeRequestsPerDay'
  | 'maxConcurrentRequestsPerKey'
  | 'modelList'
>;

export const formatAiApiAmount = (amount: number) =>
  Number.isInteger(amount) ? formatAiApiLimit(amount) : formatAiApiUsd(amount);
export const billingAsset = (tokens: readonly string[]) =>
  (tokens.length ? tokens.join(' or ') : 'eligible stablecoins') + ' on Base';

export const minimumNotice = (minimum: number, tokens: readonly string[]) =>
  `Keep at least ${formatAiApiAmount(minimum)} in ${billingAsset(tokens)}, even for free models.`;

/**
 * The usage limits in a sentence or two, from the backend's settings: null
 * when an older backend sends neither, so the question is left out.
 */
export function usageLimitsCopy({
  freeRequestsPerDay,
  maxConcurrentRequestsPerKey,
}: Pick<AiApiOverview, 'freeRequestsPerDay' | 'maxConcurrentRequestsPerKey'>) {
  if (freeRequestsPerDay == null && maxConcurrentRequestsPerKey == null) return null;
  const parts: string[] = [];
  if (maxConcurrentRequestsPerKey) {
    parts.push(
      `Each key can run up to ${maxConcurrentRequestsPerKey} ${
        maxConcurrentRequestsPerKey === 1 ? 'request' : 'requests'
      } at the same time.`,
    );
  }
  if (freeRequestsPerDay) {
    parts.push(
      `Free models allow ${freeRequestsPerDay} ${
        freeRequestsPerDay === 1 ? 'request' : 'requests'
      } per account each day.`,
    );
  }
  parts.push('You can also set a monthly spending limit on each key.');
  return parts.join(' ');
}

export const pricePair = (model: AiApiModel) => model.inputUsdPerMTok + model.outputUsdPerMTok;

export function priceReference(model: AiApiModel) {
  if (model.serviceKind) return;
  if (model.openRouterInputUsdPerMTok != null) {
    return {
      source: 'OpenRouter',
      input: model.openRouterInputUsdPerMTok,
      output: model.openRouterOutputUsdPerMTok,
    };
  }
  if (model.veniceInputUsdPerMTok != null) {
    return {
      source: 'Venice',
      input: model.veniceInputUsdPerMTok,
      output: model.veniceOutputUsdPerMTok,
    };
  }
}

// Compare input prices before cashback.
export function savingsPercent(model: AiApiModel) {
  const list = priceReference(model)?.input;
  if (!list || list <= 0 || aiApiModelIsFree(model) || model.inputUsdPerMTok >= list) return null;
  return Math.round(100 * (1 - model.inputUsdPerMTok / list) + 1e-9) || null;
}
export function tokenPrice(amount: number | undefined) {
  if (amount == null || !Number.isFinite(amount) || amount < 0) return '—';
  if (amount === 0) return '$0';
  if (amount < 0.000001) return '<$0.000001';
  // Round in micro-dollars so decimal ties display like Antseed's quotes.
  const rounded = Math.round(amount * 1_000_000) / 1_000_000;
  return '$' + rounded.toFixed(6).replace(/(\.\d{2}\d*?)0+$/, '$1');
}
export function unitPriceLabel(price: AiApiUnitPrice, rate = 0) {
  const unit = price.unit === 'video_seconds' ? 'second of video' : 'video';
  return tokenPrice(price.priceUsd * (1 - rate)) + ' / ' + unit;
}

export function chargedPair(model: AiApiModel, rate = 0) {
  if (model.serviceKind === 'video') {
    if (!model.unitPrices?.length) return 'Pricing unavailable';
    const [price] = model.unitPrices;
    return model.unitPrices.length === 1 && !Object.keys(price.match ?? {}).length
      ? unitPriceLabel(price, rate)
      : 'See unit rates';
  }
  return [model.inputUsdPerMTok, model.outputUsdPerMTok]
    .map(n => tokenPrice(n * (1 - rate)))
    .join(' / ');
}
export const tokenPair = (m: AiApiModel, rate = 0) =>
  tokenPrice(m.inputUsdPerMTok * (1 - rate)) +
  ' in · ' +
  tokenPrice(m.outputUsdPerMTok * (1 - rate)) +
  ' out';
export function benchmarkPair(model: AiApiModel, withUnits = false) {
  const reference = priceReference(model);
  if (reference?.output == null) return '—';
  const input = tokenPrice(reference.input);
  const output = tokenPrice(reference.output);
  return withUnits ? input + ' in / ' + output + ' out' : input + ' / ' + output;
}

type AntseedRankedModel = { model: string; display: string };

/** Rank the Solid offers by Antseed usage, keeping Solid's order for unranked models. */
export function orderByAntseedPopularity(models: AiApiModel[], ranking: AntseedRankedModel[]) {
  if (!ranking.length) return models;
  const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, '');
  const ranksById = new Map(ranking.map(({ model }, index) => [normalize(model), index]));
  const ranksByName = new Map<string, number>();
  for (const [index, { display }] of ranking.entries()) {
    const key = normalize(display);
    if (key && !ranksByName.has(key)) ranksByName.set(key, index);
  }
  const rank = (model: AiApiModel) => {
    const slug = getAntseedModelSlug(model);
    const id = model.id.slice(model.id.lastIndexOf('/') + 1);
    return (
      (slug ? ranksById.get(normalize(slug)) : undefined) ??
      ranksById.get(normalize(id)) ??
      ranksByName.get(normalize(model.name)) ??
      ranking.length
    );
  };
  return models
    .map(model => ({ model, rank: rank(model) }))
    .sort((a, b) => a.rank - b.rank)
    .map(({ model }) => model);
}

export function catalogForPage(models: AiApiModel[]) {
  const paid = models.filter(model => !aiApiModelIsFree(model));
  const free = models.filter(aiApiModelIsFree);
  const text = paid.filter(model => !model.serviceKind);
  const popular = text.slice(0, 4);
  const example = text.find(model => /claude opus/i.test(model.name)) ?? text[0];
  return { popular, example, free, paid };
}

export function capLine(rate: number, tiers: AiApiCashbackTier[]) {
  if (!rate) return 'Pay only for what you use.';
  const matching = tiers.filter(tier => tier.rate === rate && tier.monthlyCapUsd > 0);
  if (!matching.length) return `${formatAiApiRate(rate)} cashback on paid models.`;
  const limits = matching.map(tier => {
    const spend = Math.floor((tier.monthlyCapUsd / rate) * 100) / 100;
    return `${formatAiApiAmount(spend)} on ${tier.tier}`;
  });
  return `${rate === 0.5 ? 'Half price' : formatAiApiRate(rate) + ' back'} on your first ${limits.join(', ')} each month.`;
}

export function heroCopy(offer: AiApiOffer) {
  const { cashbackRate: rate, cashbackMonthlyCapUsd, models } = offer;
  const brands = ['Claude', 'GPT', 'Gemini'].every(name =>
    models.some(model => model.name.includes(name)),
  );
  const paid = models.filter(m => !aiApiModelIsFree(m));
  const network = models.length > 0 && models.every(m => m.networkPricing);
  const names = brands
    ? 'Claude, GPT, Gemini' +
      (models.length > 3 ? ' and ' + (models.length - 3) + ' more models' : '')
    : models.length + ' AI models';
  return {
    headline:
      rate && paid.length
        ? 'Pay less for AI.\nGet ' + formatAiApiRate(rate) + ' back.'
        : 'One API key for AI models.',
    description:
      'Access ' +
      names +
      ' with one API key. ' +
      (network
        ? 'We pick the lowest-priced reliable seller for each model. No markup.'
        : 'No subscription.'),
    cap:
      rate && paid.length
        ? 'Cashback applies to paid usage' +
          (cashbackMonthlyCapUsd > 0 ? ' up to your monthly cap.' : '.')
        : 'Pay only for what you use.',
  };
}

export function fundingShortfall(billing: AiApiOverview['billing'], minimum = 1) {
  if (billing.walletShortfallUsd != null) return billing.walletShortfallUsd;
  if (billing.walletBalanceUsd === null) return null;
  return Math.max(
    0,
    Math.ceil((minimum + billing.openChargeUsd - billing.walletBalanceUsd) * 100 - 1e-8) / 100,
  );
}

export function remainingDiscountedSpend(overview: AiApiOverview) {
  const { cashbackRate: rate, cashbackMonthlyCapUsd: cap, month } = overview;
  if (!rate || !cap) return null;
  return Math.max(0, (cap - month.cashbackUsd) / rate);
}

export function searchModels(models: AiApiModel[], query: string) {
  const normalize = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '');
  const terms = query.trim().split(/\s+/).map(normalize).filter(Boolean);
  if (!terms.length) return query.trim() ? [] : models;
  return models.filter(model => {
    const fields = [model.name, model.id, modelMaker(model)].map(normalize);
    return terms.every(term => fields.some(field => field.includes(term)));
  });
}
