import { countAiApiLabs, filterAiApiModels } from '@/components/AiApi/aiApiFilters';
import {
  type AiApiOffer,
  benchmarkPair,
  canBuyCredits,
  capLine,
  catalogForPage,
  chargedPair,
  creditsNeeded,
  defaultCreditsAmount,
  formatAiApiAmount,
  fundingShortfall,
  heroCopy,
  modelsWithSavings,
  offersCard,
  orderByAntseedPopularity,
  priceReference,
  referenceLabel,
  remainingDiscountedSpend,
  savingsLabel,
  searchModels,
  staysOnWallet,
  tokenPair,
  tokenPrice,
  tokenPriceColumns,
  unitPriceLabel,
  usageLimitsCopy,
} from '@/components/AiApi/aiApiPage';
import { videoComparison } from '@/components/AiApi/aiApiVideoComparison';
import { modelBrand, modelMaker } from '@/components/AiApi/modelBrand';

import type { AiApiModel, AiApiOverview } from '@/lib/types/ai-api';

// jest-expo returns 1 for every PNG. Give each file a distinct value to detect incorrect mappings.
it.each([
  ['z-image-turbo', 'Alibaba', 'alibaba-color.png'],
  ['bfl/flux-2-pro', 'Black Forest Labs', 'flux.png'],
  ['flux-2-max', 'Black Forest Labs', 'flux.png'],
  ['chroma', 'Lodestones', 'chroma.png'],
  ['wai-Illustrious', 'WAI0731', 'wai.png'],
  ['ideogram-v4', 'Ideogram', 'ideogram.png'],
  ['krea-2-turbo', 'Krea', 'krea.png'],
] as const)(
  'resolves the lab and bundled logo for %s without provider metadata',
  (id, lab, logo) => {
    jest.doMock(`@/assets/ai-brands/${logo}`, () => logo);
    expect(modelMaker({ id, name: id, provider: null })).toBe(lab);
    expect(modelBrand(id)).toBe(logo);
  },
);

it('uses the displayed reference for input savings after cashback', () => {
  const offer = {
    ...model('DeepSeek', 0.08, 0.33),
    veniceInputUsdPerMTok: 0.165,
    veniceOutputUsdPerMTok: 0.66,
  };
  expect(priceReference(offer)?.source).toBe('Venice');
  expect(benchmarkPair(offer)).toBe('$0.165 / $0.66');
  expect(savingsLabel(offer, 0.1)).toBe('−56%');
  expect(savingsLabel(offer, 0)).toBe('−52%');
  const both = { ...offer, openRouterInputUsdPerMTok: 0.06, openRouterOutputUsdPerMTok: 0.2 };
  expect(priceReference(both)?.source).toBe('OpenRouter');
  expect(benchmarkPair(both)).toBe('$0.06 / $0.20');
  expect(savingsLabel(both, 0.1)).toBe('Higher');
  expect(priceReference({ ...offer, serviceKind: 'video' })).toBeUndefined();
});

it('labels the threshold and compares the long-context rate with the effective price', () => {
  const offer = {
    ...model('GPT 5.4 1M', 4.71339, 21.210255),
    openRouterInputUsdPerMTok: 5,
    openRouterOutputUsdPerMTok: 22.5,
    openRouterMinPromptTokens: 272000,
  };
  expect(referenceLabel(offer)).toBe('OpenRouter · >272K input tokens');
  expect(savingsLabel(offer, 0.1)).toBe('−15%');
  expect(savingsLabel(offer, 0)).toBe('−6%');
  expect(savingsLabel({ ...offer, inputUsdPerMTok: 5 }, 0)).toBe('Same price');
  expect(savingsLabel({ ...offer, inputUsdPerMTok: 5 }, 0.1)).toBe('−10%');
});

it('compares only matching billing units and image settings', () => {
  const offer: AiApiModel = {
    ...model('Image', 0, 0),
    serviceKind: 'image',
    unitPrices: [{ unit: 'output_images', priceUsd: 0.005 }],
    veniceUnitPrice: {
      unit: 'output_images',
      priceUsd: 0.01,
      match: { size: '1K', quality: 'low' },
    },
  };
  expect(referenceLabel(offer)).toBe('Venice · 1K · low');
  expect(benchmarkPair(offer)).toBe('$0.01 / image');
  expect(savingsLabel(offer, 0.1)).toBe('−55%');
  expect(savingsLabel(offer, 0)).toBe('−50%');
  expect(
    savingsLabel(
      { ...offer, unitPrices: [{ unit: 'output_images', priceUsd: 0.005, match: { size: '2K' } }] },
      0.1,
    ),
  ).toBe('No comparison');
  expect(savingsLabel({ ...offer, serviceKind: 'video' }, 0.1)).toBe('No comparison');
  const speech: AiApiModel = {
    ...model('Speech', 0, 0),
    serviceKind: 'audio',
    unitPrices: [{ unit: 'input_characters', priceUsd: 0.00000175 }],
    veniceUnitPrice: { unit: 'input_characters', priceUsd: 0.0000035 },
  };
  expect(benchmarkPair(speech)).toBe('$3.50 / 1M characters');
  expect(savingsLabel(speech, 0.1)).toBe('−55%');
  expect(
    savingsLabel(
      {
        ...speech,
        unitPrices: [
          { unit: 'input_characters', priceUsd: 0.00000175, match: { voice: 'premium' } },
        ],
        veniceUnitPrice: {
          unit: 'input_characters',
          priceUsd: 0.0000035,
          match: { voice: 'standard' },
        },
      },
      0.1,
    ),
  ).toBe('No comparison');
});

it('uses the same image settings for the displayed price and the savings badge', () => {
  const image: AiApiModel = {
    ...model('GPT Image 2', 0, 0),
    serviceKind: 'image',
    unitPrices: [
      { unit: 'output_images', priceUsd: 0.019 },
      { unit: 'output_images', priceUsd: 0.064, match: { quality: 'medium' } },
      { unit: 'output_images', priceUsd: 0.238, match: { quality: 'high' } },
    ],
    veniceUnitPrice: {
      unit: 'output_images',
      priceUsd: 0.02,
      match: { size: '1K', quality: 'low' },
    },
  };
  expect(savingsLabel(image, 0.1)).toBe('−15%');
  expect(chargedPair(image, 0.1)).toBe('$0.0171 / image');
  expect(referenceLabel(image)).toBe('Venice · 1K · low');
  const medium = {
    ...image,
    veniceUnitPrice: { ...image.veniceUnitPrice!, match: { size: '1K', quality: 'medium' } },
  };
  expect(chargedPair(medium, 0.1)).toBe('$0.0747 / image');
  expect(savingsLabel(medium, 0.1)).toBe('Higher');
  expect(
    savingsLabel({ ...image, veniceUnitPrice: { unit: 'output_images', priceUsd: 0.02 } }, 0.1),
  ).toBe('No comparison');
});

it('labels paid video by unit and leaves it out of text comparisons', () => {
  const rate = { unit: 'video_seconds', priceUsd: 0.068 } as const;
  const offer: AiApiModel = {
    ...model('Kling 3.0', 0, 0),
    serviceKind: 'video',
    unitPrices: [rate],
  };
  expect(unitPriceLabel(rate)).toBe('$0.068 / second of video');
  expect(unitPriceLabel({ ...rate, priceUsd: 1e-11 })).toBe('<$0.0000000001 / second of video');
  expect(chargedPair(offer, 0.1)).toBe('$0.0612 / second of video');
  expect(chargedPair({ ...offer, unitPrices: undefined })).toBe('Pricing unavailable');
  expect(chargedPair({ ...offer, unitPrices: [] })).toBe('Pricing unavailable');
  expect(chargedPair({ ...offer, unitPrices: [{ ...rate, match: { resolution: '720p' } }] })).toBe(
    '$0.068 / second of video',
  );
  expect(catalogForPage([offer]).paid).toEqual([offer]);
  expect(catalogForPage([offer]).popular).toEqual([]);
});

it('caps video savings at 99% for the advertised Kling V3 Pro rate', () => {
  const offer: AiApiModel = {
    ...model('Kling', 0, 0),
    id: 'fal-ai/kling-video/v3/pro/text-to-video',
    serviceKind: 'video',
    unitPrices: [{ unit: 'video_seconds', priceUsd: 0.000016 }],
  };
  expect(savingsLabel(offer, 0)).toBe('−99%');
  expect(chargedPair(offer)).toBe('$0.000016 / second of video');
});

it('only compares a video quote with fal when its lowest rate matches the reference settings', () => {
  const offer: AiApiModel = {
    ...model('Wan', 0, 0),
    id: 'alibaba/wan-3.0/text-to-video',
    serviceKind: 'video',
    unitPrices: [{ unit: 'video_seconds', priceUsd: 0.02, match: { resolution: '480p' } }],
  };
  expect(savingsLabel(offer, 0)).toBe('−60.000%');
  expect(savingsLabel(offer, 0.1)).toBe('−64.000%');
  expect(benchmarkPair(offer)).toBe('$0.05 / second');
  expect(referenceLabel(offer)).toBe('fal · 480p');
  expect(videoComparison({ ...offer, id: 'unlisted' })).toBeUndefined();
  expect(
    videoComparison({ ...offer, unitPrices: [{ unit: 'video_generations', priceUsd: 0.02 }] }),
  ).toBeUndefined();
  expect(
    videoComparison({
      ...offer,
      unitPrices: [{ unit: 'video_seconds', priceUsd: 0.02, match: { resolution: '720p' } }],
    }),
  ).toBeUndefined();
  expect(
    videoComparison({
      ...offer,
      unitPrices: [
        { unit: 'video_seconds', priceUsd: 0.02, match: { resolution: '480p', audio: 'true' } },
      ],
    }),
  ).toBeUndefined();
});

it('shows the lowest resolution price with cashback and includes the base fee', () => {
  const offer: AiApiModel = {
    ...model('Wan', 0, 0),
    serviceKind: 'video',
    unitPrices: [
      { unit: 'video_seconds', priceUsd: 0.0000058, match: { resolution: '480p' } },
      { unit: 'video_seconds', priceUsd: 0.000023, match: { resolution: '1080p' } },
    ],
  };
  expect(chargedPair(offer, 0.1)).toBe('From $0.00000522 / second of video');
  expect(unitPriceLabel(offer.unitPrices![0])).toBe('$0.0000058 / second of video');
  expect(chargedPair(offer)).toBe('From $0.0000058 / second of video');
  expect(
    chargedPair({
      ...offer,
      unitPrices: [
        { unit: 'video_seconds', priceUsd: 0.000018 },
        { unit: 'video_seconds', priceUsd: 0.0000089, match: { resolution: '1080p' } },
      ],
    }),
  ).toBe('From $0.000018 / second of video');
});

it('prices image and speech by their units and filters native decisions separately', () => {
  const image: AiApiModel = {
    ...model('Image', 0, 0),
    serviceKind: 'image',
    capabilities: ['image'],
    unitPrices: [{ unit: 'output_images', priceUsd: 0.01 }],
  };
  const audio: AiApiModel = {
    ...model('Audio', 0, 0),
    serviceKind: 'audio',
    capabilities: ['audio'],
    unitPrices: [{ unit: 'input_characters', priceUsd: 0.00000175 }],
  };
  const decision: AiApiModel = {
    ...model('Decision', 1, 2),
    serviceKind: 'decision',
    capabilities: ['decision'],
  };
  expect(chargedPair(image, 0.1)).toBe('$0.009 / image');
  expect(chargedPair(audio, 0.1)).toBe('$1.575 / 1M characters');
  expect(chargedPair(decision)).toBe('$1.00 / $2.00');
  expect(catalogForPage([image, audio, decision]).paid).toHaveLength(3);
  expect(
    filterAiApiModels([image, audio, decision], { maker: '', capabilities: ['decision'] }),
  ).toEqual([decision]);
});

const model = (name: string, input: number, output: number): AiApiModel => ({
  name,
  id: name,
  provider: null,
  logoUrl: null,
  inputUsdPerMTok: input,
  outputUsdPerMTok: output,
  officialInputUsdPerMTok: null,
  officialOutputUsdPerMTok: null,
});
const offer: AiApiOffer = {
  models: [
    model('GPT', 1, 8),
    model('Free', 0, 0),
    model('Gemini', 2, 3),
    model('Claude Opus', 4, 20),
  ],
  cashbackRate: 0.5,
  cashbackMonthlyCapUsd: 50,
  cashbackTier: 'Core',
  cashbackSettlementDays: 14,
  cashbackTiers: [
    { tier: 'Core', rate: 0.5, monthlyCapUsd: 50 },
    { tier: 'Prime', rate: 0.5, monthlyCapUsd: 100 },
    { tier: 'Ultra', rate: 0.5, monthlyCapUsd: 200 },
  ],
};

describe('AI API page', () => {
  it('keeps the service popularity order for both the preview and full table', () => {
    const { popular, example, free, paid } = catalogForPage(offer.models);
    expect(popular.map(m => m.name)).toEqual(['GPT', 'Gemini', 'Claude Opus']);
    expect(example.name).toBe('Claude Opus');
    expect(free.map(m => m.name)).toEqual(['Free']);
    expect(paid.map(m => m.name)).toEqual(['GPT', 'Gemini', 'Claude Opus']);
    expect(offer.models[0].name).toBe('GPT');
  });

  it('orders paid and free Solid offers by Antseed rank and keeps unranked offers in order', () => {
    const firstUnranked = model('First unranked', 1, 2);
    const gpt = { ...model('GPT 6.1 Sol', 2, 8), id: 'gpt-6.1-sol' };
    const deepSeek = { ...model('DeepSeek V4.1 Flash', 0, 0), id: 'deepseek/deepseek-v4.1-flash' };
    const claude = { ...model('Claude 5.5', 4, 20), id: 'claude-opus-5-5' };
    const lastUnranked = model('Last unranked', 0.01, 0.02);
    const original = [firstUnranked, gpt, deepSeek, claude, lastUnranked];
    const ranked = orderByAntseedPopularity(original, [
      { model: 'deepseek-v4-1-flash', display: 'DeepSeek V4.1 Flash' },
      { model: 'claude-opus-5-5', display: 'Claude Opus 5.5' },
      { model: 'openai-gpt-61-sol', display: 'GPT 6.1 Sol' },
    ]);

    expect(ranked).toEqual([deepSeek, claude, gpt, firstUnranked, lastUnranked]);
    expect(catalogForPage(ranked).paid).toEqual([claude, gpt, firstUnranked, lastUnranked]);
    expect(original[0]).toBe(firstUnranked);
    expect(orderByAntseedPopularity(original, [])).toBe(original);
  });
  it('derives the headline, spending thresholds and tier coverage from current terms', () => {
    const { headline, description, cap: heroCap } = heroCopy(offer);
    const cap = capLine(0.5, offer.cashbackTiers!);
    expect(headline).toBe('Up to 70% off paid AI models');
    // The landing page sells the price: cashback is still earned but not mentioned.
    expect(headline + description + heroCap).not.toMatch(/free|cashback|% back/i);
    expect(cap).toContain('$100 on Core, $200 on Prime, $400 on Ultra');
    expect(heroCopy({ models: offer.models.slice(0, 1) }).description).not.toContain('Claude');
    expect(
      capLine(0.25, [
        { tier: 'Core', rate: 0.25, monthlyCapUsd: 20 },
        ...offer.cashbackTiers!.slice(1),
      ]),
    ).toBe('25% back on your first $80 on Core each month.');
    expect(capLine(0, [])).not.toMatch(/cashback|half/i);
  });
  it('keeps precise effective prices separate from the charge and the input benchmark', () => {
    const m = { ...model('DeepSeek', 0.045, 0.09), openRouterInputUsdPerMTok: 0.06 };
    expect(tokenPair(m, 0.1)).toBe('$0.0405 in · $0.081 out');
    expect(chargedPair(m)).toBe('$0.045 / $0.09');
    expect(savingsLabel(m, 0)).toBe('−25%');
    expect(
      savingsLabel(
        { ...m, openRouterInputUsdPerMTok: undefined, officialInputUsdPerMTok: 0.06 },
        0.1,
      ),
    ).toBe('No comparison');
    expect(savingsLabel({ ...m, openRouterInputUsdPerMTok: 0.04 }, 0)).toBe('Higher');
  });
  it('rounds half-micro-dollar rates like Antseed', () => {
    expect(tokenPrice(0.0515625)).toBe('$0.051563');
  });
  it('counts labs and combines advertised capabilities without changing popularity order', () => {
    const flash: AiApiModel = {
      ...model('DeepSeek Flash', 0.1, 0.4),
      id: 'deepseek-v4-flash',
      capabilities: ['chat', 'coding', 'vision'],
    };
    const claude: AiApiModel = {
      ...model('Claude', 2, 10),
      id: 'claude-opus',
      provider: 'Anthropic',
      capabilities: ['chat', 'reasoning'],
    };
    const otherDeepSeek: AiApiModel = {
      ...flash,
      id: 'deepseek-v4-1-flash',
      inputUsdPerMTok: 0,
      outputUsdPerMTok: 0,
      capabilities: ['chat', 'coding'],
    };
    const untagged = model('Unknown model', 1, 1);
    const catalog = [flash, claude, otherDeepSeek, untagged];

    expect(countAiApiLabs(catalog)).toEqual([
      { lab: 'DeepSeek', count: 2 },
      { lab: 'Anthropic', count: 1 },
    ]);
    expect(filterAiApiModels(catalog, { maker: 'DeepSeek', capabilities: ['coding'] })).toEqual([
      flash,
      otherDeepSeek,
    ]);
    expect(
      filterAiApiModels(catalog, { maker: 'DeepSeek', capabilities: ['coding', 'vision'] }),
    ).toEqual([flash]);
    expect(filterAiApiModels(catalog, { maker: 'Anthropic', capabilities: ['vision'] })).toEqual(
      [],
    );
    expect(filterAiApiModels(catalog, { maker: '', capabilities: [] })).toEqual(catalog);
    expect(searchModels(catalog, 'deepseek flash')).toEqual([flash, otherDeepSeek]);
  });
  it('calculates remaining eligible spend and stops at the monthly cap', () => {
    const remaining = (cashbackUsd: number, cap = 50) =>
      remainingDiscountedSpend({
        ...offer,
        cashbackMonthlyCapUsd: cap,
        month: { cashbackUsd },
      } as AiApiOverview);
    expect(remaining(21.4)).toBeCloseTo(57.2);
    expect(remaining(50)).toBe(0);
    expect(remaining(51)).toBe(0);
    expect(remaining(30, 0)).toBeNull();
  });
  it('uses the server shortfall including unpaid usage, even when the balance looks sufficient', () => {
    const billing = {
      walletBalanceUsd: 10,
      openChargeUsd: 0,
      walletShortfallUsd: 1.25,
    } as AiApiOverview['billing'];
    expect(fundingShortfall(billing)).toBe(1.25);
    expect(fundingShortfall({ ...billing, walletBalanceUsd: 0, walletShortfallUsd: 0 })).toBe(0);
  });
  it('waits for unknown balances and rounds legacy shortfalls up to the cent', () => {
    const billing = { walletBalanceUsd: null, openChargeUsd: 0 } as AiApiOverview['billing'];
    expect(fundingShortfall(billing)).toBeNull();
    expect(fundingShortfall({ ...billing, walletBalanceUsd: 0 })).toBe(1);
    expect(fundingShortfall({ ...billing, walletBalanceUsd: 1 })).toBe(0);
    expect(fundingShortfall({ ...billing, walletBalanceUsd: 1.75, openChargeUsd: 0.005 }, 2)).toBe(
      0.26,
    );
    expect(formatAiApiAmount(0.75)).toBe('$0.75');
    expect(formatAiApiAmount(1)).toBe('$1');
  });
});

it('searches across free and paid by name, model ID and provider', () => {
  const paid = { ...model('Flash 0731', 1, 2), id: 'deepseek-v4-flash-0731', provider: 'DeepSeek' };
  const free = { ...model('Small', 0, 0), id: 'mistral/small', provider: 'Mistral' };
  const models = [paid, free];
  expect(searchModels(models, ' deepSeek V4 ')).toEqual([paid]);
  expect(searchModels(models, 'MISTRAL/small')).toEqual([free]);
  expect(searchModels(models, 'unknown')).toEqual([]);
  expect(searchModels(models, '  ')).toEqual(models);
});

it('states the usage limits the backend sends, and nothing for an older backend', () => {
  expect(usageLimitsCopy({ freeRequestsPerDay: 50, maxConcurrentRequestsPerKey: 12 })).toBe(
    'Each key can run up to 12 requests at the same time. Free models allow 50 requests per account each day. You can also set a monthly spending limit on each key.',
  );
  expect(usageLimitsCopy({ freeRequestsPerDay: 0, maxConcurrentRequestsPerKey: 1 })).toBe(
    'Each key can run up to 1 request at the same time. You can also set a monthly spending limit on each key.',
  );
  expect(usageLimitsCopy({})).toBeNull();
});

it('lists free models and the paid models that save, and keeps the list whole without references', () => {
  const saves = { ...model('Saves', 2, 10), openRouterInputUsdPerMTok: 4 };
  const higher = { ...model('Higher', 5, 10), openRouterInputUsdPerMTok: 4 };
  const same = { ...model('Same', 4, 10), openRouterInputUsdPerMTok: 4 };
  const unlisted = model('Unlisted', 1, 5);
  const free = { ...model('Free', 0, 0), free: true };
  expect(modelsWithSavings([higher, saves, same, unlisted, free], 0)).toEqual([saves, free]);
  // Cashback turns the same price into a saving.
  expect(modelsWithSavings([higher, saves, same, unlisted, free], 0.1)).toEqual([
    saves,
    same,
    free,
  ]);
  expect(modelsWithSavings([higher, unlisted, free], 0.1)).toEqual([free]);
  // No reference prices at all: nothing to judge by, so nothing is hidden.
  expect(modelsWithSavings([unlisted, free], 0.1)).toEqual([unlisted, free]);
});

it('prices input, cached input and output after cashback', () => {
  const offer = { ...model('Opus', 2, 10), cachedInputUsdPerMTok: 0.2 };
  expect(tokenPriceColumns(offer, 0.1)).toEqual(['$1.80', '$0.18', '$9.00']);
  expect(tokenPriceColumns({ ...offer, cachedInputUsdPerMTok: null })).toEqual([
    '$2.00',
    '—',
    '$10.00',
  ]);
});

it('shows one comparison card per lab before repeating a lab', () => {
  const flash = model('DeepSeek V4.1 Flash', 1, 2);
  const flash1017 = model('DeepSeek V4.1 Flash 1017', 1, 2);
  const uncensored = model('DeepSeek V4 1 Flash Uncensored', 1, 2);
  const opus = model('Claude Opus 5.5', 1, 2);
  const gpt = model('GPT 6.1 Sol', 1, 2);
  expect(catalogForPage([flash, flash1017, uncensored, opus, gpt]).popular).toEqual([
    flash,
    opus,
    gpt,
    flash1017,
  ]);
  const glm = model('GLM 5.3', 1, 2);
  expect(catalogForPage([flash, flash1017, uncensored, opus, gpt, glm]).popular).toEqual([
    flash,
    opus,
    gpt,
    glm,
  ]);
});

describe('paying by card in a native app', () => {
  // jest-expo runs as iOS, where credits can't be bought.
  const billing = (over: object) =>
    ({
      paymentMethod: 'wallet',
      openChargeUsd: 0,
      credits: { canBuy: true, optionsUsd: [10, 25, 50], balanceUsd: 0, shortfallUsd: 0 },
      ...over,
    }) as any;

  it('never offers to buy, and offers card only to someone who can already use it', () => {
    expect(canBuyCredits(billing({}))).toBe(false);
    expect(offersCard(billing({}))).toBe(false);
    expect(offersCard(billing({ credits: { ...billing({}).credits, balanceUsd: 5 } }))).toBe(true);
    expect(offersCard(billing({ paymentMethod: 'card' }))).toBe(true);
    expect(offersCard(billing({ paymentMethod: undefined, credits: undefined }))).toBe(false);
  });

  it('lets credits that already cover usage be used when no more can be bought', () => {
    const closed = (balanceUsd: number, shortfallUsd: number) =>
      billing({ credits: { canBuy: false, balanceUsd, shortfallUsd } });
    expect(offersCard(closed(5, 0))).toBe(true);
    expect(offersCard(closed(0.5, 0.5))).toBe(false);
  });

  it('survives credits without amounts', () => {
    for (const optionsUsd of [undefined, null, []]) {
      const none = billing({ credits: { ...billing({}).credits, optionsUsd } });
      expect(defaultCreditsAmount(none)).toBeNull();
    }
  });

  it('says how much more is needed to switch, and which amounts leave the Wallet paying', () => {
    // $15 owed and the $1 to keep, less the $10 held.
    const owes = billing({
      credits: { ...billing({}).credits, balanceUsd: 10, shortfallUsd: 6 },
    });
    expect(creditsNeeded(owes)).toBe(6);
    expect(staysOnWallet(owes, 4)).toBe(true);
    // Covers what is owed, so the backend switches, short of the minimum or not.
    expect(staysOnWallet(owes, 5)).toBe(false);
    expect(staysOnWallet({ ...owes, paymentMethod: 'card' }, 1)).toBe(false);
  });

  it('starts the amounts on the smallest that is enough', () => {
    const short = (shortfallUsd: number) =>
      billing({ paymentMethod: 'card', credits: { ...billing({}).credits, shortfallUsd } });
    expect(defaultCreditsAmount(short(0))).toBe(10);
    expect(defaultCreditsAmount(short(10.5))).toBe(25);
    expect(defaultCreditsAmount(short(80))).toBe(50);
    expect(fundingShortfall(short(1.12))).toBe(1.12);
  });
});
