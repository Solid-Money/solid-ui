import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  type TextStyle,
  View,
} from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowUp, ChevronDown, Lock, Search, Square, Wallet } from 'lucide-react-native';

import { aiApiModelIsFree } from '@/components/AiApi/aiApiFormat';
import AiApiModelLogo from '@/components/AiApi/AiApiModelLogo';
import {
  modelHasSaving,
  savingsLabel,
  searchModels,
  tokenPrice,
} from '@/components/AiApi/aiApiPage';
import { AI_API_BRAND } from '@/components/AiApi/AiApiPrimitives';
import { PLACEHOLDER, Problem, Sheet } from '@/components/AiApi/AiKeySheets';
import ReplayMask from '@/components/Support/ReplayMask';
import { Text } from '@/components/ui/text';
import {
  aiChatModels,
  formatAiChatCost,
  keepAiChatModel,
  readAiChatModel,
  setWaitingAiChatModel,
  useAiChats,
} from '@/lib/aiChat';
import { cn } from '@/lib/utils';

import AiChatMarkdown from './AiChatMarkdown';
import { WorkspaceButton, WorkspaceCopyButton } from './AiWorkspaceParts';
import { useAiChat } from './useAiChat';

import type { AiWorkspaceContext } from './AiWorkspace';
import type { AiApiModel } from '@/lib/types/ai-api';

/** How many models the list draws at once: the rest are a search away. */
const LISTED = 40;
const NEAR_BOTTOM = 120;

const INPUT: TextStyle = {
  color: '#FFFFFF',
  fontSize: 16,
  lineHeight: 24,
  fontFamily: 'MonaSans_400Regular',
  minHeight: 24,
  maxHeight: 200,
  padding: 0,
  // The browser sizes the box to the text, where it knows how.
  ...(Platform.OS === 'web' ? ({ outlineStyle: 'none', fieldSizing: 'content' } as object) : {}),
};

const ModelList = ({
  models,
  selected,
  focused,
  onPick,
  onClose,
}: {
  models: AiApiModel[];
  selected: string;
  /** Start in the search box. Not on a phone, where the keyboard would cover the list. */
  focused: boolean;
  onPick: (id: string) => void;
  onClose: () => void;
}) => {
  const [query, setQuery] = useState('');
  const found = searchModels(models, query);
  return (
    <View className="gap-1">
      <View className="mb-1 h-11 flex-row items-center gap-2.5 rounded-[14px] bg-[#2E2E2E] px-3.5">
        <Search size={16} color="white" opacity={0.6} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={`Search ${models.length} models`}
          placeholderTextColor={PLACEHOLDER}
          accessibilityLabel="Search models"
          autoFocus={focused}
          onKeyPress={event => {
            if (event.nativeEvent.key === 'Escape') onClose();
          }}
          autoCorrect={false}
          selectionColor={AI_API_BRAND}
          style={{ ...INPUT, flex: 1, fontSize: 14, lineHeight: 20 }}
        />
      </View>
      <View className="flex-row justify-between px-3 py-1.5">
        <Text className="text-[12px] font-medium text-white/50">Price per 1M tokens</Text>
        <Text className="text-[12px] font-medium text-white/50">Save</Text>
      </View>
      {found.slice(0, LISTED).map(model => {
        const free = aiApiModelIsFree(model);
        return (
          <Pressable
            key={model.id}
            accessibilityRole="button"
            accessibilityState={{ selected: model.id === selected }}
            onPress={() => onPick(model.id)}
            className={cn(
              'min-h-[52px] flex-row items-center gap-3 rounded-[14px] px-3 py-2 active:opacity-70 web:hover:bg-white/5',
              model.id === selected && 'bg-white/[0.08]',
            )}
          >
            <AiApiModelLogo model={model} size={32} />
            <View className="flex-1 gap-0.5">
              <Text className="text-[15px] font-medium text-white" numberOfLines={1}>
                {model.name}
              </Text>
              <Text className="text-[13px] text-white/55" numberOfLines={1}>
                {free
                  ? 'Included with any balance'
                  : `${tokenPrice(model.inputUsdPerMTok)} in · ${tokenPrice(model.outputUsdPerMTok)} out`}
              </Text>
            </View>
            {free || modelHasSaving(model, 0) ? (
              <View className="rounded-full bg-brand/15 px-2.5 py-1">
                <Text className="text-[13px] font-semibold text-brand">
                  {free ? 'Free' : savingsLabel(model, 0)}
                </Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
      {found.length > LISTED ? (
        <Text className="px-3 py-2 text-[13px] text-white/50">
          {found.length - LISTED} more. Search to find them.
        </Text>
      ) : null}
      {found.length ? null : (
        <Text className="px-3 py-4 text-[14px] text-white/60">No model with that name.</Text>
      )}
    </View>
  );
};

const AiWorkspaceChat = ({
  context: { secret, overview, funded, baseUrl, models, desktop, onTopUp },
  notices,
  chatId,
  onChat,
}: {
  context: AiWorkspaceContext;
  notices: ReactNode;
  chatId: string | null;
  onChat: (id: string) => void;
}) => {
  const queries = useQueryClient();
  const chat = useAiChats().find(({ id }) => id === chatId);
  const chatModels = useMemo(() => aiChatModels(models), [models]);
  const [picked, setPicked] = useState(readAiChatModel);
  const model =
    chatModels.find(({ id }) => id === (chat?.modelId ?? picked)) ??
    chatModels.find(({ id }) => id === picked) ??
    chatModels[0];
  // The model a chat goes on with, picked while it is open.
  const [switched, setSwitched] = useState<{ chatId: string | null; id: string } | null>(null);
  const current =
    (switched?.chatId === chatId ? chatModels.find(({ id }) => id === switched?.id) : null) ??
    model;
  const [picking, setPicking] = useState(false);
  const [draft, setDraft] = useState('');
  const onAnswered = useCallback(
    () => void queries.invalidateQueries({ queryKey: ['ai-key-overview', secret] }),
    [queries, secret],
  );
  const { ask, retry, stop, busy, answering, problem } = useAiChat({
    chatId,
    apiKey: secret,
    baseUrl,
    models: chatModels,
    funded,
    onChat,
    onAnswered,
  });

  const thread = useRef<ScrollView>(null);
  const following = useRef(true);
  const input = useRef<TextInput>(null);
  useEffect(() => {
    following.current = true;
    if (desktop) input.current?.focus();
  }, [chatId, desktop]);

  const messages = chat?.messages ?? [];
  const last = messages.at(-1);
  // One question at a time waits for a top-up: a second would hide the first.
  const waiting = !!chat?.waiting && !funded;
  const canSend = !!draft.trim() && !!current && !busy && !waiting;
  const send = () => {
    if (!canSend) return;
    following.current = true;
    ask(draft.trim(), current.id);
    setDraft('');
  };
  const pick = (id: string) => {
    setPicked(id);
    // A question still waiting is sent to the model on the screen.
    if (chat?.waiting) void setWaitingAiChatModel(chat.id, id);
    setSwitched({ chatId, id });
    keepAiChatModel(id);
    setPicking(false);
  };

  const list = (
    <ModelList
      models={chatModels}
      selected={current?.id ?? ''}
      focused={desktop}
      onPick={pick}
      onClose={() => setPicking(false)}
    />
  );
  const composer = (
    <View className="z-10 mx-auto w-full max-w-[760px] gap-3 px-4 pb-4 pt-2">
      {desktop && picking ? (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close the model list"
            onPress={() => setPicking(false)}
            // Over the whole window, under the list.
            style={{ position: 'fixed' as 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
          />
          <View
            className="absolute bottom-[104px] left-4 z-20 w-[400px] overflow-hidden rounded-3xl border border-white/10 bg-[#222222]"
            style={{ boxShadow: '0 16px 40px rgba(0,0,0,0.5)' }}
          >
            <ScrollView style={{ maxHeight: 440 }} contentContainerClassName="p-2.5">
              {list}
            </ScrollView>
          </View>
        </>
      ) : null}
      <View className="gap-4 rounded-[28px] border border-white/[0.12] bg-card pb-3 pl-5 pr-3 pt-[18px]">
        <ReplayMask>
          <TextInput
            ref={input}
            multiline
            value={draft}
            onChangeText={setDraft}
            placeholder={messages.length ? 'Ask a follow-up' : 'Ask anything'}
            placeholderTextColor="rgba(255,255,255,0.55)"
            accessibilityLabel="Your message"
            selectionColor={AI_API_BRAND}
            style={INPUT}
            onKeyPress={event => {
              const key = event.nativeEvent as unknown as KeyboardEvent;
              // Enter sends, unless it is picking a character in Japanese or Chinese.
              if (!desktop || key.key !== 'Enter' || key.shiftKey || key.isComposing) return;
              event.preventDefault();
              send();
            }}
          />
        </ReplayMask>
        <View className="-ml-2.5 flex-row items-center justify-between gap-3">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Model: ${current?.name ?? 'none'}. Change`}
            accessibilityState={{ expanded: picking }}
            onPress={() => setPicking(!picking)}
            className="h-11 shrink flex-row items-center gap-2 rounded-full bg-white/[0.08] pl-2 pr-3.5 active:opacity-70 web:hover:bg-white/[0.12]"
          >
            {current ? <AiApiModelLogo model={current} size={26} /> : null}
            <Text className="shrink text-[14px] font-medium text-white" numberOfLines={1}>
              {current?.name ?? 'No models right now'}
            </Text>
            <ChevronDown size={16} color="white" opacity={0.7} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={answering ? 'Stop the answer' : 'Send'}
            accessibilityState={{ disabled: !answering && !canSend }}
            disabled={!answering && !canSend}
            onPress={answering ? stop : send}
            className={cn(
              'h-11 w-11 items-center justify-center rounded-full bg-brand active:opacity-80',
              !answering && !canSend && 'opacity-40',
            )}
          >
            {answering ? (
              <Square size={14} color="#0F120F" fill="#0F120F" />
            ) : (
              <ArrowUp size={20} color="#0F120F" />
            )}
          </Pressable>
        </View>
      </View>
      <View className="flex-row items-center justify-center gap-1.5">
        <Lock size={13} color="white" opacity={0.5} />
        <Text className="text-[13px] text-white/55">Chats are saved in this browser only</Text>
      </View>
    </View>
  );

  return (
    <View className="flex-1">
      {messages.length ? (
        <ScrollView
          ref={thread}
          className="flex-1"
          scrollEventThrottle={64}
          onScroll={({ nativeEvent: { contentOffset, contentSize, layoutMeasurement } }) => {
            // Someone reading further up is left where they are.
            following.current =
              contentSize.height - contentOffset.y - layoutMeasurement.height < NEAR_BOTTOM;
          }}
          onContentSizeChange={() => {
            if (following.current) thread.current?.scrollToEnd({ animated: false });
          }}
        >
          <View className="mx-auto w-full max-w-[760px] gap-7 px-4 pb-6 pt-5 md:pt-10">
            {notices}
            <ReplayMask>
              <View className="gap-7">
                {messages.map((message, index) => {
                  if (message.role === 'user') {
                    return (
                      <View key={index} className="items-end">
                        <View className="max-w-[85%] rounded-[22px] bg-[#2B2B2B] px-[18px] py-3">
                          <Text className="text-[16px] leading-6 text-white" selectable>
                            {message.content}
                          </Text>
                        </View>
                      </View>
                    );
                  }
                  const writing = answering && index === messages.length - 1;
                  const by = models.find(({ name }) => name === message.model);
                  const answer = (
                    <View className="min-w-0 flex-1 gap-1">
                      <AiChatMarkdown value={message.content} />
                      {writing ? null : (
                        <View className="-ml-2 flex-row flex-wrap items-center gap-1">
                          <WorkspaceCopyButton
                            size="bare"
                            text={message.content}
                            label="Copy the answer"
                          />
                          <Text className="text-[13px] text-white/55">
                            {[
                              message.model,
                              message.costUsd == null ? null : formatAiChatCost(message.costUsd),
                              message.stopped ? 'Stopped' : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </Text>
                        </View>
                      )}
                    </View>
                  );
                  return (
                    <View key={index} className="flex-row gap-3">
                      {desktop ? (
                        <View className="w-7 pt-0.5">
                          {by ? <AiApiModelLogo model={by} size={28} /> : null}
                        </View>
                      ) : null}
                      {answer}
                    </View>
                  );
                })}
              </View>
            </ReplayMask>
            {answering && last?.role === 'user' ? (
              <View
                accessibilityLiveRegion="polite"
                className="flex-row items-center gap-3 self-start"
              >
                <ActivityIndicator size="small" color={AI_API_BRAND} />
                <Text className="text-[14px] text-white/60">{current?.name} is thinking…</Text>
              </View>
            ) : null}
            {waiting ? (
              <View className="flex-row flex-wrap items-center gap-4 rounded-twice bg-card p-5">
                <View className="h-11 w-11 items-center justify-center rounded-full bg-brand/15">
                  <Wallet size={20} color={AI_API_BRAND} />
                </View>
                <View className="min-w-[180px] flex-1 gap-0.5">
                  <Text className="text-[16px] font-semibold text-white">
                    {overview.paused ? 'Your keys are paused' : 'Top up to get your answer'}
                  </Text>
                  <Text className="text-[14px] leading-5 text-white/60">
                    {overview.paused
                      ? 'Contact support to find out more. We saved your message.'
                      : 'We saved your message. It sends as soon as you pay.'}
                  </Text>
                </View>
                {overview.paused ? null : (
                  <WorkspaceButton primary label="Top up" onPress={onTopUp} />
                )}
              </View>
            ) : null}
            {!busy && !waiting && last && (problem || last.role === 'user' || last.stopped) ? (
              <View className="items-start gap-3">
                <Problem>{problem}</Problem>
                <WorkspaceButton label="Try again" onPress={() => retry(current?.id)} />
              </View>
            ) : null}
          </View>
        </ScrollView>
      ) : (
        <View className="flex-1 px-4 pt-5">
          <View className="mx-auto w-full max-w-[760px] gap-4">{notices}</View>
          <View className="flex-1 items-center justify-center gap-2.5">
            <Text
              accessibilityRole="header"
              className="text-center text-[28px] font-semibold text-[#faf6f0] md:text-[36px] md:leading-[44px]"
            >
              What can I help with?
            </Text>
            <Text className="text-center text-[16px] text-[#faf6f0]/60">
              Use any model. Pay only for what you ask.
            </Text>
          </View>
        </View>
      )}
      {composer}
      {desktop ? null : (
        <Sheet
          title="Choose a model"
          contentKey="ai-workspace-models"
          isOpen={picking}
          onOpenChange={setPicking}
        >
          {list}
        </Sheet>
      )}
    </View>
  );
};

export default AiWorkspaceChat;
