import { useCallback, useEffect, useRef, useState } from 'react';

import { TRACKING_EVENTS } from '@/constants/tracking-events';
import {
  type AiChat,
  aiChatCostUsd,
  aiChatDeletions,
  AiChatError,
  type AiChatMessage,
  aiChatTitle,
  claimWaitingAiChat,
  getAiChats,
  newAiChatId,
  saveAiChat,
  streamAiChat,
} from '@/lib/aiChat';
import { track } from '@/lib/analytics';

import type { AiApiModel } from '@/lib/types/ai-api';

const byId = (id: string | null) => getAiChats().find(chat => chat.id === id);

/**
 * Asking and answering in one chat. A message sent without enough balance is
 * kept, and sent by itself once there is enough: `funded` turning true, or the
 * page opening again after paying.
 */
export const useAiChat = ({
  chatId,
  apiKey,
  baseUrl,
  models,
  funded,
  onChat,
  onAnswered,
}: {
  chatId: string | null;
  apiKey: string;
  baseUrl: string;
  models: AiApiModel[];
  funded: boolean;
  onChat: (id: string) => void;
  onAnswered: () => void;
}) => {
  const [problem, setProblem] = useState<{ chatId: string; message: string } | null>(null);
  /** The chat being answered right now; one at a time. */
  const [answering, setAnswering] = useState<string | null>(null);
  const running = useRef<AbortController | null>(null);
  /** Chats sent since the balance was last enough. */
  const resumed = useRef(new Set<string>());

  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      running.current?.abort();
    };
  }, []);

  const answer = useCallback(
    async (chat: AiChat) => {
      if (running.current) return;
      const model = models.find(({ id }) => id === chat.modelId);
      if (!model) {
        setProblem({
          chatId: chat.id,
          message: 'This model is no longer available. Pick another.',
        });
        return;
      }
      const controller = new AbortController();
      running.current = controller;
      // However it ends: a refusal must not be asked again by itself.
      resumed.current.add(chat.id);
      const deletions = aiChatDeletions();
      const save: typeof saveAiChat = (...args) => {
        // Deleted meanwhile, here or in another tab: it stays deleted.
        if (aiChatDeletions() === deletions) saveAiChat(...args);
      };
      setAnswering(chat.id);
      setProblem(null);
      const asked: AiChat = { ...chat, waiting: false, updatedAt: Date.now() };
      save(asked);
      track(TRACKING_EVENTS.AI_KEY_CHAT_SENT, { model: model.id });

      let text = '';
      const withAnswer = (rest: Partial<AiChatMessage> = {}): AiChat => ({
        ...asked,
        messages: [
          ...asked.messages,
          { role: 'assistant', content: text, model: model.name, ...rest },
        ],
      });
      try {
        const usage = await streamAiChat({
          baseUrl,
          apiKey,
          model: model.id,
          messages: asked.messages,
          signal: controller.signal,
          onText: next => {
            text = next;
            save(withAnswer(), { keep: false });
          },
        });
        save(withAnswer({ costUsd: aiChatCostUsd(usage, model) }));
      } catch (error) {
        const refused = error instanceof AiChatError ? error : null;
        // Part of an answer is still worth reading, and may have been paid for.
        if (text) save(withAnswer({ stopped: true, costUsd: null }));
        else save({ ...asked, waiting: !!refused?.needsBalance });
        if (!controller.signal.aborted) {
          setProblem({
            chatId: chat.id,
            message: refused?.message ?? 'Something went wrong. Please try again.',
          });
        }
      } finally {
        running.current = null;
        setAnswering(null);
        onAnswered();
      }
    },
    [apiKey, baseUrl, models, onAnswered],
  );

  const ask = (text: string, modelId: string) => {
    if (running.current) return;
    const chat = byId(chatId);
    const next: AiChat = {
      id: chat?.id ?? newAiChatId(),
      title: chat?.title ?? aiChatTitle(text),
      modelId,
      messages: [...(chat?.messages ?? []), { role: 'user', content: text }],
      updatedAt: Date.now(),
      waiting: !funded,
    };
    saveAiChat(next);
    if (!chat) onChat(next.id);
    if (funded) void answer(next);
    else track(TRACKING_EVENTS.AI_KEY_CHAT_NEEDS_BALANCE);
  };

  /** Ask the last question again, dropping an answer that was cut short. */
  const retry = (modelId?: string) => {
    const chat = byId(chatId);
    if (!chat) return;
    const last = chat.messages.at(-1);
    const messages = last?.role === 'assistant' ? chat.messages.slice(0, -1) : chat.messages;
    if (messages.length) void answer({ ...chat, messages, modelId: modelId ?? chat.modelId });
  };

  // Only the chat on the screen: another one's answer would be paid for unseen.
  // Once for each time the balance is enough, and after any answer under way.
  useEffect(() => {
    if (!funded) resumed.current.clear();
    const chat = byId(chatId);
    if (!funded || answering || !chat?.waiting || resumed.current.has(chat.id)) return;
    resumed.current.add(chat.id);
    const deletions = aiChatDeletions();
    void claimWaitingAiChat(chat.id).then(claimed => {
      if (!claimed || aiChatDeletions() !== deletions) return;
      if (running.current || !mounted.current) {
        resumed.current.delete(claimed.id);
        saveAiChat({ ...claimed, waiting: true });
      } else void answer(claimed);
    });
  }, [answer, answering, chatId, funded]);

  return {
    ask,
    retry,
    stop: () => running.current?.abort(),
    busy: answering !== null,
    answering: answering !== null && answering === chatId,
    problem: problem && problem.chatId === chatId ? problem.message : null,
  };
};
