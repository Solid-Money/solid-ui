import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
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
import { aiApiAdSource, campaignForAiKey } from '@/lib/aiApiAttribution';
import { CAN_BUY_AI_API_CREDITS } from '@/lib/aiApiCredits';
import { waitingAiChat } from '@/lib/aiChat';
import {
  forgetAiKeyTopUp,
  getBrowserAiKey,
  setBrowserAiKey,
  useBrowserAiKey,
} from '@/lib/aiKeyBrowser';
import { forgetAiKeyLinkToken, getAiKeyLinkToken, subscribeAiKeyLinkToken } from '@/lib/aiKeyLink';
import { track } from '@/lib/analytics';
import { aiKeyErrorMessage, createFreeAiKey } from '@/lib/api/ai-key';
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
 * The AI API page with the key first: one click makes a key with no credits,
 * and a card tops it up after. Making the key takes no account; topping it up
 * does, which `/ai-api-3/account` sees to.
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
  const [problem, setProblem] = useState<string | null>(null);
  const making = useRef(false);
  const [isMaking, setMaking] = useState(false);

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
  // a question there was waiting for the money.
  const returned = (credits === 'success' || credits === 'cancelled') && !!secret;
  useEffect(() => {
    if (!returned) return;
    const back = waitingAiChat() ? path.AI_KEY_CHAT : path.AI_KEY_DASHBOARD;
    router.replace(`${String(back)}?credits=${credits}` as Href);
  }, [credits, returned]);

  // The app stores don't let an app sell this by card.
  if (!CAN_BUY_AI_API_CREDITS) return <Redirect href={path.ONBOARDING} />;

  const dashboard = () => {
    setView(null);
    router.replace(path.AI_KEY_DASHBOARD);
  };
  const create = async () => {
    // Someone with a key goes to it: a second would strand the first's credits.
    if (secret) return dashboard();
    if (making.current) return;
    making.current = true;
    setMaking(true);
    setProblem(null);
    track(TRACKING_EVENTS.AI_API_GET_KEY_PRESSED, { source: 'ai-api-3', key_count: 0 });
    pushGetApiKeyClick();
    try {
      // No account to tie the ad to: the key is the owner.
      const made = await createFreeAiKey(campaignForAiKey('ai-key'));
      // They may have opened a key of their own meanwhile, which has the credits.
      if (getBrowserAiKey()) return;
      setBrowserAiKey(made.secret);
      track(TRACKING_EVENTS.AI_KEY_CREATED);
      router.push(path.AI_KEY_DASHBOARD);
    } catch (error) {
      track(TRACKING_EVENTS.AI_KEY_CREATE_FAILED);
      setProblem(await aiKeyErrorMessage(error));
    } finally {
      making.current = false;
      setMaking(false);
    }
  };
  const mine = () => (secret ? dashboard() : setView('find'));
  const guides = () => void Linking.openURL(SETUP_GUIDES).catch(() => undefined);
  const notice =
    problem ??
    (credits === 'cancelled'
      ? 'Payment cancelled. You weren’t charged.'
      : credits === 'success' && secret === null
        ? 'Payment received. This browser doesn’t have your key: choose “My key” to open it.'
        : isMaking
          ? 'Making your key…'
          : null);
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
          <Text className="text-white">My key</Text>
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
        pay="card"
        loginLabel="My key"
        onCreate={() => void create()}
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
                  <Text className="font-medium text-brand">My key</Text>
                </Pressable>
              }
            />
            {noticeCard ? <View className="px-4">{noticeCard}</View> : null}
            <AiApiIntro
              {...terms}
              loadingModels={page.isLoading}
              standalone
              keyFirst
              pay="card"
              settlementDays={terms.cashbackSettlementDays}
              billingTokens={[]}
              onOpenSetup={guides}
            />
          </View>
        </ScrollView>
        <AiApiIntroFooter label="Get API key" onPress={() => void create()} />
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
        optionsUsd={page.optionsUsd}
        onDashboard={dashboard}
      />
    </SafeAreaView>
  );
}
