import { CAN_BUY_AI_API_CREDITS } from '@/lib/aiApiCredits';

import {
  aiApiModelIsFree,
  formatAiApiDiscount,
  formatAiApiLimit,
  formatAiApiRate,
  formatAiApiUsd,
} from './aiApiFormat';
import { getAntseedModelSlug } from './aiApiLinks';
import { videoComparison } from './aiApiVideoComparison';
import { modelMaker } from './modelBrand';

import type {
  AiApiCashbackTier,
  AiApiCredits,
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

type Billing = AiApiOverview['billing'];

/** Whether usage is taken from card credits. Never without them: an older backend sends neither. */
export const paysByCard = (
  billing: Pick<Billing, 'paymentMethod' | 'credits'>,
): billing is Billing & { credits: AiApiCredits } =>
  billing.paymentMethod === 'card' && !!billing.credits;

/** Whether credits can be bought right here: offered to the user, and not in a native app. */
export const canBuyCredits = (billing: Pick<Billing, 'credits'>) =>
  CAN_BUY_AI_API_CREDITS && !!billing.credits?.canBuy;

/**
 * How much more credit agents need to run on it: to start again when paying by
 * card, or to switch to it from the Wallet. 0 when there is enough.
 */
export const creditsNeeded = (billing: Pick<Billing, 'credits'>, minimum = 1): number =>
  billing.credits?.shortfallUsd ?? minimum;

/**
 * Whether buying this much leaves the user on the Wallet: a purchase moves them
 * to card only once their credits cover what they already owe, which is what is
 * needed less the minimum to keep.
 */
export const staysOnWallet = (billing: Billing, amountUsd: number, minimum = 1): boolean =>
  !paysByCard(billing) && creditsNeeded(billing, minimum) - minimum - amountUsd > 0;

/** Whether the credits the user has could pay from now on, as far as the app can tell. */
export const creditsCover = (billing: Billing, minimum = 1): boolean =>
  !!billing.credits && billing.credits.balanceUsd > 0 && creditsNeeded(billing, minimum) === 0;

/**
 * Whether there is a choice between the Wallet and card to show. Where credits
 * can't be bought, only for someone who already has enough to switch to, and
 * whether they may buy more doesn't matter.
 */
export const offersCard = (billing: Billing, minimum = 1): boolean =>
  paysByCard(billing) ||
  (CAN_BUY_AI_API_CREDITS ? !!billing.credits?.canBuy : creditsCover(billing, minimum));

/** What the intro says usage is paid with. */
export type AiApiPayWith = 'wallet' | 'card' | 'either';

export const payWith = (billing: Billing, minimum = 1): AiApiPayWith =>
  paysByCard(billing) ? 'card' : offersCard(billing, minimum) ? 'either' : 'wallet';

/**
 * The amount to start the picker on: the smallest that is enough for agents to
 * run, or the largest when none is.
 */
export function defaultCreditsAmount(billing: Billing, minimum = 1): number | null {
  const options = billing.credits?.optionsUsd;
  if (!options?.length) return null;
  const needed = creditsNeeded(billing, minimum);
  const enough = options.filter(option => option >= needed);
  return enough.length ? Math.min(...enough) : Math.max(...options);
}

/** The cashback rate usage earns right now: none past the cap, or paid with credits. */
export const activeCashbackRate = (overview: AiApiOverview): number =>
  paysByCard(overview.billing) || remainingDiscountedSpend(overview) === 0
    ? 0
    : overview.cashbackRate;

/** What the user has to have before a key works. */
export const minimumNotice = (
  minimum: number,
  tokens: readonly string[],
  pay: AiApiPayWith = 'wallet',
): string => {
  if (pay === 'card') return `Keep at least ${formatAiApiAmount(minimum)} in credits.`;
  const wallet = `Keep at least ${formatAiApiAmount(minimum)} in ${billingAsset(tokens)}`;
  return pay === 'either' ? `${wallet}, or pay by card.` : `${wallet}.`;
};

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
  if (model.serviceKind === 'video') {
    const video = videoComparison(model);
    if (video) return { source: 'fal', input: video.input, output: undefined, video };
    return;
  }
  if (model.serviceKind) {
    const unit = model.veniceUnitPrice;
    const prices = model.unitPrices;
    if (!unit || !prices?.length || prices.some(price => price.unit !== unit.unit)) return;
    if (model.serviceKind === 'audio' && unit.unit === 'input_characters' && prices.length === 1) {
      if (
        Object.entries(prices[0].match ?? {}).some(
          ([key, value]) => key !== 'model' && unit.match?.[key] !== value,
        )
      )
        return;
      return {
        source: 'Venice',
        input: unit.priceUsd,
        output: undefined,
        unit,
        walletPrice: prices[0].priceUsd,
      };
    }
    if (model.serviceKind !== 'image' || unit.unit !== 'output_images') return;
    // Image charges add the base price and every matching size and quality surcharge.
    const settings = unit.match ?? {};
    if (
      prices.some(price =>
        Object.keys(price.match ?? {}).some(key => key !== 'model' && settings[key] == null),
      )
    )
      return;
    const walletPrice = prices
      .filter(price =>
        Object.entries(price.match ?? {}).every(
          ([key, value]) => key === 'model' || settings[key] === value,
        ),
      )
      .reduce((total, price) => total + price.priceUsd, 0);
    if (walletPrice <= 0) return;
    return { source: 'Venice', input: unit.priceUsd, output: undefined, unit, walletPrice };
  }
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

export function referenceLabel(model: AiApiModel) {
  const reference = priceReference(model);
  if (!reference) return;
  if (reference.video) return 'fal · ' + reference.video.settings;
  const threshold = model.openRouterMinPromptTokens;
  if (reference.source === 'OpenRouter' && threshold) {
    const tokens = threshold % 1000 === 0 ? threshold / 1000 + 'K' : threshold;
    return reference.source + ' · >' + tokens + ' input tokens';
  }
  const { size, quality } = reference.unit?.match ?? {};
  return [reference.source, size, quality].filter(Boolean).join(' · ');
}

export function savingsLabel(model: AiApiModel, rate: number) {
  const reference = priceReference(model);
  if (!reference || reference.input <= 0 || aiApiModelIsFree(model)) return 'No comparison';
  const solid = reference.video?.walletPrice ?? reference.walletPrice ?? model.inputUsdPerMTok;
  const difference = 1 - (solid * (1 - rate)) / reference.input;
  if (Math.abs(difference) < 1e-10) return 'Same price';
  if (difference < 0) return 'Higher';
  if (reference.video && difference >= 0.01) {
    const percent = 100 * difference;
    return percent >= 99 ? '−99%' : '−' + percent.toFixed(3) + '%';
  }
  const percent = Math.round(100 * difference + 1e-9);
  return percent ? formatAiApiDiscount(percent) : '<1% less';
}
/** A paid model whose price, after cashback, is below its reference price. */
export function modelHasSaving(model: AiApiModel, rate: number) {
  const label = savingsLabel(model, rate);
  return label.startsWith('−') || label === '<1% less';
}

/**
 * The models the price lists show: every free model, and the paid ones that
 * save against their reference. Models that cost the same or more, or have no
 * reference to compare with, stay on the API but off the page. When no paid
 * model was sent a reference price at all, the list is left whole.
 */
export function modelsWithSavings(models: AiApiModel[], rate: number) {
  const compared = models.some(model => !aiApiModelIsFree(model) && priceReference(model) != null);
  if (!compared) return models;
  return models.filter(model => aiApiModelIsFree(model) || modelHasSaving(model, rate));
}

/** Input, cached input and output per 1M tokens after cashback; `—` where a model has none. */
export function tokenPriceColumns(model: AiApiModel, rate = 0) {
  return [model.inputUsdPerMTok, model.cachedInputUsdPerMTok, model.outputUsdPerMTok].map(price =>
    price == null ? '—' : tokenPrice(price * (1 - rate)),
  );
}
export function tokenPrice(amount: number | undefined) {
  if (amount == null || !Number.isFinite(amount) || amount < 0) return '—';
  if (amount === 0) return '$0';
  if (amount < 0.000001) return '<$0.000001';
  // Round in micro-dollars so decimal ties display like Antseed's quotes.
  const rounded = Math.round(amount * 1_000_000) / 1_000_000;
  return '$' + rounded.toFixed(6).replace(/(\.\d{2}\d*?)0+$/, '$1');
}
const unitNames: Record<AiApiUnitPrice['unit'], string> = {
  video_seconds: 'second of video',
  video_generations: 'video',
  output_images: 'image',
  input_characters: '1M characters',
};

function unitAmount(unit: AiApiUnitPrice['unit'], price: number, rate: number) {
  const amount = price * (unit === 'input_characters' ? 1_000_000 : 1) * (1 - rate);
  if (amount > 0 && amount < 0.0000000001) return '<$0.0000000001';
  if (amount > 0 && amount < 0.001) return '$' + amount.toFixed(10).replace(/0+$/, '');
  return tokenPrice(amount);
}

export function unitPriceLabel(price: AiApiUnitPrice, rate = 0) {
  return unitAmount(price.unit, price.priceUsd, rate) + ' / ' + unitNames[price.unit];
}

function lowestUnitPrice(prices: AiApiUnitPrice[], rate: number) {
  const unit = prices[0].unit;
  const totals = new Map<string, number>();
  let base = 0;
  for (const price of prices) {
    // Different units add up on a single request, so show each separately.
    if (price.unit !== unit) return 'See unit rates';
    const match = Object.entries(price.match ?? {}).filter(([key]) => key !== 'model');
    if (!match.length) {
      base += price.priceUsd;
      continue;
    }
    const variant = JSON.stringify(match.sort(([a], [b]) => a.localeCompare(b)));
    totals.set(variant, (totals.get(variant) ?? 0) + price.priceUsd);
  }
  const amounts = [...totals.values()].map(price => base + price);
  if (!amounts.length || base) amounts.push(base);
  const lowest = Math.min(...amounts);
  const prefix = amounts.some(amount => amount > lowest) ? 'From ' : '';
  return prefix + unitAmount(unit, lowest, rate) + ' / ' + unitNames[unit];
}

export function chargedPair(model: AiApiModel, rate = 0) {
  if (model.serviceKind && model.serviceKind !== 'decision') {
    if (!model.unitPrices?.length) return 'Pricing unavailable';
    const reference = priceReference(model);
    if (reference?.unit)
      return (
        unitAmount(reference.unit.unit, reference.walletPrice, rate) +
        ' / ' +
        unitNames[reference.unit.unit]
      );
    return lowestUnitPrice(model.unitPrices, rate);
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
  if (reference?.video) return reference.video.price;
  if (reference?.unit) return unitPriceLabel(reference.unit);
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
  // The cards show one model per lab, most used first, so one lab's variants
  // can't fill every card. With fewer than four labs, the next most used fill in.
  const labs = new Set<string>();
  const leaders = text.filter(model => {
    const lab = (modelMaker(model) || model.id).toLowerCase();
    if (labs.has(lab)) return false;
    labs.add(lab);
    return true;
  });
  const popular = [...leaders, ...text.filter(model => !leaders.includes(model))].slice(0, 4);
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

export const AI_API_HEADLINE = 'Up to 70% off paid AI models';

/** The landing hero. Cashback is still earned, but the page sells the price, not the cashback. */
export function heroCopy({ models }: Pick<AiApiOffer, 'models'>) {
  const brands = ['Claude', 'GPT', 'Gemini'].every(name =>
    models.some(model => model.name.includes(name)),
  );
  const network = models.length > 0 && models.every(m => m.networkPricing);
  const names = brands
    ? 'Claude, GPT, Gemini' +
      (models.length > 3 ? ' and ' + (models.length - 3) + ' more models' : '')
    : models.length + ' AI models';
  return {
    headline: AI_API_HEADLINE,
    description:
      'Compare live prices on select models. One API key runs ' +
      names +
      (network ? ', each from the lowest-priced reliable seller.' : '.'),
    cap: 'No subscription. Pay only for what you use.',
  };
}

export function fundingShortfall(billing: AiApiOverview['billing'], minimum = 1) {
  // Paying by card, the Wallet is not read at all.
  if (paysByCard(billing)) return billing.credits.shortfallUsd;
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
