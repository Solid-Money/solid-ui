import { useEffect, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import Head from 'expo-router/head';
import { useQuery } from '@tanstack/react-query';

import AiApiDesktop from '@/components/AiApi/AiApiDesktop';
import AiApiHeader from '@/components/AiApi/AiApiHeader';
import AiApiIntro, { AiApiIntroFooter } from '@/components/AiApi/AiApiIntro';
import { AI_API_HEADLINE } from '@/components/AiApi/aiApiPage';
import { AiKeyClaimed, AiKeyReplaced } from '@/components/AiApi/AiKeyResult';
import { AiKeyBuySheet, AiKeyManageSheet } from '@/components/AiApi/AiKeySheets';
import { Text } from '@/components/ui/text';
import { path } from '@/constants/path';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { useDimension } from '@/hooks/useDimension';
import { aiApiAdSource, campaignForAiKey } from '@/lib/aiApiAttribution';
import { CAN_BUY_AI_API_CREDITS } from '@/lib/aiApiCredits';
import { forgetAiKeyLinkToken, getAiKeyLinkToken, subscribeAiKeyLinkToken } from '@/lib/aiKeyLink';
import { track } from '@/lib/analytics';
import { aiApiBaseUrl, aiApiSetupModel, fetchAiApiPricing } from '@/lib/api/ai-api';
import { fetchAiKeyOffer } from '@/lib/api/ai-key';
import { pushGetApiKeyClick } from '@/lib/gtm';

const SETUP_GUIDES = 'https://support.solid.xyz/';
const PAGE = '/ai-api-2';

const Notice = ({ children }: { children: string }) => (
  <View accessibilityLiveRegion="polite" className="w-full rounded-2xl bg-card px-4 py-3.5">
    <Text className="text-center text-[15px] text-white">{children}</Text>
  </View>
);

/**
 * The AI API page again, open to anyone: an email, a card, a key. Nothing here
 * needs or makes a Solid account, and it is the same page whoever is signed in.
 * `/ai` and the signed-in AI API pay from the Wallet only.
 *
 * Also where Stripe and the emailed key link return to.
 */
export default function AiApi2Page() {
  const { isDesktop } = useDimension();
  const { session_id: sessionId, credits } = useLocalSearchParams<{
    session_id?: string;
    credits?: string;
  }>();
  const [sheet, setSheet] = useState<'buy' | 'manage' | null>(null);
  // Null while the page is rendered ahead of time, where there is no link.
  const replaceToken = useSyncExternalStore(subscribeAiKeyLinkToken, getAiKeyLinkToken, () => null);

  useEffect(() => {
    if (!CAN_BUY_AI_API_CREDITS) return;
    campaignForAiKey(undefined, aiApiAdSource(window.location.href));
  }, []);
  useEffect(() => {
    if (credits === 'cancelled') track(TRACKING_EVENTS.AI_KEY_CHECKOUT_CANCELLED);
  }, [credits]);

  const pricing = useQuery({
    queryKey: ['ai-api-public-pricing'],
    queryFn: fetchAiApiPricing,
    enabled: CAN_BUY_AI_API_CREDITS,
    staleTime: 60_000,
    refetchInterval: 60_000,
    retry: 1,
  });
  const offer = useQuery({
    queryKey: ['ai-key-offer'],
    queryFn: fetchAiKeyOffer,
    enabled: CAN_BUY_AI_API_CREDITS,
    staleTime: 60_000,
    retry: 1,
  });

  // The app stores don't let an app sell this by card.
  if (!CAN_BUY_AI_API_CREDITS) return <Redirect href={path.ONBOARDING} />;

  const canBuy = !!offer.data?.available;
  const optionsUsd = canBuy ? (offer.data?.optionsUsd ?? []) : [];
  const buy = () => {
    track(TRACKING_EVENTS.AI_API_GET_KEY_PRESSED, { source: 'ai-api-2', key_count: 0 });
    pushGetApiKeyClick();
    setSheet('buy');
  };
  const manage = () => setSheet('manage');
  const openGuides = () => void Linking.openURL(SETUP_GUIDES).catch(() => undefined);
  const done = () => {
    forgetAiKeyLinkToken();
    router.replace(PAGE);
  };

  const { data } = pricing;
  const setup = {
    baseUrl: aiApiBaseUrl(data),
    model: aiApiSetupModel(data ? { defaultModel: null, models: data.models } : null),
    models: data?.models ?? [],
    onDone: done,
    onManage: manage,
  };
  const notice =
    credits === 'success'
      ? 'Payment received. Your credits are added within a minute.'
      : credits === 'cancelled'
        ? 'Payment cancelled. You weren’t charged.'
        : null;

  let content;
  if (replaceToken) {
    content = <AiKeyReplaced {...setup} key={replaceToken} token={replaceToken} />;
  } else if (sessionId) {
    content = <AiKeyClaimed {...setup} sessionId={sessionId} />;
  } else if (pricing.isLoading || offer.isLoading) {
    content = <ActivityIndicator className="flex-1" color="#94F27F" />;
  } else if (!data?.available || !data.models.length || !canBuy) {
    content = (
      <View className="flex-1 items-center justify-center gap-6 px-6">
        <Text className="text-center text-lg text-white">
          {data && offer.data
            ? 'New keys are unavailable right now.'
            : 'We couldn’t load the page.'}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            void pricing.refetch();
            void offer.refetch();
          }}
        >
          <Text className="font-semibold text-brand">Try again</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={manage}>
          <Text className="text-white">Manage your key</Text>
        </Pressable>
      </View>
    );
  } else {
    // Credits earn no cashback, so the page is given none to show.
    const terms = {
      ...data,
      cashbackTier: '',
      cashbackRate: 0,
      cashbackMonthlyCapUsd: 0,
    };
    content = isDesktop ? (
      <AiApiDesktop
        offer={terms}
        standalone
        pay="card"
        onCreate={buy}
        onLogin={manage}
        onSetup={openGuides}
        notice={notice ? <Notice>{notice}</Notice> : null}
      />
    ) : (
      <>
        <ScrollView className="flex-1" contentContainerClassName="pb-12 pt-4">
          <View className="mx-auto w-full max-w-lg gap-4">
            <AiApiHeader
              compact
              title="AI agents"
              onBack={() => void Linking.openURL('https://www.solid.xyz').catch(() => undefined)}
              right={
                <Pressable accessibilityRole="button" onPress={manage}>
                  <Text className="font-medium text-brand">Manage</Text>
                </Pressable>
              }
            />
            {notice ? (
              <View className="px-4">
                <Notice>{notice}</Notice>
              </View>
            ) : null}
            <AiApiIntro
              {...terms}
              standalone
              pay="card"
              settlementDays={data.cashbackSettlementDays}
              billingTokens={[]}
              onOpenSetup={openGuides}
            />
          </View>
        </ScrollView>
        <AiApiIntroFooter label="Get API key" onPress={buy} />
      </>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-background">
      <Head>
        <title>{`Solid AI API | ${AI_API_HEADLINE}`}</title>
      </Head>
      {content}
      <AiKeyBuySheet
        isOpen={sheet === 'buy'}
        onOpenChange={open => setSheet(open ? 'buy' : null)}
        optionsUsd={optionsUsd}
        inviteOnly={!!offer.data?.inviteOnly}
      />
      <AiKeyManageSheet
        isOpen={sheet === 'manage'}
        onOpenChange={open => setSheet(open ? 'manage' : null)}
        optionsUsd={optionsUsd}
      />
    </SafeAreaView>
  );
}
