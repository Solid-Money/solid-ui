import { ReadableStream } from 'node:stream/web';

import {
  aiChatCostUsd,
  AiChatError,
  aiChatModels,
  aiChatTitle,
  claimWaitingAiChat,
  clearAiChats,
  formatAiChatCost,
  getAiChats,
  groupAiChats,
  saveAiChat,
  searchAiChats,
  setWaitingAiChatModel,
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

describe('chats in a browser that ran out of room', () => {
  const KEY = 'solid-ai-chats';
  const real = Object.getOwnPropertyDescriptor(window, 'localStorage');
  const chat = (id: string, updatedAt: number) => ({
    id,
    title: id,
    modelId: 'm',
    messages: [{ role: 'user' as const, content: id }],
    updatedAt,
    waiting: true,
  });
  let kept: Record<string, string>;
  const room = 1;
  beforeEach(() => {
    kept = {};
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: {
        getItem: (key: string) => kept[key] ?? null,
        setItem: (key: string, value: string) => {
          if (JSON.parse(value).length > room) throw new Error('full');
          kept[key] = value;
        },
        removeItem: (key: string) => delete kept[key],
      },
    });
    clearAiChats();
  });
  afterAll(() => {
    clearAiChats();
    if (real) Object.defineProperty(window, 'localStorage', real);
    else Reflect.deleteProperty(window, 'localStorage');
  });
  const ids = () => getAiChats().map(({ id }) => id);

  it('keeps the ones that did not fit until the page goes', async () => {
    saveAiChat(chat('a', 1));
    saveAiChat(chat('b', 2));
    expect(JSON.parse(kept[KEY])).toHaveLength(1);
    saveAiChat(chat('c', 3));
    expect(ids()).toEqual(['c', 'b', 'a']);
    expect(await claimWaitingAiChat('a')).toMatchObject({ id: 'a', waiting: false });
    expect(ids().sort()).toEqual(['a', 'b', 'c']);
  });

  it('sends no question that another tab found room for and sent', async () => {
    saveAiChat(chat('a', 1));
    saveAiChat(chat('b', 2));
    const answered = { ...chat('a', Date.now() + 60_000), waiting: false, title: 'answered' };
    kept[KEY] = JSON.stringify([answered]);
    expect(await claimWaitingAiChat('a')).toBeNull();
    expect(getAiChats()).toEqual([answered]);
  });

  it('goes by memory when the browser keeps nothing', async () => {
    window.localStorage.setItem = () => {
      throw new Error('blocked');
    };
    saveAiChat(chat('a', 1));
    saveAiChat(chat('b', 2));
    expect(ids()).toEqual(['b', 'a']);
    expect(await claimWaitingAiChat('a')).toMatchObject({ waiting: false });
    expect(await claimWaitingAiChat('a')).toBeNull();
  });

  it('keeps its newer copy when another tab stores an older one', () => {
    saveAiChat(chat('a', 1));
    saveAiChat({ ...chat('a', 1), title: 'newer' });
    saveAiChat(chat('b', 2));
    kept[KEY] = JSON.stringify([chat('a', 1)]);
    saveAiChat(chat('c', 3));
    expect(getAiChats().find(({ id }) => id === 'a')?.title).toBe('newer');
  });

  it("adds to another tab's chats once the browser takes some again", () => {
    const { setItem } = window.localStorage;
    window.localStorage.setItem = () => {
      throw new Error('blocked');
    };
    saveAiChat(chat('a', 1));
    window.localStorage.setItem = setItem;
    kept[KEY] = JSON.stringify([chat('other', 2)]);
    saveAiChat(chat('b', 3));
    expect(ids().sort()).toEqual(['a', 'b', 'other']);
  });

  it('still drops one that another tab deleted', () => {
    saveAiChat(chat('a', 1));
    kept[KEY] = '[]';
    saveAiChat(chat('b', 2));
    expect(ids()).toEqual(['b']);
  });

  it('changes no model once another tab has sent the question', async () => {
    saveAiChat(chat('a', 1));
    kept[KEY] = JSON.stringify([{ ...chat('a', Date.now() + 60_000), waiting: false }]);
    expect(await setWaitingAiChatModel('a', 'n')).toBeNull();
    expect(getAiChats()[0]).toMatchObject({ modelId: 'm', waiting: false });
  });
});

describe('finding a chat', () => {
  const chat = (id: string, content: string, updatedAt = 0) => ({
    id,
    title: id,
    modelId: 'm',
    messages: [{ role: 'user' as const, content }],
    updatedAt,
  });

  it('looks for every word, in titles and messages', () => {
    const all = [chat('Webhook retries', 'in Node'), chat('Prices', 'rename the columns')];
    expect(searchAiChats(all, ' node  WEBHOOK ').map(({ id }) => id)).toEqual(['Webhook retries']);
    expect(searchAiChats(all, 'node columns')).toEqual([]);
    expect(searchAiChats(all, ' ')).toEqual(all);
  });

  it('groups them by the day they were last used', () => {
    const at = (day: number, hour: number) => new Date(2026, 11, day, hour).getTime();
    const all = [at(30, 0), at(29, 23), at(23, 0), at(22, 23)].map(time =>
      chat(String(time), '', time),
    );
    const groups = groupAiChats(all, at(30, 9));
    expect(groups.map(({ label }) => label)).toEqual([
      'Today',
      'Yesterday',
      'Last 7 days',
      'Older',
    ]);
    expect(groups.flatMap(({ chats }) => chats)).toEqual(all);
    expect(groupAiChats([], at(30, 9))).toEqual([]);
  });
});
