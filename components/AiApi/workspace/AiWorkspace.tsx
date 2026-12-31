import { type ReactNode, useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, View } from 'react-native';
import Animated, { FadeInDown, SlideInLeft } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { type Href, Redirect, router, useLocalSearchParams } from 'expo-router';
import Head from 'expo-router/head';
import { useQuery } from '@tanstack/react-query';
import { CircleCheck, CirclePause, KeyRound, Menu, PanelLeft, X } from 'lucide-react-native';

import { aiApiKeepsMinimum, formatAiApiUsd } from '@/components/AiApi/aiApiFormat';
import { AI_API_AMBER, AI_API_BRAND, AiApiBanner } from '@/components/AiApi/AiApiPrimitives';
import AiKeyFirstSheet, { type AiKeyFirstView } from '@/components/AiApi/keyFirst/AiKeyFirstSheet';
import { firstTopUpBonusOnDeposit } from '@/components/AiApi/keyFirst/FirstTopUpBonus';
import { solidLoginReturn } from '@/components/AiApi/keyFirst/topUp/PayFromSolid';
import { paymentTime } from '@/components/AiApi/keyFirst/topUp/PayWithCrypto';
import TopUpSheet from '@/components/AiApi/keyFirst/topUp/TopUpSheet';
import { isDepositOver, useAiKeyDepositNotice } from '@/components/AiApi/keyFirst/useAiKeyDeposits';
import { useAiKeyFirstPage } from '@/components/AiApi/keyFirst/useAiKeyFirstPage';
import { needsAiLogin, useAiKeyOverview } from '@/components/AiApi/keyFirst/useAiKeyOverview';
import {
  type AiKeyPaymentState,
  useAiKeyPayment,
} from '@/components/AiApi/keyFirst/useAiKeyPayment';
import { Text } from '@/components/ui/text';
import { path } from '@/constants/path';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { useDimension } from '@/hooks/useDimension';
import { CAN_BUY_AI_API_CREDITS } from '@/lib/aiApiCredits';
import { useAiChats } from '@/lib/aiChat';
import { forgetAiKeyTopUp, useBrowserAiKey } from '@/lib/aiKeyBrowser';
import { track } from '@/lib/analytics';
import {
  type AiCryptoDeposit,
  type AiFirstTopUpBonus,
  type AiKeyOverview,
  type AiKeyPayMethods,
  canRetryAiKey,
  fetchOlderAiKeys,
} from '@/lib/api/ai-key';
import { cn } from '@/lib/utils';

import { ToAiLanding, WorkspaceButton, WorkspaceIconButton } from './AiWorkspaceParts';
import AiWorkspaceSidebar, {
  type AiWorkspaceOwner,
  type AiWorkspacePage,
  WorkspaceTabs,
} from './AiWorkspaceSidebar';

import type { AiApiModel } from '@/lib/types/ai-api';

const TITLES: Record<AiWorkspacePage, string> = {
  overview: 'Overview',
  keys: 'API keys',
  usage: 'Usage and payments',
  chat: 'Chat',
};

export interface AiWorkspaceContext {
  secret: string;
  overview: AiKeyOverview;
  /** Enough for a request: under the minimum, everything is refused. */
  funded: boolean;
  baseUrl: string;
  /** The model the setup guides name. */
  model: string;
  models: AiApiModel[];
  /** The ways to top up. */
  methods: AiKeyPayMethods;
  desktop: boolean;
  onTopUp: () => void;
}

/** Whether the menu is hidden, for as long as the page is open. */
let collapsedMenu = false;

const Notice = ({
  state,
  title,
  body,
  onClose,
}: {
  state: 'busy' | 'done' | 'plain';
  title?: string;
  body: string;
  /** Without it, the notice stays until there is news. */
  onClose?: () => void;
}) => (
  // Its look is on the inner view: on the web an animated one drops classes.
  <Animated.View key={state} entering={FadeInDown.duration(260)}>
    <View
      accessibilityLiveRegion="polite"
      className={cn(
        'flex-row items-center gap-3.5 rounded-[18px] py-3.5 pl-[18px] pr-3.5',
        state === 'plain' ? 'bg-card' : 'bg-brand/10',
      )}
    >
      {state === 'done' ? <CircleCheck size={22} color={AI_API_BRAND} /> : null}
      {state === 'busy' ? <ActivityIndicator size="small" color={AI_API_BRAND} /> : null}
      <View className="flex-1 gap-0.5">
        {title ? (
          <Text
            className="text-[16px] font-semibold"
            style={{ color: state === 'plain' ? '#FFFFFF' : AI_API_BRAND }}
          >
            {title}
          </Text>
        ) : null}
        <Text className="text-[14px] leading-5 text-white/70">{body}</Text>
      </View>
      {onClose ? (
        <WorkspaceIconButton bare label="Close" onPress={onClose}>
          <X size={18} color="white" opacity={0.6} />
        </WorkspaceIconButton>
      ) : null}
    </View>
  </Animated.View>
);

/** A card payment, on its way back from Stripe. */
const CardNotice = ({
  state,
  email,
  onClose,
}: {
  state: AiKeyPaymentState;
  email: string | null;
  onClose: () => void;
}) => {
  if (state.step === 'none') return null;
  if (state.step === 'added') {
    return (
      <Notice
        state="done"
        title={`${formatAiApiUsd(state.amountUsd + state.bonusUsd)} added`}
        body={
          state.bonusUsd
            ? `${formatAiApiUsd(state.amountUsd)} paid + ${formatAiApiUsd(state.bonusUsd)} first top-up bonus`
            : email
              ? `We sent your receipt to ${email}.`
              : 'Your key is on.'
        }
        onClose={onClose}
      />
    );
  }
  return state.slow ? (
    <Notice
      state="busy"
      title="Still waiting for Stripe"
      body="This can take a few minutes. Your balance updates by itself, and you won’t be charged twice."
    />
  ) : (
    <Notice state="busy" title="Confirming your payment" body="This usually takes a few seconds." />
  );
};

/** A payment to the account's own address, on its way into the balance. */
const DepositNotice = ({
  deposit,
  offer,
  email,
  onClose,
}: {
  deposit: AiCryptoDeposit | null;
  offer: AiFirstTopUpBonus | null;
  email: string | null;
  onClose: () => void;
}) => {
  if (!deposit) return null;
  const { state, amount, symbol, networkName, addedUsd } = deposit;
  const what = `${[amount, symbol ?? 'crypto'].filter(Boolean).join(' ')} on ${networkName}`;
  const bonusUsd = firstTopUpBonusOnDeposit(offer, deposit);
  const usd = addedUsd === null ? null : formatAiApiUsd(addedUsd + bonusUsd);
  if (state === 'added') {
    return (
      <Notice
        state="done"
        title={usd ? `${usd} added` : 'Payment added'}
        body={
          bonusUsd && addedUsd !== null
            ? `${formatAiApiUsd(addedUsd)} paid + ${formatAiApiUsd(bonusUsd)} first top-up bonus`
            : email
              ? `We sent a confirmation to ${email}.`
              : 'Your key is on.'
        }
        onClose={onClose}
      />
    );
  }
  if (state === 'returned') {
    return (
      <Notice
        state="plain"
        title="Payment sent back"
        body={`We couldn’t add your ${what}, so it’s going back to where it came from.`}
        onClose={onClose}
      />
    );
  }
  return (
    <Notice
      state="busy"
      title={usd ? `Adding ${usd} to your balance` : 'Payment found'}
      body={
        state === 'delayed'
          ? `Your ${what} is taking longer than usual to confirm. It’s safe, and your balance updates by itself.`
          : `We received your ${what}. It takes ${paymentTime(networkName)}, and you can close this page.`
      }
    />
  );
};

/**
 * Everything behind the key at `/ai-api-3`: the menu, the balance and topping
 * it up, around the page that is open. A browser without a key goes back to
 * the landing page.
 */
const AiWorkspace = ({
  page,
  chatId = null,
  onNewChat,
  onChat,
  children,
}: {
  page: AiWorkspacePage;
  chatId?: string | null;
  onNewChat?: () => void;
  onChat?: (id: string) => void;
  children: (context: AiWorkspaceContext, notices: ReactNode) => ReactNode;
}) => {
  const { isDesktop } = useDimension();
  const { credits, topUp } = useLocalSearchParams<{ credits?: string; topUp?: string }>();
  const secret = useBrowserAiKey();
  const terms = useAiKeyFirstPage();
  const [settling, setSettling] = useState(false);
  const { data: overview, error, refetch } = useAiKeyOverview(secret, settling ? 4_000 : undefined);
  const payment = useAiKeyPayment(credits === 'success', secret, overview);
  const crypto = useAiKeyDepositNotice(secret, overview);
  const chats = useAiChats();
  const [view, setView] = useState<AiKeyFirstView | null>(null);
  /** Each time it opens it starts over, so each has a name. Null until the first. */
  const [topUpSheet, setTopUpSheet] = useState<{ session: number; isOpen: boolean } | null>(() =>
    // Back from logging in to Solid, which the popup asked for.
    solidLoginReturn() ? { session: 0, isOpen: true } : null,
  );
  const openTopUp = () =>
    setTopUpSheet(last => ({ session: (last?.session ?? 0) + 1, isOpen: true }));
  const [drawer, setDrawer] = useState(false);
  const [menu, setMenu] = useState(false);
  const [collapsed, setCollapsed] = useState(collapsedMenu);
  const [cancelled, setCancelled] = useState(false);

  useEffect(() => setSettling(payment.waiting), [payment.waiting]);
  useEffect(() => {
    if (credits !== 'cancelled') return;
    setCancelled(true);
    forgetAiKeyTopUp();
  }, [credits]);
  // From a link that asks for it. Taken off the address, so a reload doesn't ask again.
  const wantsTopUp = topUp === '1' && !!overview;
  const needsLogin = !!overview && needsAiLogin(overview);
  useEffect(() => {
    if (!wantsTopUp) return;
    router.setParams({ topUp: undefined });
    if (needsLogin) router.push(path.AI_KEY_ACCOUNT);
    else openTopUp();
  }, [wantsTopUp, needsLogin]);

  const loggedIn = !!overview?.loggedIn;
  // One that was bought with the email before it had an account. It can be
  // added until the account has a balance of its own.
  const { data: older } = useQuery({
    queryKey: ['ai-key-overview', secret, 'older'],
    enabled: !!secret && loggedIn && overview?.purchasedUsd === 0,
    queryFn: () => fetchOlderAiKeys(secret!),
    staleTime: 60_000,
    gcTime: 60_000,
    retry: 1,
  });

  if (!CAN_BUY_AI_API_CREDITS) return <Redirect href={path.ONBOARDING} />;
  if (secret === null) return <ToAiLanding />;

  // Refused, not merely unreachable: replaced from an emailed link, or deleted.
  const gone = !!error && !canRetryAiKey(error);
  const ready = overview && terms.data ? { overview, data: terms.data } : null;

  const sheet = (next: AiKeyFirstView) => {
    setDrawer(false);
    setMenu(false);
    setView(next);
  };
  const logIn = () => {
    setDrawer(false);
    setMenu(false);
    router.push(path.AI_KEY_ACCOUNT);
  };
  const onTopUp = () => {
    // Not before it is known whether they have to log in first.
    if (!overview) return;
    track(TRACKING_EVENTS.AI_KEY_TOP_UP_PRESSED, { needs_account: needsLogin, source: page });
    if (needsLogin) return logIn();
    setDrawer(false);
    setMenu(false);
    openTopUp();
  };
  const go = (href: Href) => {
    setDrawer(false);
    setMenu(false);
    router.replace(href);
  };
  const collapse = (next: boolean) => {
    collapsedMenu = next;
    setCollapsed(next);
  };
  const openChat = (id: string | null) => {
    setDrawer(false);
    if (id) onChat?.(id);
    else onNewChat?.();
  };

  const balance = overview ? formatAiApiUsd(overview.balanceUsd) : '—';
  let owner: AiWorkspaceOwner | null = null;
  if (overview) owner = loggedIn ? 'account' : overview.email ? 'card' : 'guest';
  const sidebar = (
    <AiWorkspaceSidebar
      page={page}
      balance={balance}
      owner={owner}
      email={overview?.email ?? null}
      chats={chats}
      chatId={chatId}
      menuOpen={menu}
      onMenu={setMenu}
      onNavigate={go}
      onNewChat={() => openChat(null)}
      onChat={openChat}
      onTopUp={onTopUp}
      onLogIn={logIn}
      onAddKey={() => sheet('add-key')}
      onFind={() => sheet('find')}
      onLogOut={() => sheet('log-out')}
      onCollapse={() => (isDesktop ? collapse(true) : setDrawer(false))}
    />
  );

  let content: ReactNode;
  if (gone || (!ready && (error || (terms.failed && !terms.isLoading)))) {
    content = (
      <View className="flex-1 items-center justify-center gap-6 px-6">
        <Text className="max-w-[420px] text-center text-lg text-white">
          {gone
            ? 'This key no longer works. It may have been replaced from a link sent to your email. Log in to open your account and its balance.'
            : 'We couldn’t load your key.'}
        </Text>
        {gone ? (
          <View className="flex-row flex-wrap justify-center gap-3">
            <WorkspaceButton primary label="Log in with your email" onPress={logIn} />
            <WorkspaceButton label="Use another key" onPress={() => sheet('find')} />
          </View>
        ) : (
          <WorkspaceButton
            label="Try again"
            onPress={() => {
              void refetch();
              terms.retry();
            }}
          />
        )}
      </View>
    );
  } else if (!ready || !secret) {
    content = <ActivityIndicator className="flex-1" color={AI_API_BRAND} />;
  } else {
    const { balanceUsd, minimumUsd, purchasedUsd, paused } = ready.overview;
    const funded = !paused && balanceUsd >= minimumUsd && balanceUsd > 0;
    const arriving = !!crypto.deposit && !isDepositOver(crypto.deposit);
    const olderKey = older?.find(key => key.balanceUsd > 0);
    const notices = (
      <>
        <CardNotice state={payment.state} email={ready.overview.email} onClose={payment.dismiss} />
        <DepositNotice
          deposit={crypto.deposit}
          offer={ready.overview.firstTopUpBonus ?? null}
          email={ready.overview.email}
          onClose={crypto.dismiss}
        />
        {cancelled ? (
          <Notice
            state="plain"
            body="Payment cancelled. You weren’t charged."
            onClose={() => setCancelled(false)}
          />
        ) : null}
        {paused ? (
          <AiApiBanner
            icon={<CirclePause size={20} color={AI_API_AMBER} />}
            title="Your keys are paused"
            body="Our team paused them. Contact support to find out more."
          />
        ) : purchasedUsd > 0 && !funded && !payment.waiting && !arriving ? (
          <AiApiBanner
            icon={<CirclePause size={20} color={AI_API_AMBER} />}
            title="Your keys stopped"
            body={`${
              aiApiKeepsMinimum(minimumUsd)
                ? `They need at least ${formatAiApiUsd(minimumUsd)}.`
                : 'Your balance is used up.'
            } Top up and they start again right away.`}
            actionLabel="Top up"
            onAction={onTopUp}
          />
        ) : olderKey && purchasedUsd === 0 && !payment.waiting && !arriving ? (
          <AiApiBanner
            icon={<KeyRound size={20} color={AI_API_AMBER} />}
            title="You already have a key"
            body={`Your key ••••${olderKey.last4} has ${formatAiApiUsd(olderKey.balanceUsd)}. Add it to use it here.`}
            actionLabel="Add key"
            onAction={() => sheet('add-key')}
          />
        ) : null}
      </>
    );
    content = children(
      {
        secret,
        overview: ready.overview,
        funded,
        baseUrl: terms.setup.baseUrl,
        model: terms.setup.model,
        models: terms.setup.models,
        methods: terms.methods,
        desktop: isDesktop,
        onTopUp,
      },
      notices,
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-background">
      <Head>
        <title>{`Solid AI | ${TITLES[page]}`}</title>
        <meta name="robots" content="noindex" />
      </Head>
      {isDesktop ? (
        <View className="flex-1 flex-row">
          {collapsed ? (
            <View className="p-3">
              <WorkspaceIconButton label="Show the menu" onPress={() => collapse(false)}>
                <PanelLeft size={18} color="white" />
              </WorkspaceIconButton>
            </View>
          ) : (
            <View className="w-[264px] border-r border-white/[0.08]">{sidebar}</View>
          )}
          <View className="flex-1">{content}</View>
        </View>
      ) : (
        <View className="flex-1">
          <View className="flex-row items-center justify-between gap-3 px-4 py-2">
            <WorkspaceIconButton label="Open the menu" onPress={() => setDrawer(true)}>
              <Menu size={18} color="white" />
            </WorkspaceIconButton>
            <View className="w-[146px]">
              <WorkspaceTabs plain page={page} onNavigate={go} />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Balance ${balance}. Top up`}
              onPress={onTopUp}
              className="h-10 justify-center rounded-full bg-white/[0.08] px-3.5 active:opacity-70"
            >
              <Text className="text-[14px] font-semibold text-white">{balance}</Text>
            </Pressable>
          </View>
          {content}
        </View>
      )}
      {isDesktop ? null : (
        <Modal
          transparent
          visible={drawer}
          animationType="fade"
          onRequestClose={() => setDrawer(false)}
        >
          <View className="flex-1 flex-row bg-black/70">
            <Animated.View
              entering={SlideInLeft.duration(220)}
              style={{ width: 304, maxWidth: '85%' }}
            >
              {sidebar}
            </Animated.View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close the menu"
              className="flex-1"
              onPress={() => setDrawer(false)}
            />
          </View>
        </Modal>
      )}
      <AiKeyFirstSheet
        view={view}
        onView={setView}
        secret={secret ?? null}
        onDashboard={() => setView(null)}
      />
      {secret && topUpSheet ? (
        <TopUpSheet
          // And over for another account: the address on it is the last one's.
          key={`${topUpSheet.session}:${secret}`}
          // Not before it is known what can be paid with.
          isOpen={topUpSheet.isOpen && !terms.isLoading}
          onClose={() => setTopUpSheet({ ...topUpSheet, isOpen: false })}
          secret={secret}
          optionsUsd={terms.optionsUsd}
          methods={terms.methods}
        />
      ) : null}
    </SafeAreaView>
  );
};

export default AiWorkspace;
