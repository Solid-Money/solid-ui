import { compare, type Quote } from '@/web/ai-landing/savings/prices';

import type { AiApiModel } from '@/lib/types/ai-api';

/** What the ad someone pressed was about. Any other visit gets the general page. */
export type Topic = 'claude' | 'gpt' | 'open';

/** By the `ad` in the ad's own address. Firebase's button test uses the same values. */
const topics = new Map<unknown, Topic>([
  ['g_claude', 'claude'],
  ['g_gpt', 'gpt'],
  ['g_open', 'open'],
]);

export const adTopic = (ad?: unknown) => topics.get(ad);

// The catalog goes back and forth between `opus-5.6` and `opus-5-6`, with or without
// the publisher in front.
const plainId = (id: string) =>
  id
    .slice(id.lastIndexOf('/') + 1)
    .toLowerCase()
    .replace(/\./g, '-');

// The model each ad names, as `plainId` spells it. Change it together with the ad.
const advertised = {
  claude: { family: 'Claude', id: 'claude-opus-5-6' },
  gpt: { family: 'GPT', id: 'gpt-6-1-sol' },
} as const;

/** The ad's model at today's rates, only while it costs less than on OpenRouter. */
export function advertisedQuote(topic: Topic | undefined, models: AiApiModel[]): Quote | undefined {
  if (topic !== 'claude' && topic !== 'gpt') return;
  const { family, id } = advertised[topic];
  const model = models.find(item => plainId(item.id) === id);
  const quote = model && compare(family, model);
  return quote && quote.percent >= 0.5 ? quote : undefined;
}

/** With the ad's model first, and only once. */
export const leadWith = (quote: Quote | undefined, quotes: Quote[]) =>
  quote ? [quote, ...quotes.filter(({ model }) => model.id !== quote.model.id)] : quotes;
