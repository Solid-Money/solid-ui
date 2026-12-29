import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { ArrowUpRight, CircleCheck, Terminal } from 'lucide-react-native';

import ReplayMask from '@/components/Support/ReplayMask';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { useAiApiFirstRequest } from '@/hooks/useAiApi';
import { useDimension } from '@/hooks/useDimension';
import { track } from '@/lib/analytics';
import { useAiApiRevealStore } from '@/store/useAiApiRevealStore';

import { formatAiApiTokenPrice } from './aiApiFormat';
import {
  AI_API_BRAND,
  AI_API_ICON_STROKE,
  AiApiCodeBlock,
  AiApiCopyField,
  AiApiIconTile,
} from './AiApiPrimitives';
import AiApiSetupGuide from './AiApiSetupGuide';
import { buildAiApiRequest, firstCallModels } from './aiApiSnippets';

import type { AiApiModel } from '@/lib/types/ai-api';

export function FirstCall({
  secret,
  baseUrl,
  model,
  models,
  keyId,
  paysByCard,
}: {
  secret: string;
  baseUrl: string;
  model: string;
  models: AiApiModel[];
  keyId: string | null;
  paysByCard: boolean;
}) {
  const { free, paid } = firstCallModels(models, model);
  const [paidId, setPaidId] = useState<string | null>(null);
  // Only show a paid command for the specific model the user picked.
  const isPaid = !!paid && paid.id === paidId;
  const selected = isPaid ? paid : free;
  const alternative = isPaid ? free : paid;
  const switchLabel = isPaid ? 'Use free model' : 'Use paid model';
  const request =
    selected &&
    buildAiApiRequest({
      baseUrl,
      apiKey: secret,
      model: selected.id,
      freeOnly: !isPaid,
    });

  if (!free && !paid) return null;
  return (
    <View className="gap-2.5">
      <Text className="text-[16px] font-semibold text-white">Send your first request</Text>
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <Text className="shrink text-[14px] font-medium text-white">
          {selected
            ? (isPaid ? 'Paid · ' : 'Free · ') + selected.name
            : 'No free model available right now'}
        </Text>
        {alternative ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={switchLabel}
            hitSlop={8}
            onPress={() => setPaidId(isPaid ? null : alternative.id)}
          >
            <Text className="text-[13px] font-medium text-brand">{switchLabel}</Text>
          </Pressable>
        ) : null}
      </View>
      {selected && request ? (
        <>
          <Text className="text-[13px] leading-[18px] text-white/60">
            {isPaid ? `This request uses your ${paysByCard ? 'credits' : 'Wallet balance'}. ` : ''}
            Copy and run in your terminal. The command includes your key and may stay in your shell
            history.
          </Text>
          <AiApiCodeBlock
            key={selected.id}
            label="cURL request"
            icon={
              <Terminal size={14} color="rgba(255,255,255,0.5)" strokeWidth={AI_API_ICON_STROKE} />
            }
            display={request.display}
            copy={request.copy}
            onCopied={() =>
              track(TRACKING_EVENTS.AI_API_FIRST_CALL_COPIED, {
                key_id: keyId,
                model: selected.id,
                free: !isPaid,
              })
            }
          />
        </>
      ) : null}
    </View>
  );
}

/**
 * "Your key is ready": the one time the full key is shown, with the base URL
 * and the lines to paste into each agent. Leaving this screen is final — the
 * backend kept only a hash.
 */
const AiApiKeyReady = ({
  secret,
  baseUrl,
  model,
  models,
  paysByCard = false,
  onDone,
  onOpenGuide,
}: {
  secret: string;
  baseUrl: string;
  model: string;
  /** Every model the key can call, for agents whose config lists them. */
  models: AiApiModel[];
  /** Usage is taken from card credits, not the Wallet. */
  paysByCard?: boolean;
  onDone: () => void;
  onOpenGuide: () => void;
}) => {
  const keyId = useAiApiRevealStore(state => state.keyId);
  const owner = useAiApiRevealStore(state => state.userId);
  const { data, isError, refetch } = useAiApiFirstRequest(keyId, owner);
  const first = data?.firstRequest;
  const { isDesktop } = useDimension();
  const setup = (
    <ReplayMask>
      <View className="gap-5 px-4">
        <View className="items-center gap-2">
          <AiApiIconTile size={56} tone="brand">
            <CircleCheck size={28} color={AI_API_BRAND} strokeWidth={AI_API_ICON_STROKE} />
          </AiApiIconTile>
          <Text className="mt-1 text-[24px] font-semibold text-white">Your key is ready</Text>
          <Text className="text-center text-[15px] leading-[21px] text-white/60">
            Copy it now. For your safety, we only show it once.
          </Text>
        </View>

        <View className="gap-3.5 rounded-twice bg-card p-4">
          <AiApiCopyField
            label="API key"
            value={secret}
            onCopied={() => track(TRACKING_EVENTS.AI_API_KEY_COPIED)}
          />
          <View className="h-px bg-white/[0.08]" />
          <AiApiCopyField label="Base URL" value={`${baseUrl}/v1`} />
        </View>

        {!first && (
          <FirstCall
            key={keyId}
            secret={secret}
            baseUrl={baseUrl}
            model={model}
            models={models}
            keyId={keyId}
            paysByCard={paysByCard}
          />
        )}

        <View className="gap-3">
          <Text className="text-[16px] font-semibold text-white">Set up your agent</Text>
          <AiApiSetupGuide baseUrl={baseUrl} apiKey={secret} model={model} models={models} />
          <Pressable
            accessibilityRole="link"
            onPress={onOpenGuide}
            className="flex-row items-center gap-1.5 self-start active:opacity-70"
          >
            <Text className="text-[14px] font-medium text-brand">Full setup guide</Text>
            <ArrowUpRight size={14} color={AI_API_BRAND} strokeWidth={AI_API_ICON_STROKE} />
          </Pressable>
        </View>
      </View>
    </ReplayMask>
  );
  return (
    <View className="w-full gap-5 md:shrink md:gap-3">
      {isDesktop ? <ScrollView className="shrink">{setup}</ScrollView> : setup}
      <View className="gap-3 px-4">
        <View
          accessibilityLiveRegion="polite"
          className="flex-row items-center gap-3 rounded-2xl px-4 py-3.5"
          style={{ backgroundColor: first ? 'rgba(148,242,127,0.1)' : 'rgba(255,193,88,0.1)' }}
        >
          {first ? (
            <CircleCheck size={20} color={AI_API_BRAND} />
          ) : (
            <ActivityIndicator color="#FFC158" size="small" />
          )}
          <View className="flex-1 gap-1">
            <Text
              className="text-[15px] font-medium"
              style={{ color: first ? AI_API_BRAND : '#FFC158' }}
            >
              {first
                ? 'Connected. Your first request arrived.'
                : isError
                  ? 'Couldn’t check the connection'
                  : 'Waiting for your first request'}
            </Text>
            {first ? (
              <Text className="text-[13px] text-white/60">
                {models.find(m => m.id === first.model)?.name ?? first.model} ·{' '}
                {first.tokens.toLocaleString()} tokens · {formatAiApiTokenPrice(first.billedUsd)}
              </Text>
            ) : isError ? (
              <Pressable accessibilityRole="button" onPress={() => refetch()}>
                <Text className="text-[13px] text-white">Try again</Text>
              </Pressable>
            ) : (
              <Text className="text-[13px] text-white/60">
                This turns green when your first request succeeds.
              </Text>
            )}
          </View>
        </View>
        <Button variant="brand" onPress={onDone} className="mt-2 h-[52px] rounded-full">
          <Text className="text-[16px] font-bold text-black">
            {first ? 'See my usage' : 'I’ve saved my key'}
          </Text>
        </Button>
      </View>
    </View>
  );
};

export default AiApiKeyReady;
