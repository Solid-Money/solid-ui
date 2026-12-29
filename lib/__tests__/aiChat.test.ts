import { ReadableStream } from 'node:stream/web';

import {
  aiChatCostUsd,
  AiChatError,
  aiChatModels,
  aiChatTitle,
  formatAiChatCost,
  streamAiChat,
} from '@/lib/aiChat';

const mockFetch = jest.fn();
const previous = globalThis.fetch;
beforeEach(() => {
  mockFetch.mockReset();
  globalThis.fetch = mockFetch;
});
afterAll(() => {
  globalThis.fetch = previous;
});

const event = (body: unknown) => `data: ${JSON.stringify(body)}\n\n`;
const says = (content: string) => event({ choices: [{ delta: { content } }] });
const end =
  event({ choices: [{ delta: {}, finish_reason: 'stop' }] }) +
  event({ choices: [], usage: { prompt_tokens: 38, completion_tokens: 412 } }) +
  'data: [DONE]\n\n';
/** The answer, cut into pieces of `size` bytes wherever that falls. */
const streamed = (text: string, size = 7) => {
  const bytes = new TextEncoder().encode(text);
  return new Response(
    new ReadableStream({
      start(controller) {
        for (let i = 0; i < bytes.length; i += size) controller.enqueue(bytes.slice(i, i + size));
        controller.close();
      },
    }) as never,
  );
};
const ask = (onText = jest.fn(), signal = new AbortController().signal) =>
  streamAiChat({
    baseUrl: 'https://ai.test',
    apiKey: 'sk_solid_ai_1',
    model: 'm',
    messages: [{ role: 'user', content: 'Hi' }],
    signal,
    onText,
  });

it('reads an answer cut anywhere, even inside a character', async () => {
  mockFetch.mockResolvedValue(streamed(says('Olá ') + ': keep-alive\n\n' + says('🌍!') + end));
  const onText = jest.fn();
  expect(await ask(onText)).toEqual({ prompt_tokens: 38, completion_tokens: 412 });
  expect(onText).toHaveBeenLastCalledWith('Olá 🌍!');
  const [url, request] = mockFetch.mock.calls[0];
  expect(url).toBe('https://ai.test/v1/chat/completions');
  expect(request.credentials).toBe('omit');
  expect(request.headers.Authorization).toBe('Bearer sk_solid_ai_1');
});

it('says so when the answer ends early', async () => {
  mockFetch.mockResolvedValue(streamed(says('Half')));
  await expect(ask()).rejects.toThrow('stopped early');
});

it('tells a low balance from other refusals', async () => {
  const refuse = (status: number, code: string, message: string) =>
    mockFetch.mockResolvedValue(
      new Response(JSON.stringify({ error: { code, message } }), { status }),
    );
  refuse(402, 'credits_low', 'Buy credits at …');
  await expect(ask()).rejects.toMatchObject({ needsBalance: true });
  refuse(402, 'spend_limit_reached', 'This key reached its $25 monthly limit.');
  await expect(ask()).rejects.toMatchObject({
    needsBalance: false,
    message: 'This key reached its $25 monthly limit.',
  });
  refuse(502, 'x', 'upstream secret detail');
  await expect(ask()).rejects.toThrow('isn’t answering');
  mockFetch.mockRejectedValue(new TypeError('Failed to fetch'));
  await expect(ask()).rejects.toBeInstanceOf(AiChatError);
});

it('prices an answer from its tokens, cached ones apart', () => {
  const model = { inputUsdPerMTok: 1.98, outputUsdPerMTok: 9.9, cachedInputUsdPerMTok: 0.2 };
  const cost = aiChatCostUsd({ prompt_tokens: 38, completion_tokens: 412 }, model);
  expect(cost).toBeCloseTo(0.004154, 6);
  expect(formatAiChatCost(cost!)).toBe('About $0.0042');
  expect(
    aiChatCostUsd(
      {
        prompt_tokens: 1_000_000,
        completion_tokens: 0,
        prompt_tokens_details: { cached_tokens: 500_000 },
      },
      model,
    ),
  ).toBeCloseTo(1.09, 6);
  expect(aiChatCostUsd(null, model)).toBeNull();
  expect(formatAiChatCost(0)).toBe('Free');
  expect(formatAiChatCost(0.00001)).toBe('Less than $0.0001');
});

it('offers only models that chat, and names a chat by its question', () => {
  const models = [
    { id: 'a' },
    { id: 'b', serviceKind: 'video' },
    { id: 'c', capabilities: ['vision'] },
    { id: 'd', capabilities: ['chat'] },
  ] as never[];
  expect(aiChatModels(models).map(({ id }) => id)).toEqual(['a', 'd']);
  expect(aiChatTitle('  How do\n I? ')).toBe('How do I?');
  expect(aiChatTitle('x'.repeat(80))).toHaveLength(48);
});
