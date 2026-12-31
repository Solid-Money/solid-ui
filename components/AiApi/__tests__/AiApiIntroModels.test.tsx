import React from 'react';

import AiApiIntroModels from '@/components/AiApi/AiApiIntroModels';
import AiApiPriceTable from '@/components/AiApi/AiApiPriceTable';

import type { AiApiModel, AiApiModelList } from '@/lib/types/ai-api';
jest.mock('@/lib/assets', () => ({ getAsset: (path: string) => ({ uri: path }) }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

/**
 * The intro's Models card (Figma "AI agents — model list v3"): Paid and Free
 * tabs, a card per company in the dashboard's order, and the saving after
 * cashback on the basis the dashboard set.
 */

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => String(name) }));
jest.mock('expo-clipboard', () => ({}));
jest.mock('expo-image', () => ({ Image: 'Image' }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('@/components/ExternalLink', () => ({ ExternalLink: 'ExternalLink' }));
jest.mock('@/components/Card/NewCardDetails/icons', () => ({
  CheckIcon: 'CheckIcon',
  CopyIcon: 'CopyIcon',
}));
jest.mock('@/components/ui/text', () => ({ Text: 'Text' }));
jest.mock('@/components/AiApi/useAntseedPopularModels', () => ({
  useAntseedPopularModels: (offers: AiApiModel[]) => offers,
}));
jest.mock('@/lib/utils', () => ({
  cn: (...classes: unknown[]) => classes.filter(Boolean).join(' '),
}));
// Shows its content only while open, as users see it.
jest.mock('@/components/AiApi/AiApiIntroDisclosure', () => ({
  __esModule: true,
  default: ({ expanded, children }: { expanded: boolean; children: React.ReactNode }) =>
    expanded ? children : null,
}));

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

const models = [
  model({ id: 'deepseek-v4', name: 'DeepSeek V4', provider: 'DeepSeek' }),
  model({ id: 'claude-opus-5-5', name: 'Claude Opus 5.5', provider: 'Anthropic' }),
  model({
    id: 'glm-4.7-flash',
    name: 'GLM 4.7 Flash',
    provider: 'Zhipu AI',
    inputUsdPerMTok: 0,
    outputUsdPerMTok: 0,
    free: true,
    sellers: 2,
  }),
];

const modelList: AiApiModelList = {
  companies: [{ name: 'Zhipu AI', color: '#2D2D2D', initials: 'Z' }],
  paidOrder: ['Anthropic'],
  freeOrder: [],
  savingsBasis: { inputMTok: 1, outputMTok: 1 },
};

const render = (props: Partial<React.ComponentProps<typeof AiApiIntroModels>> = {}) => {
  let tree: any;
  act(() => {
    tree = create(
      <AiApiIntroModels
        models={models}
        modelList={modelList}
        cashbackRate={0.5}
        isCapped
        {...props}
      />,
    );
  });
  return tree;
};

const texts = (tree: any): string[] =>
  tree.root
    .findAll((node: any) => node.type === 'Text')
    .map((node: any) => [node.props.children].flat().join(''));

/** A model row: the one closed toggle with no label of its own. */
const closedModelRow = (tree: any) =>
  tree.root.findAll(
    (node: any) =>
      node.props['aria-expanded'] === false &&
      typeof node.props.onPress === 'function' &&
      !node.props.accessibilityLabel,
  )[0];

const pressable = (tree: any, label: string) =>
  tree.root.find(
    (node: any) =>
      typeof node.props.onPress === 'function' &&
      typeof node.props.accessibilityLabel === 'string' &&
      node.props.accessibilityLabel.startsWith(label),
  );

describe('AiApiIntroModels', () => {
  it('leads with paid savings and keeps free models available without promoting them', () => {
    const paid = model({
      id: 'opus',
      name: 'Opus',
      networkPricing: true,
      inputUsdPerMTok: 2,
      outputUsdPerMTok: 10,
      openRouterInputUsdPerMTok: 4,
      openRouterOutputUsdPerMTok: 20,
    });
    const free = model({
      id: 'gemma',
      name: 'Gemma',
      networkPricing: true,
      inputUsdPerMTok: 0,
      outputUsdPerMTok: 0,
      free: true,
    });
    const seen = texts(render({ models: [free, paid], cashbackRate: 0, freeRequestsPerDay: 30 }));
    expect(seen).toEqual(expect.arrayContaining(['Gemma', 'Opus', 'Free', '−50%']));
    expect(seen.indexOf('Opus')).toBeLessThan(seen.indexOf('Gemma'));
    expect(seen.some(text => /^(Paid|Free) models/.test(text))).toBe(false);
    expect(seen.some(text => text.includes('30 requests per account each day'))).toBe(false);
  });

  it('shows all available models alongside savings, including higher prices and missing references', () => {
    const paid = model({
      id: 'paid',
      name: 'Paid',
      networkPricing: true,
      inputUsdPerMTok: 2,
      openRouterInputUsdPerMTok: 4,
    });
    const higher = { ...paid, id: 'higher', name: 'Higher price', inputUsdPerMTok: 5 };
    const same = { ...paid, id: 'same', name: 'Equal price', inputUsdPerMTok: 4 };
    const unlisted = {
      ...paid,
      id: 'unlisted',
      name: 'Uncompared',
      openRouterInputUsdPerMTok: undefined,
    };
    const shown = texts(render({ models: [paid, higher, same, unlisted], cashbackRate: 0 }));
    expect(shown).toEqual(
      expect.arrayContaining([
        'Paid',
        'Higher price',
        'Equal price',
        'Uncompared',
        '−50%',
        'Higher',
        'Same price',
        'No comparison',
      ]),
    );
  });

  it('finds a paid model without a reference on desktop beyond the preview', () => {
    const offers = Array.from({ length: 8 }, (_, index) =>
      model({
        id: 'model-' + index,
        name: 'Model ' + index,
        networkPricing: true,
        openRouterInputUsdPerMTok: 2,
      }),
    );
    offers.push(model({ id: 'other', name: 'Other model', networkPricing: true }));
    let tree: any;
    act(() => {
      tree = create(<AiApiPriceTable models={offers} capped={false} />);
    });
    expect(texts(tree)).toContain('Show all 9 models');
    const search = tree.root.findByProps({ placeholder: 'Search by model, ID or lab' });
    act(() => search.props.onChangeText('other'));
    expect(texts(tree)).toEqual(expect.arrayContaining(['Other model', 'No comparison']));
    act(() => tree.unmount());
  });

  it('shows the lowest video price without a reference when none is available', () => {
    const video = model({
      id: 'wan',
      name: 'Wan',
      serviceKind: 'video',
      networkPricing: true,
      unitPrices: [
        { unit: 'video_seconds', priceUsd: 0.000023, match: { resolution: '1080p' } },
        { unit: 'video_seconds', priceUsd: 0.0000058, match: { resolution: '480p' } },
      ],
    });
    const eligible = texts(render({ models: [video], cashbackRate: 0.1 }));
    expect(eligible).toContain('From $0.00000522 / second of video');
    expect(eligible).toContain('No comparison');

    const capped = texts(render({ models: [video], cashbackRate: 0 }));
    expect(capped).toContain('From $0.0000058 / second of video');
    expect(capped).toContain('No comparison');
  });

  it('shows the full 1080p wallet price and compares the base video quote with fal', () => {
    const video = model({
      id: 'kling/v4/text-to-video',
      serviceKind: 'video',
      networkPricing: true,
      unitPrices: [
        { unit: 'video_seconds', priceUsd: 0.000018 },
        { unit: 'video_seconds', priceUsd: 0.0000089, match: { resolution: '1080p' } },
      ],
    });
    const tree = render({ models: [video], cashbackRate: 0.1 });
    expect(texts(tree)).toContain('−99%');
    expect(texts(tree)).toContain('fal · $0.157 / second');
    act(() => closedModelRow(tree).props.onPress());
    expect(texts(tree)).toContain('$0.0000269 / second of video');
  });

  it('opens on the paid tab, with companies in the dashboard order and their best saving', () => {
    const tree = render();
    const shown = texts(tree);

    expect(shown).toContain('3 models on one API key · per 1M tokens');
    expect(shown).toContain('Paid models');
    expect(shown).toContain('Free models');
    expect(shown).toContain('Savings include your 50% cashback, against official prices.');
    // Pinned Anthropic before the more used DeepSeek; $3 after 50% back against $12.
    expect(shown.filter(text => text === 'Anthropic' || text === 'DeepSeek')).toEqual([
      'Anthropic',
      'DeepSeek',
    ]);
    expect(shown).toContain('−75%');
    expect(shown).toContain(
      'Saving with cashback compares your price after 50% back with the official price, per 1M input + 1M output tokens. 50% back applies up to your tier’s monthly cap.',
    );
    expect(shown).not.toContain('GLM 4.7 Flash');
  });

  it('opens a company, then a model with its prices, saving and ID', () => {
    const tree = render();
    act(() => pressable(tree, 'Anthropic').props.onPress());
    expect(texts(tree)).toContain('Claude Opus 5.5');

    act(() => closedModelRow(tree).props.onPress());
    const shown = texts(tree);
    expect(shown).toEqual(
      expect.arrayContaining([
        'Official',
        'Solid',
        'With cashback',
        '$2.00',
        '$0.50',
        'vs official',
      ]),
    );
    expect(shown).toContain('You save 75% with cashback');
  });

  it('lists free models on the Free tab, with who serves them', () => {
    const tree = render();
    act(() => pressable(tree, 'Free models').props.onPress());
    let shown = texts(tree);
    expect(shown).toContain('Free for input and output, on the same key as the paid models.');
    expect(shown).toContain('1 free model');
    expect(shown).toContain(
      'Free models cost $0 for input and output, on the same API key as the paid ones.',
    );

    act(() => pressable(tree, 'Zhipu AI').props.onPress());
    act(() => closedModelRow(tree).props.onPress());
    shown = texts(tree);
    expect(shown).toContain('$0');
    const link = tree.root.find((node: any) => node.type === 'ExternalLink');
    expect(link.props.children).toBe('2 sellers on AntSeed');
  });

  it('drops the tabs when every model is paid, and the cashback when there is none', () => {
    const tree = render({ models: models.slice(0, 2), cashbackRate: 0, modelList: undefined });
    const shown = texts(tree);
    expect(shown).not.toContain('Free models');
    expect(shown).toContain('Savings against official prices.');
    expect(shown).toContain(
      'Saving compares your price with the official price, per 1M input + 1M output tokens.',
    );
    // An older backend: most used first.
    expect(shown.filter(text => text === 'Anthropic' || text === 'DeepSeek')).toEqual([
      'DeepSeek',
      'Anthropic',
    ]);
  });
});
