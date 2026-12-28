import { useEffect } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Redirect, router } from 'expo-router';
import Head from 'expo-router/head';
import { useQuery } from '@tanstack/react-query';

import AiApiDesktop from '@/components/AiApi/AiApiDesktop';
import AiApiHeader from '@/components/AiApi/AiApiHeader';
import AiApiIntro, { AiApiIntroFooter } from '@/components/AiApi/AiApiIntro';
import { AI_API_HEADLINE } from '@/components/AiApi/aiApiPage';
import { Text } from '@/components/ui/text';
import { path } from '@/constants/path';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { useDimension } from '@/hooks/useDimension';
import { track } from '@/lib/analytics';
import { fetchAiApiPricing } from '@/lib/api/ai-api';
import { pushGetApiKeyClick } from '@/lib/gtm';
import { useUserStore } from '@/store/useUserStore';

/** Public entry point. Only the normal protected route can fetch keys or charge a Wallet. */
export default function AiPage() {
  const { isDesktop } = useDimension();
  const hydrated = useUserStore(state => state._hasHydrated);
  const signedIn = useUserStore(state => state.users.some(user => user.selected));
  const known = useUserStore(state => state.users.length > 0);
  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ['ai-api-public-pricing'],
    queryFn: fetchAiApiPricing,
    enabled: hydrated && !signedIn,
    staleTime: 60_000,
    refetchInterval: 60_000,
    retry: 1,
  });
  const liveHandoff =
    process.env.EXPO_PUBLIC_AI_LIVE_HANDOFF === 'true' &&
    typeof window !== 'undefined' &&
    ['localhost', '127.0.0.1'].includes(window.location.hostname);
  const estimate = liveHandoff && process.env.EXPO_PUBLIC_AI_ESTIMATE === 'true';
  const start = (create: boolean) => {
    if (liveHandoff) {
      window.location.assign('https://app.solid.xyz/rewards/ai-api' + (create ? '?create=1' : ''));
      return;
    }
    useUserStore
      .getState()
      .setRedirectFrom(create ? `${path.AI_API}?create=1` : String(path.AI_API));
    if (create) {
      track(TRACKING_EVENTS.AI_API_GET_KEY_PRESSED, { source: 'public', key_count: 0 });
      pushGetApiKeyClick();
    }
    router.push(known ? path.WELCOME : create ? path.SIGNUP_EMAIL : path.ONBOARDING);
  };
  const login = () => start(false);
  const create = () => start(true);
  const setup = () =>
    liveHandoff
      ? window.location.assign('https://app.solid.xyz/rewards/ai-api-setup')
      : router.push(path.AI_API_SETUP);
  const tier =
    data?.cashbackTiers.find(t => t.tier.toLowerCase() === 'core') ?? data?.cashbackTiers[0];

  const offer =
    data?.available && tier && data.models.length
      ? {
          ...data,
          cashbackTier: tier.tier,
          cashbackRate: tier.rate,
          cashbackMonthlyCapUsd: tier.monthlyCapUsd,
        }
      : null;
  // The price table mounts after the browser has tried to follow the sitelink.
  const showPrices = hydrated && !signedIn && !isLoading && !!offer;
  useEffect(() => {
    if (!showPrices || typeof document === 'undefined') return;
    if (['#ai-models', '#pricing'].includes(window.location.hash)) {
      document.getElementById('ai-models')?.scrollIntoView({ block: 'start' });
    }
  }, [showPrices]);
  if (hydrated && signedIn) return <Redirect href={path.AI_API} />;
  return (
    <SafeAreaView className="flex-1 bg-background">
      <Head>
        <title>{`Solid AI API | ${AI_API_HEADLINE}`}</title>
      </Head>
      {liveHandoff ? (
        <Text className="bg-card px-3 py-2 text-center text-[12px] text-white/80">
          {estimate
            ? 'Estimate only · Public seller data · Review live Solid rates before creating a key'
            : 'Local preview · Live Core prices · Account actions open on app.solid.xyz'}
        </Text>
      ) : null}
      {!hydrated || isLoading ? (
        <ActivityIndicator className="flex-1" color="#94F27F" />
      ) : !offer ? (
        <View className="flex-1 items-center justify-center gap-6 px-6">
          <Text className="text-center text-lg text-white">
            {data ? 'Solid AI is currently unavailable.' : 'We couldn’t load the model prices.'}
          </Text>
          <Pressable accessibilityRole="button" disabled={isFetching} onPress={() => refetch()}>
            <Text className="font-semibold text-brand">
              {isFetching ? 'Checking…' : 'Try again'}
            </Text>
          </Pressable>
          <Pressable accessibilityRole="link" onPress={login}>
            <Text className="text-white">Log in to Solid</Text>
          </Pressable>
        </View>
      ) : isDesktop ? (
        <AiApiDesktop offer={offer} onCreate={create} onLogin={login} onSetup={setup} />
      ) : (
        <>
          <ScrollView className="flex-1" contentContainerClassName="pb-12 pt-4">
            <View className="mx-auto w-full max-w-lg gap-4">
              <AiApiHeader
                compact
                title="AI agents"
                onBack={() =>
                  router.canGoBack() ? router.back() : router.replace(path.ONBOARDING)
                }
                right={
                  <Pressable accessibilityRole="link" onPress={login}>
                    <Text className="font-medium text-brand">Log in</Text>
                  </Pressable>
                }
              />
              <AiApiIntro
                {...offer}
                settlementDays={offer.cashbackSettlementDays}
                billingTokens={['USDC']}
                onOpenSetup={setup}
              />
            </View>
          </ScrollView>
          <AiApiIntroFooter label="Get API key" onPress={create} />
        </>
      )}
    </SafeAreaView>
  );
}
