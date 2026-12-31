import { useEffect, useState, useSyncExternalStore } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { type Href, Redirect, router, useLocalSearchParams } from 'expo-router';
import Head from 'expo-router/head';

import AiApiDesktop, { type AiApiSection } from '@/components/AiApi/AiApiDesktop';
import AiApiHeader from '@/components/AiApi/AiApiHeader';
import AiApiIntro, { AiApiIntroFooter } from '@/components/AiApi/AiApiIntro';
import { AI_API_HEADLINE, type AiApiOffer } from '@/components/AiApi/aiApiPage';
import { AiKeyReplaced } from '@/components/AiApi/AiKeyResult';
import AiKeyFirstSheet, { type AiKeyFirstView } from '@/components/AiApi/keyFirst/AiKeyFirstSheet';
import { useAiKeyFirstPage } from '@/components/AiApi/keyFirst/useAiKeyFirstPage';
import { Text } from '@/components/ui/text';
import { path } from '@/constants/path';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { useDimension } from '@/hooks/useDimension';
import { readAiKeyReturn, withCredits } from '@/lib/aiAgentSignIn';
import { aiApiAdSource, campaignForAiKey } from '@/lib/aiApiAttribution';
import { CAN_BUY_AI_API_CREDITS } from '@/lib/aiApiCredits';
import { waitingAiChat } from '@/lib/aiChat';
import { forgetAiKeyTopUp, setBrowserAiKey, useBrowserAiKey } from '@/lib/aiKeyBrowser';
import { forgetAiKeyLinkToken, getAiKeyLinkToken, subscribeAiKeyLinkToken } from '@/lib/aiKeyLink';
import { track } from '@/lib/analytics';
import { pushGetApiKeyClick } from '@/lib/gtm';

const SETUP_GUIDES = 'https://support.solid.xyz/';
const NO_TERMS_YET: AiApiOffer = {
  models: [],
  cashbackTiers: [],
  cashbackRate: 0,
  cashbackTier: '',
  cashbackMonthlyCapUsd: 0,
  cashbackSettlementDays: 0,
};
/** What the workspace can ask to open here. */
const SECTIONS: AiApiSection[] = ['models', 'steps', 'questions'];

/**
 * The AI API page with the key first: an email and the link sent to it open an
 * account with a key and no credits (`/ai-api-3/account`), topped up after.
 *
 * `/ai` pays from the Wallet and `/ai-api-2` sells the key; both are untouched
 * by this one. Stripe and the emailed key link return here.
 */
export default function AiApi3Page() {
  const { isDesktop } = useDimension();
  const {
    credits,
    section,
    view: asked,
  } = useLocalSearchParams<{
    credits?: string;
    section?: string;
    /** Sent by this page's small web version (web/ai-landing), which has no sheets. */
    view?: string;
  }>();
  const secret = useBrowserAiKey();
  const replaceToken = useSyncExternalStore(subscribeAiKeyLinkToken, getAiKeyLinkToken, () => null);
  const page = useAiKeyFirstPage();
  const [view, setView] = useState<AiKeyFirstView | null>(asked === 'find' ? 'find' : null);

  useEffect(() => {
    if (!CAN_BUY_AI_API_CREDITS) return;
    campaignForAiKey(undefined, aiApiAdSource(window.location.href));
  }, []);
  useEffect(() => {
    if (credits === 'cancelled') {
      forgetAiKeyTopUp();
      track(TRACKING_EVENTS.AI_KEY_CHECKOUT_CANCELLED);
    }
  }, [credits]);
  // Stripe returns here; the workspace shows what came of it. To the chat, when
  // a question there was waiting for the money, or back to approving an agent
  // when the top up was started there (that page forgets it).
  const returned = (credits === 'success' || credits === 'cancelled') && !!secret;
  useEffect(() => {
    if (!returned || !credits) return;
    const agentPage = readAiKeyReturn();
    if (agentPage) return router.replace(withCredits(agentPage, credits) as Href);
    const back = waitingAiChat() ? path.AI_KEY_CHAT : path.AI_KEY_DASHBOARD;
    router.replace(`${String(back)}?credits=${credits}` as Href);
  }, [credits, returned]);

  // The app stores don't let an app sell this by card.
  if (!CAN_BUY_AI_API_CREDITS) return <Redirect href={path.ONBOARDING} />;

  const dashboard = () => {
    setView(null);
    router.replace(path.AI_KEY_DASHBOARD);
  };
  const create = () => {
    // Someone with a key goes to it: a second would strand the first's credits.
    if (secret) return dashboard();
    track(TRACKING_EVENTS.AI_API_GET_KEY_PRESSED, { source: 'ai-api-3', key_count: 0 });
    pushGetApiKeyClick();
    router.push(path.AI_KEY_ACCOUNT);
  };
  const mine = () => (secret ? dashboard() : router.push(path.AI_KEY_ACCOUNT));
  const mineLabel = secret ? 'My key' : 'Log in';
  const guides = () => void Linking.openURL(SETUP_GUIDES).catch(() => undefined);
  let notice: string | null = null;
  if (credits === 'cancelled') notice = 'Payment cancelled. You weren’t charged.';
  else if (credits === 'success' && secret === null) {
    notice = 'Payment received. Log in with your email to see your balance.';
  }
  const noticeCard = notice ? (
    <View
      accessibilityLiveRegion="polite"
      className="w-full items-center gap-2 rounded-2xl bg-card px-4 py-3.5"
    >
      <Text className="text-center text-[15px] text-white">{notice}</Text>
    </View>
  ) : null;

  // The page and its button don't wait for the prices.
  const terms = (!page.isLoading && page.terms) || NO_TERMS_YET;
  let content;
  if (replaceToken) {
    content = (
      <AiKeyReplaced
        {...page.setup}
        key={replaceToken}
        token={replaceToken}
        onReplaced={setBrowserAiKey}
        onDone={() => {
          forgetAiKeyLinkToken();
          dashboard();
        }}
        onManage={() => {
          forgetAiKeyLinkToken();
          setView('find');
        }}
      />
    );
  } else if (
    !page.isLoading &&
    (!page.terms?.available || !page.terms.models.length || !page.canBuy)
  ) {
    content = (
      <View className="flex-1 items-center justify-center gap-6 px-6">
        <Text className="text-center text-lg text-white">
          {page.failed ? 'We couldn’t load the page.' : 'New keys are unavailable right now.'}
        </Text>
        <Pressable accessibilityRole="button" onPress={page.retry}>
          <Text className="font-semibold text-brand">Try again</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={mine}>
          <Text className="text-white">{mineLabel}</Text>
        </Pressable>
      </View>
    );
  } else if (isDesktop) {
    content = (
      <AiApiDesktop
        offer={terms}
        loadingModels={page.isLoading}
        standalone
        keyFirst
        crypto={page.methods.crypto}
        pay="card"
        loginLabel={mineLabel}
        onCreate={create}
        onLogin={mine}
        onSetup={guides}
        notice={noticeCard}
        initialSection={SECTIONS.find(name => name === section)}
      />
    );
  } else {
    content = (
      <>
        <ScrollView className="flex-1" contentContainerClassName="pb-12 pt-4">
          <View className="mx-auto w-full max-w-lg gap-4">
            <AiApiHeader
              compact
              title="AI agents"
              onBack={() => void Linking.openURL('https://www.solid.xyz').catch(() => undefined)}
              right={
                <Pressable accessibilityRole="button" onPress={mine}>
                  <Text className="font-medium text-brand">{mineLabel}</Text>
                </Pressable>
              }
            />
            {noticeCard ? <View className="px-4">{noticeCard}</View> : null}
            <AiApiIntro
              {...terms}
              loadingModels={page.isLoading}
              standalone
              keyFirst
              crypto={page.methods.crypto}
              pay="card"
              settlementDays={terms.cashbackSettlementDays}
              billingTokens={[]}
              onOpenSetup={guides}
            />
          </View>
        </ScrollView>
        <AiApiIntroFooter label="Get API key" onPress={create} />
      </>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-background">
      <Head>
        <title>{`Solid AI API | ${AI_API_HEADLINE}`}</title>
      </Head>
      {content}
      <AiKeyFirstSheet
        view={view}
        onView={setView}
        secret={secret ?? null}
        onDashboard={dashboard}
      />
    </SafeAreaView>
  );
}
