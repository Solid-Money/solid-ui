import { type ReactNode, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { ArrowUpRight, Bot, Check, Eye, EyeOff } from 'lucide-react-native';

import { formatAiApiUsd } from '@/components/AiApi/aiApiFormat';
import { AI_API_DOCS_URL } from '@/components/AiApi/aiApiLinks';
import { formatAiApiAmount } from '@/components/AiApi/aiApiPage';
import {
  AI_API_BRAND,
  AI_API_ICON_STROKE,
  AiApiCopyField,
  AiApiCopyPill,
} from '@/components/AiApi/AiApiPrimitives';
import AiApiSetupGuide from '@/components/AiApi/AiApiSetupGuide';
import { guideModel, shortenKey } from '@/components/AiApi/aiApiSnippets';
import { Sheet } from '@/components/AiApi/AiKeySheets';
import ReplayMask from '@/components/Support/ReplayMask';
import { Text } from '@/components/ui/text';
import { path } from '@/constants/path';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { aiChatModels } from '@/lib/aiChat';
import { track } from '@/lib/analytics';
import { getAsset } from '@/lib/assets';
import { cn } from '@/lib/utils';

import { AI_WORKSPACE_APPS, type AiWorkspaceApp } from './aiWorkspaceApps';
import {
  MONO,
  webLink,
  WorkspaceButton,
  WorkspaceCopyButton,
  WorkspaceHeading,
  WorkspaceIconButton,
} from './AiWorkspaceParts';

import type { AiWorkspaceContext } from './AiWorkspace';

const AppMark = ({ app, size = 28 }: { app: AiWorkspaceApp; size?: number }) => (
  <View
    className="items-center justify-center rounded-full border border-white/[0.14]"
    style={{ width: size, height: size, backgroundColor: app.color }}
  >
    {app.mark ? (
      <Image
        source={getAsset(app.mark)}
        style={{ width: size * 0.56, height: size * 0.56 }}
        contentFit="contain"
      />
    ) : (
      <Bot size={size * 0.58} color="#111111" strokeWidth={AI_API_ICON_STROKE} />
    )}
  </View>
);

const Step = ({
  mark,
  title,
  body,
  green = false,
  children,
}: {
  mark: ReactNode;
  title: string;
  body: string;
  /** For an offer. */
  green?: boolean;
  children?: ReactNode;
}) => (
  <View className="gap-3.5">
    <View className="flex-row gap-3">
      <View
        className={cn(
          'h-7 w-7 items-center justify-center rounded-full',
          typeof mark === 'string' ? 'bg-white/[0.08]' : 'bg-brand/15',
        )}
      >
        {typeof mark === 'string' ? (
          <Text className="text-[14px] font-semibold text-white">{mark}</Text>
        ) : (
          mark
        )}
      </View>
      <View className="flex-1 gap-0.5 pt-0.5">
        <Text className="text-[17px] font-semibold text-white">{title}</Text>
        <Text
          className="text-[14px] leading-5"
          style={{ color: green ? AI_API_BRAND : 'rgba(255,255,255,0.6)' }}
        >
          {body}
        </Text>
      </View>
    </View>
    {children}
  </View>
);

const Field = ({
  label,
  value,
  copy,
  desktop,
  action,
  onCopied,
}: {
  label: string;
  value: string;
  copy: string;
  desktop: boolean;
  action?: ReactNode;
  onCopied?: () => void;
}) => (
  <View className="min-w-[260px] flex-1 flex-row items-center gap-2 rounded-2xl bg-[#262626] py-3.5 pl-[18px] pr-3.5">
    <View className="flex-1 gap-1">
      <Text className="text-[13px] text-white/60">{label}</Text>
      <Text className={cn('text-[14px] leading-5 text-white', MONO)} selectable>
        {value}
      </Text>
    </View>
    {action}
    {desktop ? (
      <AiApiCopyPill text={copy} accessibilityLabel={`Copy ${label}`} onCopied={onCopied} />
    ) : (
      <WorkspaceCopyButton size="large" text={copy} label={`Copy ${label}`} onCopied={onCopied} />
    )}
  </View>
);

const Guide = ({
  app,
  onApp,
  context: { secret, baseUrl, models },
}: {
  app: AiWorkspaceApp;
  /** Another app was picked in the guide's own tabs. */
  onApp: (app: AiWorkspaceApp) => void;
  context: AiWorkspaceContext;
}) => {
  // Agents only talk to these, and one lists every model it is given.
  const chatModels = aiChatModels(models);
  const { guide } = app;
  return (
    <ReplayMask>
      <View className="gap-5">
        <View className="flex-row items-center gap-3">
          <AppMark app={app} size={36} />
          <Text
            accessibilityRole="header"
            className="flex-1 pr-10 text-[20px] font-semibold text-white"
          >
            {app.id === 'other' ? 'Connect another app' : `Connect ${app.label}`}
          </Text>
        </View>
        {'agent' in guide ? (
          <AiApiSetupGuide
            baseUrl={baseUrl}
            apiKey={secret}
            model={agent => guideModel(chatModels, agent)}
            models={chatModels}
            initialAgent={guide.agent}
            onAgent={agent => {
              const picked = AI_WORKSPACE_APPS.find(
                item => 'agent' in item.guide && item.guide.agent === agent,
              );
              if (picked) onApp(picked);
            }}
            steady
          />
        ) : (
          <>
            <View className="gap-3">
              {guide.steps.map((step, index) => (
                <View key={step} className="flex-row gap-3">
                  <Text className="w-4 text-[15px] font-semibold text-brand">{index + 1}</Text>
                  <Text className="flex-1 text-[15px] leading-[22px] text-white/80">{step}</Text>
                </View>
              ))}
            </View>
            <View className="gap-3.5 rounded-twice bg-[#262626] p-4">
              <AiApiCopyField label="Base URL" value={`${baseUrl}/v1`} />
              <View className="h-px bg-white/[0.08]" />
              <AiApiCopyField
                label="API key"
                value={secret}
                display={shortenKey(secret)}
                onCopied={() => track(TRACKING_EVENTS.AI_API_KEY_COPIED)}
              />
              {guide.needsModel ? (
                <>
                  <View className="h-px bg-white/[0.08]" />
                  <AiApiCopyField label="Model ID" value={guideModel(chatModels)} />
                </>
              ) : null}
            </View>
          </>
        )}
      </View>
    </ReplayMask>
  );
};

/** Get connected: the key, a balance to run on, and the app it goes in. */
const AiWorkspaceOverview = ({
  context,
  notices,
}: {
  context: AiWorkspaceContext;
  notices: ReactNode;
}) => {
  const { secret, baseUrl, funded, overview, methods, desktop, onTopUp } = context;
  const [shown, setShown] = useState(false);
  const [open, setOpen] = useState(false);
  // Stays drawn while the sheet slides away.
  const [app, setApp] = useState(AI_WORKSPACE_APPS[0]);
  /** The one it was opened on: its tabs then change `app` in place. */
  const [opened, setOpened] = useState(app.id);
  const used = !!overview.key.firstUsedAt;
  let turnedOn = `${formatAiApiUsd(overview.balanceUsd)} is ready to use in chat and in your apps.`;
  if (used) turnedOn = 'Your key has made its first request. You’re connected.';
  const bonus = overview.firstTopUpBonus;
  let topUp = methods.crypto
    ? 'Card, crypto or your Solid balance. From $10.'
    : 'Pay by card. From $10.';
  if (bonus) {
    topUp = `Start at $10. Get ${formatAiApiAmount(bonus.bonusUsd)} in extra API credit on your first top-up of ${formatAiApiAmount(bonus.minimumUsd)} or more.`;
  }
  // Under the text on a phone, across the whole card.
  const action = desktop ? undefined : 'w-full';

  return (
    <ScrollView className="flex-1" contentContainerClassName="px-4 pb-14 pt-5 md:px-10 md:pt-11">
      <View className="mx-auto w-full max-w-[960px] gap-6">
        <WorkspaceHeading title="Overview" body="Use any AI model in your own apps." />
        {notices}
        <View className="gap-7 rounded-3xl bg-card p-[18px] md:p-7">
          <Step
            mark="1"
            title="Copy your API key"
            body="Paste it into the app you want to connect."
          >
            <ReplayMask>
              <View className="flex-row flex-wrap gap-2.5">
                <Field
                  label="API key"
                  value={shown ? secret : shortenKey(secret)}
                  copy={secret}
                  desktop={desktop}
                  onCopied={() => track(TRACKING_EVENTS.AI_API_KEY_COPIED)}
                  action={
                    <WorkspaceIconButton
                      label={shown ? 'Hide your API key' : 'Show your API key'}
                      onPress={() => setShown(!shown)}
                    >
                      {shown ? <EyeOff size={16} color="white" /> : <Eye size={16} color="white" />}
                    </WorkspaceIconButton>
                  }
                />
                <Field
                  label="Base URL"
                  value={`${baseUrl}/v1`}
                  copy={`${baseUrl}/v1`}
                  desktop={desktop}
                />
              </View>
            </ReplayMask>
          </Step>
          <View className="flex-row flex-wrap items-center justify-between gap-4">
            <View className="min-w-[220px] flex-1">
              {funded ? (
                <Step
                  mark={<Check size={16} color={AI_API_BRAND} />}
                  title="Your key is on"
                  body={turnedOn}
                />
              ) : overview.paused ? (
                <Step
                  mark="2"
                  title="Your keys are paused"
                  body="Contact support to switch them on again."
                />
              ) : (
                <Step mark="2" title="Top up to switch your key on" body={topUp} green={!!bonus} />
              )}
            </View>
            {funded ? (
              <WorkspaceButton
                label="Start a chat"
                className={action}
                onPress={() => router.replace(path.AI_KEY_CHAT)}
              />
            ) : overview.paused ? null : (
              <WorkspaceButton primary label="Top up" className={action} onPress={onTopUp} />
            )}
          </View>
          <Step mark="3" title="Choose your app" body="Each guide shows where the key goes.">
            <View className="-m-[5px] flex-row flex-wrap">
              {AI_WORKSPACE_APPS.map(item => (
                <View key={item.id} className="w-1/2 p-[5px] lg:w-1/4">
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${item.label} guide`}
                    onPress={() => {
                      track(TRACKING_EVENTS.AI_KEY_GUIDE_OPENED, { app: item.id });
                      setApp(item);
                      setOpened(item.id);
                      setOpen(true);
                    }}
                    className="min-h-[48px] flex-row items-center gap-2.5 rounded-[14px] bg-[#262626] px-2.5 py-2 active:opacity-70 web:hover:bg-[#2E2E2E]"
                  >
                    <AppMark app={item} />
                    <Text className="flex-1 text-[14px] font-medium text-white" numberOfLines={1}>
                      {item.label}
                    </Text>
                    {desktop ? <ArrowUpRight size={14} color="white" opacity={0.4} /> : null}
                  </Pressable>
                </View>
              ))}
            </View>
          </Step>
        </View>
        <View className="flex-row flex-wrap items-center justify-between gap-3 md:px-7">
          <Text className="text-[14px] leading-5 text-white/60">
            Using another app or building your own? Anything that takes a custom base URL works.
          </Text>
          <Pressable {...webLink(AI_API_DOCS_URL)} className="flex-row items-center gap-1.5">
            <Text className="text-[14px] font-semibold text-brand">Read the docs</Text>
            <ArrowUpRight size={14} color={AI_API_BRAND} />
          </Pressable>
        </View>
      </View>
      <Sheet
        title={`Connect ${app.label}`}
        contentKey="ai-workspace-guide"
        isOpen={open}
        onOpenChange={setOpen}
        maxWidth={560}
      >
        <Guide key={opened} app={app} onApp={setApp} context={context} />
      </Sheet>
    </ScrollView>
  );
};

export default AiWorkspaceOverview;
