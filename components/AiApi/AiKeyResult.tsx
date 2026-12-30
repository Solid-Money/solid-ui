import { type ReactNode, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { useMutation, useQuery } from '@tanstack/react-query';
import { CircleCheck } from 'lucide-react-native';

import ReplayMask from '@/components/Support/ReplayMask';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { forgetAiKeyClaim, readAiKeyClaim } from '@/lib/aiKeyClaim';
import { track } from '@/lib/analytics';
import { aiKeyErrorMessage, canRetryAiKey, claimAiKey, replaceAiKey } from '@/lib/api/ai-key';
import { pushApiKeyCreated } from '@/lib/gtm';

import { formatAiApiUsd } from './aiApiFormat';
import { FirstCall } from './AiApiKeyReady';
import { AI_API_BRAND, AI_API_ICON_STROKE, AiApiCopyField, AiApiIconTile } from './AiApiPrimitives';
import AiApiSetupGuide from './AiApiSetupGuide';

import type { AiApiModel } from '@/lib/types/ai-api';

type Setup = { baseUrl: string; model: string; models: AiApiModel[] };

const Page = ({ children }: { children: ReactNode }) => (
  <ScrollView className="flex-1" contentContainerClassName="px-4 pb-16 pt-12">
    <View className="mx-auto w-full max-w-lg gap-6">{children}</View>
  </ScrollView>
);

const Heading = ({ title, body }: { title: string; body: string }) => (
  <View className="items-center gap-2">
    <Text accessibilityRole="header" className="text-center text-[24px] font-semibold text-white">
      {title}
    </Text>
    <Text className="text-center text-[15px] leading-[21px] text-white/60">{body}</Text>
  </View>
);

const Action = ({
  label,
  onPress,
  disabled,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) => (
  <Button
    variant="brand"
    onPress={onPress}
    disabled={disabled}
    className="h-[52px] w-full rounded-full"
  >
    <Text className="text-[16px] font-bold text-black">{label}</Text>
  </Button>
);

const Ready = ({
  secret,
  balanceUsd,
  baseUrl,
  model,
  models,
  onDone,
}: Setup & { secret: string; balanceUsd: number; onDone: () => void }) => (
  <Page>
    <ReplayMask>
      <View className="gap-6">
        <View className="items-center gap-3">
          <AiApiIconTile size={56} tone="brand">
            <CircleCheck size={28} color={AI_API_BRAND} strokeWidth={AI_API_ICON_STROKE} />
          </AiApiIconTile>
          <Heading
            title="Your key is ready"
            body={`It has ${formatAiApiUsd(Math.max(0, balanceUsd))} in credits. Copy it now and keep it somewhere safe.`}
          />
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
        <FirstCall
          secret={secret}
          baseUrl={baseUrl}
          model={model}
          models={models}
          keyId={null}
          paysByCard
        />
        <View className="gap-3">
          <Text className="text-[16px] font-semibold text-white">Set up your agent</Text>
          <AiApiSetupGuide baseUrl={baseUrl} apiKey={secret} model={model} models={models} />
        </View>
      </View>
    </ReplayMask>
    <Action label="I’ve saved my key" onPress={onDone} />
  </Page>
);

const Failed = ({
  message,
  onManage,
  onRetry,
}: {
  message: string;
  onManage: () => void;
  onRetry?: () => void;
}) => (
  <Page>
    <Heading title="We couldn’t open your key" body={message} />
    {onRetry ? <Action label="Try again" onPress={onRetry} /> : null}
    <Button variant="secondary" onPress={onManage} className="h-[52px] w-full rounded-full">
      <Text className="text-[16px] font-bold text-white">Email me a link instead</Text>
    </Button>
  </Page>
);

/** Back from Stripe: the key that was bought, as soon as the payment is through. */
export const AiKeyClaimed = ({
  sessionId,
  onDone,
  onManage,
  ...setup
}: Setup & { sessionId: string; onDone: () => void; onManage: () => void }) => {
  const claimToken = readAiKeyClaim(sessionId);
  const reported = useRef(false);
  const { data, error, refetch } = useQuery({
    queryKey: ['ai-key-claim', sessionId],
    enabled: !!claimToken,
    queryFn: async () => {
      try {
        return await claimAiKey({ sessionId, claimToken: claimToken! });
      } catch (failure) {
        throw new Error(await aiKeyErrorMessage(failure));
      }
    },
    refetchInterval: query => (query.state.data?.status === 'pending' ? 2000 : false),
    refetchOnWindowFocus: false,
    staleTime: Infinity,
    // The key lives no longer than this page.
    gcTime: 0,
    retry: 2,
  });
  const ready = data?.status === 'ready' ? data : null;

  useEffect(() => {
    if (!ready || reported.current) return;
    reported.current = true;
    track(TRACKING_EVENTS.AI_KEY_READY, { balance_usd: ready.balanceUsd });
    pushApiKeyCreated(sessionId);
  }, [ready, sessionId]);

  if (ready) {
    return (
      <Ready
        {...setup}
        secret={ready.secret}
        balanceUsd={ready.balanceUsd}
        onDone={() => {
          forgetAiKeyClaim(sessionId);
          onDone();
        }}
      />
    );
  }
  if (!claimToken) {
    return (
      <Failed
        message="This browser isn’t the one that paid. If you did pay, we can email you a link to your key."
        onManage={onManage}
      />
    );
  }
  if (error) {
    return <Failed message={error.message} onManage={onManage} onRetry={() => void refetch()} />;
  }
  return (
    <Page>
      <ActivityIndicator color={AI_API_BRAND} />
      <Heading title="Getting your key ready" body="Your payment is being confirmed. Stay here." />
    </Page>
  );
};

/** From the emailed link. Asks first: opening a link must not kill a working key. */
export const AiKeyReplaced = ({
  token,
  onDone,
  onManage,
  onReplaced,
  ...setup
}: Setup & {
  token: string;
  onDone: () => void;
  onManage: () => void;
  /** Given the new key as soon as there is one, for a page that remembers it. */
  onReplaced?: (secret: string) => void;
}) => {
  const [canRetry, setCanRetry] = useState(false);
  const replace = useMutation({
    mutationFn: async () => {
      try {
        return await replaceAiKey(token);
      } catch (failure) {
        setCanRetry(canRetryAiKey(failure));
        throw new Error(await aiKeyErrorMessage(failure));
      }
    },
    onSuccess: ({ secret }) => {
      track(TRACKING_EVENTS.AI_KEY_REPLACED);
      onReplaced?.(secret);
    },
    gcTime: 0,
  });

  if (replace.data) return <Ready {...setup} {...replace.data} onDone={onDone} />;
  if (replace.error) {
    return (
      <Failed
        message={replace.error.message}
        onManage={onManage}
        // Back to the question. A used or expired link needs a new one instead.
        onRetry={canRetry ? replace.reset : undefined}
      />
    );
  }
  return (
    <Page>
      <Heading
        title="Get a new key"
        body="Your credits move to the new key. The old one stops working right away."
      />
      <Action
        label={replace.isPending ? 'Making your key…' : 'Replace my key'}
        disabled={replace.isPending}
        onPress={() => replace.mutate()}
      />
    </Page>
  );
};
