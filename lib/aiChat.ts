import { useSyncExternalStore } from 'react';

import type { AiApiModel } from '@/lib/types/ai-api';

/**
 * The workspace's chats. They live in this browser and nowhere else: a message
 * goes to the AI API with the browser's own key, like any other request.
 */
export interface AiChatMessage {
  role: 'user' | 'assistant';
  content: string;
  /** What answered, by name, and about what it cost; null when that is unknown. */
  model?: string;
  costUsd?: number | null;
  /** Cut short by the user or by an error. */
  stopped?: boolean;
}

export interface AiChat {
  id: string;
  title: string;
  modelId: string;
  messages: AiChatMessage[];
  updatedAt: number;
  /** Written with too little balance: sent once there is enough. */
  waiting?: boolean;
}

const KEY = 'solid-ai-chats';
const MODEL = 'solid-ai-chat-model';
const KEPT = 50;
const TITLE_LENGTH = 48;

let chats: AiChat[] | null = null;
const listeners = new Set<() => void>();
const NONE: AiChat[] = [];

/** What the browser keeps, other tabs' chats included; null when it won't say. */
const readKept = (): AiChat[] | null => {
  let text: string | null;
  try {
    text = window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
  try {
    const kept: unknown = JSON.parse(text ?? '[]');
    return Array.isArray(kept)
      ? (kept as AiChat[]).filter(chat => chat?.id && Array.isArray(chat.messages))
      : [];
  } catch {
    return [];
  }
};

/** Chats whose last change the browser didn't take: only this tab's memory has it. */
let unsaved = new Set<string>();

/** Every chat there is, kept or only in memory. Of two copies, the newer: another tab may have sent it. */
const allChats = (): AiChat[] => {
  const kept = readKept();
  if (!kept) return getAiChats();
  const newest = new Map(kept.map(chat => [chat.id, chat]));
  for (const chat of getAiChats()) {
    if (unsaved.has(chat.id) && !((newest.get(chat.id)?.updatedAt ?? 0) >= chat.updatedAt)) {
      newest.set(chat.id, chat);
    }
  }
  return [...newest.values()].sort((a, b) => b.updatedAt - a.updatedAt);
};

/** Keep what fits: the oldest chats go first when the browser is out of room. */
const persist = (all: AiChat[]) => {
  for (let count = all.length; count >= 0; count = count > 1 ? Math.floor(count / 2) : count - 1) {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(all.slice(0, count)));
      unsaved = new Set(all.slice(count).map(({ id }) => id));
      return;
    } catch {
      // Full, or blocked: memory has them until the page goes.
    }
  }
  unsaved = new Set(all.map(({ id }) => id));
};

const publish = (next: AiChat[]) => {
  chats = next;
  listeners.forEach(listener => listener());
};

export const getAiChats = (): AiChat[] => (chats ??= readKept() ?? []);

export const saveAiChat = (chat: AiChat, { keep = true }: { keep?: boolean } = {}): void => {
  // Onto what is kept, not only what this tab knows: another may have added to it.
  const others = keep ? allChats() : getAiChats();
  // Later than any other copy, even one saved within the same millisecond.
  const updatedAt = Math.max(Date.now(), ...others.map(other => other.updatedAt + 1));
  const next = [{ ...chat, updatedAt }, ...others.filter(({ id }) => id !== chat.id)].slice(
    0,
    KEPT,
  );
  // While an answer streams in, only memory follows it.
  if (keep) persist(next);
  publish(next);
};

/** Goes up each time the chats are deleted, so an answer under way knows not to write any back. */
let deletions = 0;
export const aiChatDeletions = (): number => deletions;

const forget = () => {
  deletions += 1;
  unsaved.clear();
};

export const clearAiChats = (): void => {
  forget();
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Blocked, so nothing was kept.
  }
  publish([]);
};

/**
 * Change a chat that is still waiting, or null when it no longer is. Another
 * tab can send it at any moment, and each answer is paid for: what is kept
 * decides, one tab at a time.
 */
const changeWaiting = async (id: string, change: Partial<AiChat>): Promise<AiChat | null> => {
  const apply = () => {
    const all = allChats();
    const chat = all.find(other => other.id === id);
    if (!chat?.waiting) {
      publish(all);
      return null;
    }
    const changed = { ...chat, ...change };
    saveAiChat(changed);
    return changed;
  };
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  return locks ? locks.request('solid-ai-chats', apply) : apply();
};

/** Take a waiting chat to send it. */
export const claimWaitingAiChat = (id: string) => changeWaiting(id, { waiting: false });

/** Send a waiting chat to another model once its time comes. */
export const setWaitingAiChatModel = (id: string, modelId: string) =>
  changeWaiting(id, { modelId });

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  const follow = ({ key, newValue }: StorageEvent) => {
    if (key !== null && key !== KEY) return;
    if (key === null || newValue === null) forget();
    publish(allChats());
  };
  // Missing in the mobile apps, which open these pages only to leave them.
  window.addEventListener?.('storage', follow);
  return () => {
    listeners.delete(listener);
    window.removeEventListener?.('storage', follow);
  };
};

export const useAiChats = (): AiChat[] => useSyncExternalStore(subscribe, getAiChats, () => NONE);

/** Chats with every word of `query` in their title or messages. */
export const searchAiChats = (all: AiChat[], query: string): AiChat[] => {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return all;
  return all.filter(({ title, messages }) => {
    const text = [title, ...messages.map(({ content }) => content)].join('\n').toLowerCase();
    return words.every(word => text.includes(word));
  });
};

/** Chats under the day they were last used, in the order they come. */
export const groupAiChats = (
  all: AiChat[],
  now = Date.now(),
): { label: string; chats: AiChat[] }[] => {
  const today = new Date(now).setHours(0, 0, 0, 0);
  const daysAgo = (days: number) => new Date(today).setDate(new Date(today).getDate() - days);
  const starts: [string, number][] = [
    ['Today', today],
    ['Yesterday', daysAgo(1)],
    ['Last 7 days', daysAgo(7)],
    ['Older', -Infinity],
  ];
  const groups = starts.map(([label]) => ({ label, chats: [] as AiChat[] }));
  for (const chat of all) {
    groups[starts.findIndex(([, start]) => chat.updatedAt >= start)].chats.push(chat);
  }
  return groups.filter(({ chats: group }) => group.length);
};

/** The chat whose first message is waiting for a top-up, if there is one. */
export const waitingAiChat = (): AiChat | undefined => getAiChats().find(chat => chat.waiting);

export const newAiChatId = (): string =>
  `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export const aiChatTitle = (text: string): string => {
  const line = text.trim().replace(/\s+/g, ' ');
  return line.length > TITLE_LENGTH ? `${line.slice(0, TITLE_LENGTH - 1).trimEnd()}…` : line;
};

export const readAiChatModel = (): string | null => {
  try {
    return window.localStorage.getItem(MODEL);
  } catch {
    return null;
  }
};
export const keepAiChatModel = (id: string): void => {
  try {
    window.localStorage.setItem(MODEL, id);
  } catch {
    // The choice lasts as long as the page.
  }
};

/** Models that answer in text, for a chat. */
export const aiChatModels = (models: AiApiModel[]): AiApiModel[] =>
  models.filter(
    model =>
      !model.serviceKind && (!model.capabilities?.length || model.capabilities.includes('chat')),
  );

interface Usage {
  prompt_tokens?: number;
  completion_tokens?: number;
  prompt_tokens_details?: { cached_tokens?: number };
}

/**
 * About what an answer cost, from the tokens it reports and the prices on the
 * page. The bill uses the price at the moment of the request, which can differ.
 */
export const aiChatCostUsd = (
  usage: Usage | null,
  model: Pick<AiApiModel, 'inputUsdPerMTok' | 'outputUsdPerMTok' | 'cachedInputUsdPerMTok'>,
): number | null => {
  if (!usage || !Number.isFinite(usage.prompt_tokens) || !Number.isFinite(usage.completion_tokens))
    return null;
  const input = usage.prompt_tokens!;
  const cached = Math.min(input, usage.prompt_tokens_details?.cached_tokens ?? 0);
  return (
    ((input - cached) * model.inputUsdPerMTok +
      cached * (model.cachedInputUsdPerMTok ?? model.inputUsdPerMTok) +
      usage.completion_tokens! * model.outputUsdPerMTok) /
    1_000_000
  );
};

export const formatAiChatCost = (costUsd: number): string => {
  if (costUsd <= 0) return 'Free';
  if (costUsd < 0.0001) return 'Less than $0.0001';
  return `About $${costUsd.toFixed(costUsd < 0.1 ? 4 : 2)}`;
};

export class AiChatError extends Error {
  constructor(
    message: string,
    readonly needsBalance = false,
  ) {
    super(message);
  }
}

const BROKEN = 'The answer stopped early. Please try again.';

/** Why the AI API refused, in its own words when it gave some. */
const refusal = async (response: Response): Promise<AiChatError> => {
  const body = await response.json().catch(() => null);
  const error = body?.error;
  if (response.status === 402 && error?.code === 'credits_low') {
    return new AiChatError('Your balance is too low for this.', true);
  }
  if (response.status >= 500 || typeof error?.message !== 'string') {
    return new AiChatError('This model isn’t answering right now. Try again or pick another one.');
  }
  return new AiChatError(error.message);
};

/**
 * Ask a model and read its answer as it is written. `onText` gets the whole
 * answer so far. Resolves with what it used, or null when that was not said.
 */
export const streamAiChat = async ({
  baseUrl,
  apiKey,
  model,
  messages,
  signal,
  onText,
}: {
  baseUrl: string;
  apiKey: string;
  model: string;
  messages: Pick<AiChatMessage, 'role' | 'content'>[];
  signal: AbortSignal;
  onText: (text: string) => void;
}): Promise<Usage | null> => {
  let response: Response;
  try {
    response = await fetch(`${baseUrl}/v1/chat/completions`, {
      method: 'POST',
      // The key is what lets it in, whoever is signed in to the app.
      credentials: 'omit',
      signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        stream: true,
        stream_options: { include_usage: true },
        messages: messages.map(({ role, content }) => ({ role, content })),
      }),
    });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new AiChatError('We couldn’t reach the AI API. Check your connection and try again.');
  }
  if (!response.ok) throw await refusal(response);
  if (!response.body) throw new AiChatError(BROKEN);

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let text = '';
  let usage: Usage | null = null;
  let finished = false;
  const read = (line: string) => {
    if (!line.startsWith('data:')) return;
    const data = line.slice(5).trim();
    if (data === '[DONE]') {
      finished = true;
      return;
    }
    let event;
    try {
      event = JSON.parse(data);
    } catch {
      return;
    }
    if (event?.error) throw new AiChatError(BROKEN);
    if (event?.usage) usage = event.usage;
    const choice = event?.choices?.[0];
    if (choice?.finish_reason) finished = true;
    if (typeof choice?.delta?.content === 'string' && choice.delta.content) {
      text += choice.delta.content;
      onText(text);
    }
  };
  try {
    for (;;) {
      const { done, value } = await reader.read();
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = done ? '' : lines.pop()!;
      lines.forEach(read);
      if (done) break;
    }
  } catch (error) {
    if (signal.aborted || error instanceof AiChatError) throw error;
    throw new AiChatError(BROKEN);
  } finally {
    // Tells the AI API to stop too, when reading ended before the answer did.
    void reader.cancel().catch(() => undefined);
  }
  if (!finished) throw new AiChatError(BROKEN);
  if (!text)
    throw new AiChatError('The model sent an empty answer. Try again or pick another one.');
  return usage;
};
