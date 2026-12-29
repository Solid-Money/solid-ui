import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { type Href, Redirect, router } from 'expo-router';
import Head from 'expo-router/head';

import AiApiDesktop from '@/components/AiApi/AiApiDesktop';
import AiApiHeader from '@/components/AiApi/AiApiHeader';
import AiApiIntroModels from '@/components/AiApi/AiApiIntroModels';
import AiKeyFirstDashboard from '@/components/AiApi/keyFirst/AiKeyFirstDashboard';
import AiKeyFirstSheet, { type AiKeyFirstView } from '@/components/AiApi/keyFirst/AiKeyFirstSheet';
import { useAiKeyFirstPage } from '@/components/AiApi/keyFirst/useAiKeyFirstPage';
import { useAiKeyOverview } from '@/components/AiApi/keyFirst/useAiKeyOverview';
import { Text } from '@/components/ui/text';
import { path } from '@/constants/path';
import { useDimension } from '@/hooks/useDimension';
import { CAN_BUY_AI_API_CREDITS } from '@/lib/aiApiCredits';
import { setBrowserAiKey, useBrowserAiKey } from '@/lib/aiKeyBrowser';
import { canRetryAiKey } from '@/lib/api/ai-key';

/** The key this browser holds: its balance, what it has used, and topping it up. */
export default function AiApi3Dashboard() {
  const { isDesktop } = useDimension();
  const secret = useBrowserAiKey();
  const page = useAiKeyFirstPage();
  const { data: overview, error, refetch } = useAiKeyOverview(secret);
  const [view, setView] = useState<AiKeyFirstView | null>(null);

  if (!CAN_BUY_AI_API_CREDITS) return <Redirect href={path.ONBOARDING} />;

  const landing = () => router.replace(path.AI_KEY_FIRST);
  const intro = (section: string) =>
    router.replace(`${String(path.AI_KEY_FIRST)}?section=${section}` as Href);
  // Refused, not merely unreachable: replaced from an emailed link, or deleted.
  const gone = !!error && !canRetryAiKey(error);

  let content;
  if (secret === null) {
    content = <Redirect href={path.AI_KEY_FIRST} />;
  } else if (gone || (error && !overview)) {
    content = (
      <View className="flex-1 items-center justify-center gap-6 px-6">
        <Text className="max-w-[420px] text-center text-lg text-white">
          {gone
            ? 'This key no longer works. It may have been replaced from a link sent to your email.'
            : 'We couldn’t load your key.'}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => (gone ? setView('find') : void refetch())}
        >
          <Text className="font-semibold text-brand">{gone ? 'Find my key' : 'Try again'}</Text>
        </Pressable>
        {gone ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setBrowserAiKey(null);
              landing();
            }}
          >
            <Text className="text-white">Start again with a new key</Text>
          </Pressable>
        ) : null}
      </View>
    );
  } else if (!overview || page.isLoading) {
    content = <ActivityIndicator className="flex-1" color="#94F27F" />;
  } else {
    const dashboard = (
      <AiKeyFirstDashboard
        overview={overview}
        desktop={isDesktop}
        onTopUp={() => setView('top-up')}
        onSetup={() => setView('setup')}
        onHowItWorks={() => intro('steps')}
      />
    );
    content =
      isDesktop && page.terms ? (
        <AiApiDesktop
          offer={page.terms}
          standalone
          keyFirst
          pay="card"
          loginLabel="Sign out"
          onLogin={() => setView('remove')}
          onSetup={() => setView('setup')}
          onShowIntro={intro}
          dashboard={dashboard}
        />
      ) : (
        <ScrollView className="flex-1" contentContainerClassName="pb-12 pt-4">
          <View className="mx-auto w-full max-w-lg gap-5">
            <AiApiHeader
              compact
              title="AI agents"
              onBack={landing}
              right={
                <Pressable accessibilityRole="button" onPress={() => setView('remove')}>
                  <Text className="font-medium text-brand">Sign out</Text>
                </Pressable>
              }
            />
            {dashboard}
            {page.terms ? (
              <View className="px-4">
                <AiApiIntroModels
                  models={page.terms.models}
                  freeRequestsPerDay={page.terms.freeRequestsPerDay}
                  cashbackRate={0}
                  isCapped={false}
                />
              </View>
            ) : null}
          </View>
        </ScrollView>
      );
  }

  return (
    <SafeAreaView className="flex-1 bg-background">
      <Head>
        <title>Solid AI API | Your key</title>
        <meta name="robots" content="noindex" />
      </Head>
      {content}
      <AiKeyFirstSheet
        view={view}
        onView={setView}
        secret={secret ?? null}
        optionsUsd={page.optionsUsd}
        setup={page.setup}
        onDashboard={() => setView(null)}
        onRemoved={landing}
      />
    </SafeAreaView>
  );
}
