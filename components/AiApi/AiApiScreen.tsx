import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Clock } from 'lucide-react-native';

import LazyDepositOptionModal from '@/components/DepositOption/LazyDepositOptionModal';
import UsdcOnBaseFundModal from '@/components/DepositOption/UsdcOnBaseFundModal';
import PageLayout from '@/components/PageLayout';
import { Button } from '@/components/ui/button';
import Skeleton from '@/components/ui/skeleton';
import { Text } from '@/components/ui/text';
import { DEPOSIT_MODAL, SWAP_MODAL } from '@/constants/modals';
import { path } from '@/constants/path';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { useAiApiOverview } from '@/hooks/useAiApi';
import { useDimension } from '@/hooks/useDimension';
import { formatAiApiShortfall } from '@/lib/aiApiFunding';
import { track } from '@/lib/analytics';
import { RewardsTier } from '@/lib/types';
import { cn } from '@/lib/utils';
import { useSwapState } from '@/store/swapStore';
import { useAiApiRevealStore } from '@/store/useAiApiRevealStore';
import { useDepositStore } from '@/store/useDepositStore';
import { useTierUpgradeStore } from '@/store/useTierUpgradeStore';
import { useUserStore } from '@/store/useUserStore';

import AiApiCreateKeySheet from './AiApiCreateKeySheet';
import AiApiDashboard from './AiApiDashboard';
import AiApiDesktop from './AiApiDesktop';
import AiApiHeader, { AiApiInfoButton } from './AiApiHeader';
import AiApiIntro, { AiApiIntroFooter } from './AiApiIntro';
import AiApiKeySheet, { type AiApiKeySheetView } from './AiApiKeySheet';
import { AiApiModelsSheet } from './AiApiModels';
import { activeCashbackRate, fundingShortfall, paysByCard, payWith } from './aiApiPage';
import { AiApiPaymentSheet } from './AiApiPayment';
import { AI_API_AMBER, AiApiBanner } from './AiApiPrimitives';
import { useAiApiCreditsReturn, useFinishAiApiCreditsReturn } from './useAiApiCreditsReturn';

import type { AiApiKeyDraft } from '@/lib/aiApiCredits';
import type { AiApiKey, AiApiOverview } from '@/lib/types/ai-api';

/** A key id as links carry it: a 24-hex Mongo id. */
const LINKED_KEY_ID = /^[a-f0-9]{24}$/i;

/**
 * Where "Change limit" starts for a key a limit push points at: the smallest
 * preset above its limit that a key may have, or null when it is already at
 * the top preset.
 */
const nextLimitOption = (overview: AiApiOverview, key: AiApiKey): number | null => {
  const above = overview.limitOptionsUsd.filter(
    option => option > key.monthlyLimitUsd && option <= overview.maxMonthlyLimitUsd,
  );
  return above.length > 0 ? Math.min(...above) : null;
};

const LoadingState = () => (
  <View className="gap-3 px-4">
    <Skeleton className="h-[120px] w-full rounded-[20px] bg-card" />
    <Skeleton className="h-[150px] w-full rounded-[20px] bg-card" />
    <Skeleton className="h-[200px] w-full rounded-[20px] bg-card" />
  </View>
);

/**
 * The AI API, reached from its card in "Your tier benefits": what it is until
 * the user has a key (Figma 2), then their keys, spend and cashback (Figma 6).
 *
 * The new key is never kept in this screen's state or in the route: it goes
 * from the create sheet to the key-ready screen through an in-memory store
 * that screen clears when it closes.
 */
export default function AiApiScreen() {
  const userId = useUserStore(state => state.users.find(user => user.selected)?.userId);

  const [creator, setCreator] = useState<string | null>(null);
  const isCreateOpen = !!creator && creator === userId;
  /** The new-key form from before the user left to buy credits. */
  const [resumed, setResumed] = useState<{ draft: AiApiKeyDraft; startBuying: boolean }>();
  const creditsReturn = useAiApiCreditsReturn(userId);
  const {
    data: overview,
    isLoading,
    isError,
    refetch,
    isRefetching,
    isFetching,
  } = useAiApiOverview({
    waitingForDeposit: isCreateOpen,
    waitingForCredits: creditsReturn === 'late' ? 'slow' : creditsReturn !== null,
  });
  const { isDesktop } = useDimension();
  const username = useUserStore(state => state.users.find(user => user.selected)?.username);
  const depositing = useDepositStore(state => state.currentModal.name !== DEPOSIT_MODAL.CLOSE.name);
  const swapping = useSwapState(state => state.currentModal.name !== SWAP_MODAL.CLOSE.name);
  const reveal = useAiApiRevealStore(state => state.reveal);
  const [returningFromFunding, setReturningFromFunding] = useState(false);
  /** "Add funds": send crypto from anywhere, or swap what is already in Solid. */
  const [isFundOpen, setIsFundOpen] = useState(false);
  /** Card or USDC; `buy` opens it on the amounts of credits. */
  const [paymentSheet, setPaymentSheet] = useState<'method' | 'buy' | null>(null);
  const [isKeySheetOpen, setIsKeySheetOpen] = useState(false);
  const [keySheetView, setKeySheetView] = useState<AiApiKeySheetView>('details');
  const [selectedKeyId, setSelectedKeyId] = useState<string | null>(null);
  /** "How it works" from the dashboard: the intro again, over the dashboard. */
  const [isIntroOpen, setIsIntroOpen] = useState(false);
  const [isModelsOpen, setIsModelsOpen] = useState(false);
  /** Where "Change limit" starts when a limit push opened it; null is the key's own limit. */
  const [suggestedLimitUsd, setSuggestedLimitUsd] = useState<number | null>(null);

  // Read from the latest overview, so the sheet shows a rename or a new limit
  // as soon as it is saved, and closes if the key is gone.
  const selectedKey = overview?.keys.find(key => key.id === selectedKeyId) ?? null;

  const openKey = (key: AiApiKey, view: AiApiKeySheetView = 'details') => {
    setSelectedKeyId(key.id);
    setKeySheetView(view);
    setSuggestedLimitUsd(null);
    setIsKeySheetOpen(true);
  };

  // `?key=<id>&view=limit`, from the limit pushes (80% used, limit reached):
  // that key's "Change limit", already on the next preset up, so raising it is
  // one tap on Save. `?key=` alone opens the key. Read here rather than only in
  // push routing, because the same URL also arrives as a web or Universal Link.
  // A one-shot instruction like the rewards screen's `referral`: cleared once
  // acted on, so a refresh or remount doesn't open it again. A key that isn't
  // the user's opens nothing.
  const {
    key: linkedKeyId,
    view: linkedView,
    create,
  } = useLocalSearchParams<{
    key?: string;
    view?: string;
    create?: string;
  }>();
  const handledLink = useRef<string | null>(null);

  useEffect(() => {
    if (typeof linkedKeyId !== 'string') {
      handledLink.current = null;
      return;
    }
    // Not while a fetch is under way: the next preset up is worked out from the
    // key's limit, and a cached one may be behind a raise made elsewhere.
    if (!overview || isFetching || !LINKED_KEY_ID.test(linkedKeyId)) return;
    // The allowlist takes either case, so the match does too.
    const linkedId = linkedKeyId.toLowerCase();
    const key = overview.keys.find(entry => entry.id.toLowerCase() === linkedId);
    if (!key) return;

    const view: AiApiKeySheetView = linkedView === 'limit' ? 'limit' : 'details';
    // Once per link, even if a refetch lands before the cleared params do.
    const link = `${key.id}:${view}`;
    if (handledLink.current === link) return;
    handledLink.current = link;

    setSelectedKeyId(key.id);
    setKeySheetView(view);
    setSuggestedLimitUsd(view === 'limit' ? nextLimitOption(overview, key) : null);
    setIsKeySheetOpen(true);
    router.setParams({ key: undefined, view: undefined });
  }, [linkedKeyId, linkedView, overview, isFetching]);

  useEffect(() => {
    if (create !== '1' || !overview || !userId || isFetching) return;
    if (overview.available && !overview.keys.length && overview.maxKeys > 0) setCreator(userId);
    router.setParams({ create: undefined });
  }, [create, overview, userId, isFetching]);

  // A funding choice can hand off to the address or swap sheet after it dismisses.
  useEffect(() => {
    if (!returningFromFunding || isFundOpen || depositing || swapping) return;
    const timer = setTimeout(() => {
      setReturningFromFunding(false);
      void refetch();
    }, 500);
    return () => clearTimeout(timer);
  }, [returningFromFunding, isFundOpen, depositing, swapping, refetch]);

  useFinishAiApiCreditsReturn({
    userId,
    overview,
    onLanded: () => void refetch(),
    onResumeKey: (draft, outcome) => {
      setResumed({ draft, startBuying: outcome === 'cancelled' });
      setCreator(userId ?? null);
    },
  });

  const openCreate = () => {
    track(TRACKING_EVENTS.AI_API_GET_KEY_PRESSED, { key_count: overview?.keys.length ?? 0 });
    setResumed(undefined);
    setCreator(userId ?? null);
  };

  const openSetup = () => {
    setIsKeySheetOpen(false);
    router.push(path.AI_API_SETUP);
  };

  const handleCreated = (secret: string, keyId: string) => {
    // `userId` is who pressed create. A key that comes back after the app
    // signed out or changed account is not shown to whoever is there now.
    const current = useUserStore.getState().users.find(user => user.selected)?.userId;
    if (!userId || current !== userId) return;

    setCreator(null);
    setIsIntroOpen(false);
    reveal(secret, keyId, userId);
    router.push(path.AI_API_KEY);
  };

  const hasKeys = !!overview?.keys.length;
  const canCreateKey = !!overview?.available && overview.keys.length < overview.maxKeys;
  const showsIntro = !!overview && !isLoading && !isError && (!hasKeys || isIntroOpen);
  const showsIntroFooter = !isDesktop && showsIntro && canCreateKey;
  const shortfall = overview ? fundingShortfall(overview.billing, overview.walletMinimumUsd) : null;
  const byCard = !!overview && paysByCard(overview.billing);
  const cashbackRate = overview ? activeCashbackRate(overview) : 0;
  const pay = overview ? payWith(overview.billing, overview.walletMinimumUsd) : 'wallet';
  const creditsNotice =
    creditsReturn === 'waiting' ? (
      <AiApiBanner
        icon={<ActivityIndicator size="small" color={AI_API_AMBER} />}
        title="Adding your credits"
        body="We’re confirming your payment. This usually takes a few seconds."
      />
    ) : creditsReturn === 'checking' ? (
      <AiApiBanner
        icon={<ActivityIndicator size="small" color={AI_API_AMBER} />}
        title="Checking your credits"
        body="We’re getting your latest balance."
      />
    ) : creditsReturn === 'late' ? (
      <AiApiBanner
        icon={<Clock size={20} color={AI_API_AMBER} strokeWidth={1.75} />}
        title="Your credits are taking longer than usual"
        body="If your payment went through, they’ll show up here on their own. You don’t need to pay again."
        actionLabel="Check again"
        isLoading={isRefetching}
        onAction={() => void refetch()}
      />
    ) : undefined;
  let body;
  if (isLoading) {
    body = <LoadingState />;
  } else if (isError || !overview) {
    body = (
      <View className="items-center gap-4 px-4 py-12">
        <Text className="text-center text-[15px] text-white/60">
          We couldn’t load your AI API right now.
        </Text>
        <Button
          variant="secondary"
          onPress={() => refetch()}
          disabled={isRefetching}
          className="h-12 rounded-full px-6"
        >
          {isRefetching ? <ActivityIndicator size="small" color="white" /> : null}
          <Text className="text-[16px] font-bold text-white">Try again</Text>
        </Button>
      </View>
    );
  } else if (!overview.available && overview.keys.length === 0) {
    // Only reachable from a stale link: the Rewards card that opens this
    // screen is hidden for anyone it isn't open to.
    return <Redirect href={path.REWARDS} />;
  } else {
    body = showsIntro ? (
      <AiApiIntro
        cashbackMonthlyCapUsd={overview.cashbackMonthlyCapUsd}
        settlementDays={overview.cashbackSettlementDays}
        models={overview.models}
        modelList={overview.modelList}
        walletMinimumUsd={overview.walletMinimumUsd}
        freeRequestsPerDay={overview.freeRequestsPerDay}
        maxConcurrentRequestsPerKey={overview.maxConcurrentRequestsPerKey}
        billingTokens={overview.billing.billingTokens}
        pay={pay}
        onOpenSetup={openSetup}
      />
    ) : (
      <AiApiDashboard
        desktop={isDesktop}
        onUpgrade={() => useTierUpgradeStore.getState().open(RewardsTier.ULTRA)}
        overview={overview}
        canCreateKey={canCreateKey}
        onOpenKey={openKey}
        onNewKey={openCreate}
        onOpenSetup={openSetup}
        onOpenHowItWorks={() => setIsIntroOpen(true)}
        onOpenModels={() => setIsModelsOpen(true)}
        // Its own funding sheet rather than the deposit chooser, whose default
        // lands money in savings, which a charge cannot draw on: every way in
        // it offers ends as USDC in the Wallet on Base (see `UsdcOnBaseFundModal`).
        onAddFunds={() => setIsFundOpen(true)}
        onBuyCredits={() => setPaymentSheet('buy')}
        onChangePayment={() => setPaymentSheet('method')}
        notice={creditsNotice}
      />
    );
  }

  const showsDashboard = hasKeys && !isIntroOpen;

  const modals = overview ? (
    <>
      {showsIntroFooter ? (
        <AiApiIntroFooter label={hasKeys ? 'New key' : 'Get API key'} onPress={openCreate} />
      ) : null}
      {isCreateOpen ? (
        <AiApiCreateKeySheet
          key={creator}
          suspended={returningFromFunding}
          shortfallUsd={shortfall}
          onRefresh={() => refetch()}
          onFund={() => {
            track(TRACKING_EVENTS.AI_API_ADD_FUNDS_PRESSED, { source: 'create_key' });
            setReturningFromFunding(true);
            setIsFundOpen(true);
          }}
          isOpen={isCreateOpen}
          onOpenChange={open => {
            if (!open) setCreator(null);
          }}
          limitOptions={overview.limitOptionsUsd}
          maxLimitUsd={overview.maxMonthlyLimitUsd}
          cashbackRate={cashbackRate}
          networkPricing={overview.models.some(m => m.networkPricing)}
          billing={overview.billing}
          minimumUsd={overview.walletMinimumUsd}
          initialDraft={resumed?.draft}
          startBuying={resumed?.startBuying}
          onCreated={handleCreated}
        />
      ) : null}
      <AiApiKeySheet
        isOpen={isKeySheetOpen}
        onOpenChange={setIsKeySheetOpen}
        view={keySheetView}
        onViewChange={setKeySheetView}
        apiKey={selectedKey}
        limitOptions={overview.limitOptionsUsd}
        maxLimitUsd={overview.maxMonthlyLimitUsd}
        resetsAt={overview.month.resetsAt}
        suggestedLimitUsd={suggestedLimitUsd}
        onOpenSetupGuide={openSetup}
        hideCashback={byCard}
      />
      <AiApiPaymentSheet
        isOpen={paymentSheet !== null}
        onOpenChange={open => {
          if (!open) setPaymentSheet(null);
        }}
        billing={overview.billing}
        minimumUsd={overview.walletMinimumUsd}
        startBuying={paymentSheet === 'buy'}
        earnsCashback={cashbackRate > 0}
      />
      <AiApiModelsSheet
        isOpen={isModelsOpen}
        onOpenChange={setIsModelsOpen}
        models={overview.models}
        cashbackRate={cashbackRate}
        cashbackTiers={overview.cashbackTiers}
        cashbackMonthlyCapUsd={overview.cashbackMonthlyCapUsd}
      />
      <UsdcOnBaseFundModal
        isOpen={isFundOpen}
        onOpenChange={setIsFundOpen}
        context="ai_api"
        description="Your AI agents are paid from USDC in your wallet on Base."
        shortfall={formatAiApiShortfall(shortfall)}
      />
      {/* USDC on Base hands over to the Wallet's own address, in here. */}
      <LazyDepositOptionModal trigger={null} />
    </>
  ) : null;
  if (isDesktop && overview && !isError && !isLoading) {
    return (
      <View className="flex-1">
        <AiApiDesktop
          offer={overview}
          billingTokens={overview.billing.billingTokens}
          capReached={cashbackRate === 0}
          pay={pay}
          notice={showsIntro ? creditsNotice : undefined}
          username={username}
          onCreate={canCreateKey ? openCreate : undefined}
          onSetup={openSetup}
          dashboard={showsIntro ? undefined : body}
          onShowIntro={() => setIsIntroOpen(true)}
          onReturn={hasKeys && isIntroOpen ? () => setIsIntroOpen(false) : undefined}
        />
        {modals}
      </View>
    );
  }
  return (
    <PageLayout
      desktopOnly
      onRefresh={() => refetch()}
      refreshing={isRefetching && !isLoading}
      additionalContent={modals}
    >
      <View
        className={cn(
          'mx-auto w-full max-w-lg gap-4 md:py-12',
          showsIntro ? 'pt-4' : 'pt-6',
          showsIntroFooter ? 'pb-12' : 'pb-32',
        )}
      >
        <AiApiHeader
          title={showsIntro ? 'AI agents' : 'AI API'}
          compact={showsIntro}
          onBack={isIntroOpen && overview?.keys.length ? () => setIsIntroOpen(false) : undefined}
          right={showsDashboard ? <AiApiInfoButton onPress={() => setIsIntroOpen(true)} /> : null}
        />
        {showsIntro && creditsNotice ? <View className="px-4">{creditsNotice}</View> : null}
        {body}
      </View>
    </PageLayout>
  );
}
