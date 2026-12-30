import { type ReactNode, useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { type Href, Redirect, router, useLocalSearchParams } from 'expo-router';
import Head from 'expo-router/head';
import { CircleCheck, CirclePause, Menu, PanelLeft, X } from 'lucide-react-native';

import { formatAiApiUsd } from '@/components/AiApi/aiApiFormat';
import { AI_API_AMBER, AI_API_BRAND, AiApiBanner } from '@/components/AiApi/AiApiPrimitives';
import AiKeyFirstSheet, { type AiKeyFirstView } from '@/components/AiApi/keyFirst/AiKeyFirstSheet';
import { useAiKeyFirstPage } from '@/components/AiApi/keyFirst/useAiKeyFirstPage';
import { useAiKeyOverview } from '@/components/AiApi/keyFirst/useAiKeyOverview';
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
import { forgetAiKeyTopUp, setBrowserAiKey, useBrowserAiKey } from '@/lib/aiKeyBrowser';
import { aiKeyRegisterHref } from '@/lib/aiKeyRegistration';
import { track } from '@/lib/analytics';
import { type AiKeyOverview, canRetryAiKey } from '@/lib/api/ai-key';

import { WorkspaceIconButton } from './AiWorkspaceParts';
import AiWorkspaceSidebar, { type AiWorkspacePage, WorkspaceTabs } from './AiWorkspaceSidebar';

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
  desktop: boolean;
  onTopUp: () => void;
}

/** Whether the menu is hidden, for as long as the page is open. */
let collapsedMenu = false;

const PaymentNotice = ({
  state,
  email,
  onClose,
}: {
  state: AiKeyPaymentState;
  email: string | null;
  onClose: () => void;
}) => {
  if (state.step === 'none') return null;
  const added = state.step === 'added';
  let body = 'This usually takes a few seconds.';
  if (added) {
    body = email
      ? `Your key is on. If you lose it, we can send a new one to ${email}.`
      : 'Your key is on.';
  } else if (state.slow) {
    body =
      'This can take a few minutes. Your balance updates by itself, and you won’t be charged twice.';
  }
  return (
    <View
      accessibilityLiveRegion="polite"
      className="flex-row items-center gap-3.5 rounded-[18px] bg-brand/10 py-3.5 pl-4 pr-2.5"
    >
      {added ? (
        <CircleCheck size={22} color={AI_API_BRAND} />
      ) : (
        <ActivityIndicator size="small" color={AI_API_BRAND} />
      )}
      <View className="flex-1 gap-0.5">
        <Text className="text-[16px] font-semibold text-brand">
          {added
            ? `${formatAiApiUsd(state.amountUsd)} added`
            : state.slow
              ? 'Still waiting for Stripe'
              : 'Confirming your payment'}
        </Text>
        <Text className="text-[14px] leading-5 text-white/70">{body}</Text>
      </View>
      {added ? (
        <WorkspaceIconButton bare label="Close" onPress={onClose}>
          <X size={18} color="white" opacity={0.6} />
        </WorkspaceIconButton>
      ) : null}
    </View>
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
  const chats = useAiChats();
  const [view, setView] = useState<AiKeyFirstView | null>(null);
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
  // Back from registering, to pay. Taken off the address, so a reload doesn't ask again.
  const wantsTopUp = topUp === '1' && !!overview;
  useEffect(() => {
    if (!wantsTopUp) return;
    router.setParams({ topUp: undefined });
    setView('top-up');
  }, [wantsTopUp]);

  if (!CAN_BUY_AI_API_CREDITS) return <Redirect href={path.ONBOARDING} />;
  if (secret === null) return <Redirect href={path.AI_KEY_FIRST} />;

  const landing = () => router.replace(path.AI_KEY_FIRST);
  // Refused, not merely unreachable: replaced from an emailed link, or deleted.
  const gone = !!error && !canRetryAiKey(error);
  const ready = overview && terms.data ? { overview, data: terms.data } : null;

  const sheet = (next: AiKeyFirstView) => {
    setDrawer(false);
    setMenu(false);
    setView(next);
  };
  const onTopUp = () => {
    // Not before it is known whether they have to register first.
    if (!overview) return;
    const register = aiKeyRegisterHref(overview);
    track(TRACKING_EVENTS.AI_KEY_TOP_UP_PRESSED, { needs_account: !!register, source: page });
    if (!register) return sheet('top-up');
    setDrawer(false);
    router.push(register);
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
  const sidebar = (
    <AiWorkspaceSidebar
      page={page}
      balance={balance}
      email={overview?.email ?? null}
      chats={chats}
      chatId={chatId}
      menuOpen={menu}
      onMenu={setMenu}
      onNavigate={go}
      onNewChat={() => openChat(null)}
      onChat={openChat}
      onTopUp={onTopUp}
      onFind={() => sheet('find')}
      onRemove={() => sheet('remove')}
      onCollapse={() => (isDesktop ? collapse(true) : setDrawer(false))}
    />
  );

  let content: ReactNode;
  if (gone || (!ready && (error || (terms.failed && !terms.isLoading)))) {
    content = (
      <View className="flex-1 items-center justify-center gap-6 px-6">
        <Text className="max-w-[420px] text-center text-lg text-white">
          {gone
            ? 'This key no longer works. It may have been replaced from a link sent to your email. If you just paid, your balance is on the new key.'
            : 'We couldn’t load your key.'}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            if (gone) return setView('find');
            void refetch();
            terms.retry();
          }}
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
  } else if (!ready || !secret) {
    content = <ActivityIndicator className="flex-1" color={AI_API_BRAND} />;
  } else {
    const { balanceUsd, minimumUsd, purchasedUsd, paused } = ready.overview;
    const funded = !paused && balanceUsd >= minimumUsd;
    const notices = (
      <>
        <PaymentNotice
          state={payment.state}
          email={ready.overview.email}
          onClose={payment.dismiss}
        />
        {cancelled ? (
          <View
            accessibilityLiveRegion="polite"
            className="flex-row items-center gap-3 rounded-[18px] bg-card py-2.5 pl-4 pr-2.5"
          >
            <Text className="flex-1 text-[14px] leading-5 text-white/80">
              Payment cancelled. You weren’t charged.
            </Text>
            <WorkspaceIconButton bare label="Close" onPress={() => setCancelled(false)}>
              <X size={18} color="white" opacity={0.6} />
            </WorkspaceIconButton>
          </View>
        ) : null}
        {paused ? (
          <AiApiBanner
            icon={<CirclePause size={20} color={AI_API_AMBER} />}
            title="Your keys are paused"
            body="Our team paused them. Contact support to find out more."
          />
        ) : purchasedUsd > 0 && balanceUsd < minimumUsd && !payment.waiting ? (
          <AiApiBanner
            icon={<CirclePause size={20} color={AI_API_AMBER} />}
            title="Your keys stopped"
            body={`They need at least ${formatAiApiUsd(minimumUsd)}. Top up and they start again right away.`}
            actionLabel="Top up"
            onAction={onTopUp}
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
            <View className="w-[180px]">
              <WorkspaceTabs page={page} onNavigate={go} />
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
            <View className="w-[304px] max-w-[85%]">{sidebar}</View>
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
        optionsUsd={terms.optionsUsd}
        onDashboard={() => setView(null)}
        onRemoved={landing}
      />
    </SafeAreaView>
  );
};

export default AiWorkspace;
