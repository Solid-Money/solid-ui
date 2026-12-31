import { aiApiModelIsFree, percentBelowOfficial } from './aiApiFormat';

import type { AiApiModel, AiApiModelList, AiApiSavingsBasis } from '@/lib/types/ai-api';

/**
 * The Models card's layout (Figma "AI agents — model list v3"): models split
 * into a Paid and a Free tab, grouped by the company that makes them, each
 * company's best saving on its card. Everything an operator can change —
 * logos, colours, initials, which companies come first, the request savings
 * are priced on — comes from `modelList`, set in the admin dashboard, whose
 * preview works it out the same way.
 */

export type AiApiModelTab = 'paid' | 'free';

/** What savings are priced on before an operator says otherwise, or from an older backend. */
export const AI_API_DEFAULT_SAVINGS_BASIS: AiApiSavingsBasis = { inputMTok: 1, outputMTok: 1 };

export const AI_API_EMPTY_MODEL_LIST: AiApiModelList = {
  companies: [],
  paidOrder: [],
  freeOrder: [],
  savingsBasis: AI_API_DEFAULT_SAVINGS_BASIS,
};

/** Where models with no company go, last on their tab. */
export const AI_API_OTHER_COMPANY = 'Other';

/** Names match the models' providers whatever their case. */
const companyKey = (value: string | null | undefined): string =>
  (value ?? '').replace(/\s+/g, ' ').trim().toLowerCase();

/** The letter shown for a company with neither a logo nor initials of its own. */
const defaultInitials = (name: string): string => [...name.trim()][0]?.toUpperCase() ?? '?';

type AiApiSavingsModel = Pick<
  AiApiModel,
  | 'inputUsdPerMTok'
  | 'outputUsdPerMTok'
  | 'cachedInputUsdPerMTok'
  | 'officialInputUsdPerMTok'
  | 'officialOutputUsdPerMTok'
  | 'free'
>;

/**
 * How much less than the official price a model costs once the cashback is
 * back, as a whole percent rounded down, on the request in `basis`. Null
 * without both list prices, for a free model, or when nothing is saved.
 */
export const aiApiModelSaving = (
  model: AiApiSavingsModel,
  cashbackRate: number,
  basis: AiApiSavingsBasis,
): number | null => {
  const { officialInputUsdPerMTok: officialIn, officialOutputUsdPerMTok: officialOut } = model;
  if (
    aiApiModelIsFree(model) ||
    !officialIn ||
    !officialOut ||
    officialIn <= 0 ||
    officialOut <= 0
  ) {
    return null;
  }
  const solid = model.inputUsdPerMTok * basis.inputMTok + model.outputUsdPerMTok * basis.outputMTok;
  // A model the backend charges for while every price here is 0 charges for
  // something the app isn't sent (cache writes): no saving is claimed.
  if (solid <= 0) return null;
  const rate = Math.min(1, Math.max(0, cashbackRate || 0));
  return percentBelowOfficial(
    solid * (1 - rate),
    officialIn * basis.inputMTok + officialOut * basis.outputMTok,
  );
};

const mTok = (value: number) => `${Number(value.toFixed(3))}M`;

/** `1M input + 1M output tokens`, or one side alone when the other is 0. */
export const formatAiApiSavingsBasis = (basis: AiApiSavingsBasis): string => {
  if (basis.outputMTok <= 0) return `${mTok(basis.inputMTok)} input tokens`;
  if (basis.inputMTok <= 0) return `${mTok(basis.outputMTok)} output tokens`;
  return `${mTok(basis.inputMTok)} input + ${mTok(basis.outputMTok)} output tokens`;
};

/** `12 models` on the Paid tab, `4 free models` and `1 free model` on the Free one. */
export const formatAiApiModelCount = (count: number, tab: AiApiModelTab): string =>
  `${count} ${tab === 'free' ? 'free ' : ''}model${count === 1 ? '' : 's'}`;

/** `2 sellers on AntSeed`, or plain `AntSeed` when the count isn't known. */
export const formatAiApiSellers = (sellers: number | null | undefined): string =>
  sellers && sellers > 0 ? `${sellers} seller${sellers === 1 ? '' : 's'} on AntSeed` : 'AntSeed';

export interface AiApiCompanyGroup {
  /** The provider, lower-cased; empty for Other. */
  key: string;
  name: string;
  logoUrl: string | null;
  color: string | null;
  initials: string;
  models: AiApiModel[];
  /** The best saving of its models, for the card's `up to −61%`. */
  bestSaving: number | null;
}

/**
 * One tab's companies, in the order the card shows them: the tab's order from
 * the dashboard first, then every other company as its first model comes in
 * `models` (most used first), and models with no company last, under Other.
 * Within a company, models keep the order they came in.
 */
export const aiApiCompanyGroups = (
  models: readonly AiApiModel[],
  layout: AiApiModelList,
  tab: AiApiModelTab,
  cashbackRate: number,
): AiApiCompanyGroup[] => {
  const configs = new Map(layout.companies.map(company => [companyKey(company.name), company]));
  const groups = new Map<string, AiApiCompanyGroup>();
  for (const model of models) {
    if (aiApiModelIsFree(model) !== (tab === 'free')) continue;
    const key = companyKey(model.provider);
    const config = configs.get(key);
    let group = groups.get(key);
    if (!group) {
      const name = key ? (config?.name ?? model.provider!.trim()) : AI_API_OTHER_COMPANY;
      group = {
        key,
        name,
        logoUrl: config?.logoUrl ?? null,
        color: config?.color ?? null,
        initials: config?.initials ?? defaultInitials(name),
        models: [],
        bestSaving: null,
      };
      groups.set(key, group);
    }
    group.models.push(model);
    // A company without a logo of its own wears its first model's that has one.
    if (!config?.logoUrl && !group.logoUrl && model.logoUrl) group.logoUrl = model.logoUrl;
    const saving = aiApiModelSaving(model, cashbackRate, layout.savingsBasis);
    if (saving !== null && (group.bestSaving === null || saving > group.bestSaving)) {
      group.bestSaving = saving;
    }
  }

  const order = (tab === 'free' ? layout.freeOrder : layout.paidOrder).map(companyKey);
  const rank = (key: string) => {
    if (!key) return Number.MAX_SAFE_INTEGER;
    const index = order.indexOf(key);
    return index === -1 ? order.length : index;
  };
  return [...groups.values()]
    .map((group, index) => ({ group, index }))
    .sort((a, b) => rank(a.group.key) - rank(b.group.key) || a.index - b.index)
    .map(({ group }) => group);
};
