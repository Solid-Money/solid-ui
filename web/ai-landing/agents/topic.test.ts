import { adTopic, advertisedQuote, leadWith } from './topic';

import type { AiApiModel } from '@/lib/types/ai-api';

const model = (id: string, input: number, output: number): AiApiModel => ({
  id,
  name: id,
  provider: null,
  logoUrl: null,
  inputUsdPerMTok: input,
  outputUsdPerMTok: output,
  officialInputUsdPerMTok: null,
  officialOutputUsdPerMTok: null,
  openRouterInputUsdPerMTok: 4,
  openRouterOutputUsdPerMTok: 20,
});

it('knows only the ads on the list', () => {
  expect(adTopic('g_claude')).toBe('claude');
  expect(adTopic('g_gpt')).toBe('gpt');
  expect(adTopic('g_open')).toBe('open');
  for (const other of ['', null, undefined, 'claude', 'constructor', '<b>', ['g_gpt']])
    expect(adTopic(other)).toBeUndefined();
});

it('quotes the model the ad names at its live rates', () => {
  const models = [model('claude-sonnet-5.6', 1, 5), model('claude-opus-5.6', 2, 10)];
  const quote = advertisedQuote('claude', models);
  expect(quote?.model.id).toBe('claude-opus-5.6');
  expect(quote?.percent).toBeCloseTo(50);
  expect(advertisedQuote('gpt', models)).toBeUndefined();
  expect(advertisedQuote('open', models)).toBeUndefined();
  expect(advertisedQuote(undefined, models)).toBeUndefined();
});

it.each(['claude-opus-5.6', 'claude-opus-5-6', 'anthropic/claude-opus-5.6'])(
  'finds the model when the catalog spells it %s',
  id => {
    const others = [model('claude-opus-5-6-fast', 1, 5), model('claude-opus-5', 1, 5)];
    expect(advertisedQuote('claude', [...others, model(id, 2, 10)])?.model.id).toBe(id);
  },
);

it('promises no saving when there is none', () => {
  expect(advertisedQuote('claude', [model('claude-opus-5.6', 4, 20)])).toBeUndefined();
  expect(advertisedQuote('claude', [model('claude-opus-5.6', 5, 25)])).toBeUndefined();
});

it('puts the model first without repeating it', () => {
  const opus = advertisedQuote('claude', [model('claude-opus-5.6', 2, 10)])!;
  const other = { ...opus, model: model('glm-5', 1, 2) };
  expect(leadWith(opus, [other, opus])).toEqual([opus, other]);
  expect(leadWith(undefined, [other])).toEqual([other]);
});
