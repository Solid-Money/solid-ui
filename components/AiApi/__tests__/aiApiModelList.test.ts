import {
  AI_API_EMPTY_MODEL_LIST,
  AI_API_OTHER_COMPANY,
  aiApiCompanyGroups,
  aiApiModelSaving,
  formatAiApiModelCount,
  formatAiApiSavingsBasis,
  formatAiApiSellers,
} from '@/components/AiApi/aiApiModelList';

import type { AiApiModel, AiApiModelList } from '@/lib/types/ai-api';

const LOGO = 'https://abc.public.blob.vercel-storage.com/ai-api/logos/anthropic.png';
const BASIS = { inputMTok: 1, outputMTok: 1 };

const model = (overrides: Partial<AiApiModel>): AiApiModel => ({
  id: 'm',
  name: 'M',
  provider: null,
  logoUrl: null,
  inputUsdPerMTok: 1,
  outputUsdPerMTok: 5,
  officialInputUsdPerMTok: 2,
  officialOutputUsdPerMTok: 10,
  free: false,
  ...overrides,
});

// Most used first, as the overview sends them.
const models = [
  model({
    id: 'deepseek-v4',
    provider: 'DeepSeek',
    inputUsdPerMTok: 0.2,
    outputUsdPerMTok: 0.4,
    officialInputUsdPerMTok: 0.3,
    officialOutputUsdPerMTok: 1.2,
  }),
  model({ id: 'claude-sonnet', provider: 'Anthropic', logoUrl: LOGO }),
  model({
    id: 'glm-free',
    provider: 'Zhipu AI',
    inputUsdPerMTok: 0,
    outputUsdPerMTok: 0,
    free: true,
  }),
  model({
    id: 'claude-opus',
    provider: 'anthropic',
    inputUsdPerMTok: 1.5,
    outputUsdPerMTok: 7.5,
    officialInputUsdPerMTok: 5,
    officialOutputUsdPerMTok: 25,
  }),
  model({ id: 'mystery', provider: null }),
  model({ id: 'gpt-5', provider: 'OpenAI', officialInputUsdPerMTok: null }),
];

const layout = (overrides: Partial<AiApiModelList> = {}): AiApiModelList => ({
  ...AI_API_EMPTY_MODEL_LIST,
  ...overrides,
});

describe('aiApiModelSaving', () => {
  it('compares the price after cashback with the official price on the basis', () => {
    // $6 for 1M in + 1M out, $3 after 50% back, against $12 official.
    expect(aiApiModelSaving(model({}), 0.5, BASIS)).toBe(75);
    expect(aiApiModelSaving(model({}), 0, BASIS)).toBe(50);
    // 3M in + 1M out: $13 against $16 official.
    expect(
      aiApiModelSaving(model({ outputUsdPerMTok: 10 }), 0, { inputMTok: 3, outputMTok: 1 }),
    ).toBe(18);
  });

  it('claims nothing it cannot back', () => {
    expect(aiApiModelSaving(model({ officialOutputUsdPerMTok: null }), 0.5, BASIS)).toBeNull();
    expect(aiApiModelSaving(model({ free: true }), 0.5, BASIS)).toBeNull();
    // Charged for something the app isn't sent: never −100%.
    expect(
      aiApiModelSaving(model({ inputUsdPerMTok: 0, outputUsdPerMTok: 0, free: false }), 0.5, BASIS),
    ).toBeNull();
    expect(
      aiApiModelSaving(model({ inputUsdPerMTok: 4, outputUsdPerMTok: 20 }), 0, BASIS),
    ).toBeNull();
  });
});

describe('aiApiCompanyGroups', () => {
  it('groups by company, most used first when nothing is pinned, Other last', () => {
    const groups = aiApiCompanyGroups(models, layout(), 'paid', 0.5);
    expect(groups.map(group => group.name)).toEqual([
      'DeepSeek',
      'Anthropic',
      'OpenAI',
      AI_API_OTHER_COMPANY,
    ]);
    expect(groups[1].models.map(entry => entry.id)).toEqual(['claude-sonnet', 'claude-opus']);
  });

  it("puts the dashboard's companies first, in its order, whatever their case", () => {
    const groups = aiApiCompanyGroups(
      models,
      layout({ paidOrder: ['openai', 'Anthropic'], freeOrder: ['DeepSeek'] }),
      'paid',
      0.5,
    );
    expect(groups.map(group => group.name)).toEqual([
      'OpenAI',
      'Anthropic',
      'DeepSeek',
      AI_API_OTHER_COMPANY,
    ]);
  });

  it('keeps free models to the Free tab', () => {
    const groups = aiApiCompanyGroups(models, layout(), 'free', 0.5);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ name: 'Zhipu AI', initials: 'Z', bestSaving: null });
  });

  it("dresses a company as the dashboard set it, else in its first model's logo", () => {
    const [zhipu] = aiApiCompanyGroups(
      models,
      layout({ companies: [{ name: 'zhipu ai', color: '#FF6900', initials: 'Zh' }] }),
      'free',
      0.5,
    );
    expect(zhipu).toMatchObject({
      name: 'zhipu ai',
      color: '#FF6900',
      initials: 'Zh',
      logoUrl: null,
    });

    const anthropic = aiApiCompanyGroups(models, layout(), 'paid', 0.5)[1];
    expect(anthropic.logoUrl).toBe(LOGO);
    // Sonnet saves 75%, Opus 1 − 4.5 / 30 = 85%.
    expect(anthropic.bestSaving).toBe(85);
  });

  it('reads a model without `free` from an older backend by its prices', () => {
    const { free: _free, ...legacy } = model({
      id: 'old',
      inputUsdPerMTok: 0,
      outputUsdPerMTok: 0,
    });
    expect(aiApiCompanyGroups([legacy as AiApiModel], layout(), 'free', 0.5)).toHaveLength(1);
  });
});

describe('formatting', () => {
  it('writes counts, bases and sellers as Figma does', () => {
    expect(formatAiApiModelCount(12, 'paid')).toBe('12 models');
    expect(formatAiApiModelCount(1, 'paid')).toBe('1 model');
    expect(formatAiApiModelCount(4, 'free')).toBe('4 free models');
    expect(formatAiApiModelCount(1, 'free')).toBe('1 free model');
    expect(formatAiApiSavingsBasis(BASIS)).toBe('1M input + 1M output tokens');
    expect(formatAiApiSavingsBasis({ inputMTok: 0.75, outputMTok: 0.25 })).toBe(
      '0.75M input + 0.25M output tokens',
    );
    expect(formatAiApiSavingsBasis({ inputMTok: 0, outputMTok: 2 })).toBe('2M output tokens');
    expect(formatAiApiSellers(2)).toBe('2 sellers on AntSeed');
    expect(formatAiApiSellers(1)).toBe('1 seller on AntSeed');
    expect(formatAiApiSellers(undefined)).toBe('AntSeed');
  });
});
