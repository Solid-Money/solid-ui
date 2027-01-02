import { type ReactNode, useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router } from 'expo-router';
import { Check, Wallet } from 'lucide-react-native';

import { aiApiKeepsMinimum, formatAiApiUsd } from '@/components/AiApi/aiApiFormat';
import { AI_API_AMBER, AI_API_BRAND, AiApiBanner } from '@/components/AiApi/AiApiPrimitives';
import { Submit } from '@/components/AiApi/AiKeySheets';
import { solidLoginReturn } from '@/components/AiApi/keyFirst/topUp/PayFromSolid';
import TopUpSheet from '@/components/AiApi/keyFirst/topUp/TopUpSheet';
import { useAiKeyFirstPage } from '@/components/AiApi/keyFirst/useAiKeyFirstPage';
import { needsAiLogin, useAiKeyOverview } from '@/components/AiApi/keyFirst/useAiKeyOverview';
import { useAiKeyPayment } from '@/components/AiApi/keyFirst/useAiKeyPayment';
import { Text } from '@/components/ui/text';
import { path } from '@/constants/path';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { addressWithoutCredits, keepAiKeyReturn } from '@/lib/aiAgentSignIn';
import { track } from '@/lib/analytics';

import AiKeyAccountLayout, { AiKeyBadge, AiKeyTitle } from './AiKeyAccountLayout';
import { LinkTrouble } from './AiKeyLoginSteps';

/** Before anything is known: which step this is mustn't flash by. */
export const AgentLoading = ({ step }: { step: 1 | 2 }) => (
  <AiKeyAccountLayout step={step} name="loading">
    <View className="h-[300px] items-center justify-center">
      <ActivityIndicator color={AI_API_BRAND} />
    </View>
  </AiKeyAccountLayout>
);

/** What can be done next from an outcome: the workspace, where the new key is listed. */
export const ToDashboard = () => (
  <Submit
    secondary
    label="Open your dashboard"
    busy={false}
    disabled={false}
    onPress={() => router.replace(path.AI_KEY_DASHBOARD)}
  />
);

/** A step that went the way it was meant to. */
export const AgentDone = ({
  title,
  children,
  action,
}: {
  title: string;
  children: string;
  action?: ReactNode;
}) => (
  <>
    <AiKeyBadge>
      <Check size={38} color={AI_API_BRAND} />
    </AiKeyBadge>
    <AiKeyTitle title={title}>{children}</AiKeyTitle>
    {action}
  </>
);

/** A step with nothing left to approve: expired, denied, or not there at all. */
export const AgentTrouble = ({
  title,
  children,
  action = <ToDashboard />,
}: {
  title: string;
  children: string;
  action?: ReactNode;
}) => <LinkTrouble title={title} body={children} action={action} footer={null} />;

/**
 * The balance behind the key that approves an agent, and a payment coming
 * back from Stripe (`credits` in the address): a new key works only while
 * the balance keeps its minimum.
 */
export const useAgentFunds = (secret: string | null | undefined, credits?: string) => {
  const [settling, setSettling] = useState(false);
  const { data: overview } = useAiKeyOverview(secret, settling ? 4_000 : undefined);
  const payment = useAiKeyPayment(credits === 'success', secret, overview);
  useEffect(() => setSettling(payment.waiting), [payment.waiting]);
  // Only while the top up is open is Stripe sent back here (see keepAiKeyReturn).
  useEffect(() => {
    keepAiKeyReturn(null);
    return () => keepAiKeyReturn(null);
  }, []);
  return {
    overview,
    payment,
    /** A key from before log-in links: its owner logs in before paying. */
    needsLogin: !!overview && needsAiLogin(overview),
    cancelled: credits === 'cancelled',
  };
};

/**
 * Whether the balance lets the new key work. The backend's figures stand in
 * until the key's overview loads.
 */
export const agentFunding = (
  { overview }: ReturnType<typeof useAgentFunds>,
  budget: { balanceUsd: number; minimumUsd: number },
) => {
  const balanceUsd = overview?.balanceUsd ?? budget.balanceUsd;
  const minimumUsd = overview?.minimumUsd ?? budget.minimumUsd;
  const paused = !!overview?.paused;
  return {
    balanceUsd,
    minimumUsd,
    paused,
    funded: balanceUsd >= minimumUsd && balanceUsd > 0 && !paused,
  };
};

/**
 * Whether to offer credits ahead of approving: the backend asks for it, the
 * balance is short, and nothing is already on its way or in the way.
 */
export const asksTopUpFirst = (
  funds: ReturnType<typeof useAgentFunds>,
  budget: { balanceUsd: number; minimumUsd: number; topUpFirst?: boolean },
) => {
  const { funded, paused } = agentFunding(funds, budget);
  return !!budget.topUpFirst && !funded && !paused && !funds.payment.waiting;
};

/**
 * Whether the balance lets the new key work, and the workspace's top up when
 * it doesn't. With `topUpFirst`, adding credits is the step offered first.
 */
export const AgentFunds = ({
  secret,
  funds,
  budget,
  name,
  source,
  onLogIn,
  topUpFirst = false,
}: {
  secret: string;
  funds: ReturnType<typeof useAgentFunds>;
  budget: { balanceUsd: number; minimumUsd: number };
  /** Who the key is for. */
  name: string;
  /** The page, for the top up's analytics. */
  source: 'connect' | 'authorize';
  onLogIn: () => void;
  /** Add credits is the main button, ahead of approving (see `asksTopUpFirst`). */
  topUpFirst?: boolean;
}) => {
  const { overview, payment, needsLogin, cancelled } = funds;
  const terms = useAiKeyFirstPage();
  /** Each time it opens it starts over, so each has a name. Null until the first. */
  const [sheet, setSheet] = useState<{ session: number; isOpen: boolean } | null>(() => {
    // Back from logging in to Solid, which the sheet asked for: open it again
    // where it was, with Stripe sent back here as pressing Top up does.
    if (!solidLoginReturn()) return null;
    keepAiKeyReturn(addressWithoutCredits(window.location.href));
    return { session: 0, isOpen: true };
  });
  const { balanceUsd, minimumUsd, funded } = agentFunding(funds, budget);
  const first = topUpFirst && !funded && !overview?.paused && !payment.waiting;

  const topUp = () => {
    track(TRACKING_EVENTS.AI_KEY_TOP_UP_PRESSED, {
      needs_account: needsLogin,
      source,
      first,
    });
    if (needsLogin) return onLogIn();
    keepAiKeyReturn(addressWithoutCredits(window.location.href));
    setSheet(last => ({ session: (last?.session ?? 0) + 1, isOpen: true }));
  };
  const close = () => {
    keepAiKeyReturn(null);
    setSheet(last => last && { ...last, isOpen: false });
  };

  let notice: string | null = null;
  if (payment.state.step === 'confirming') {
    notice = payment.state.slow
      ? 'Still waiting for Stripe. Your balance updates by itself, and you won’t be charged twice.'
      : 'Confirming your payment. This usually takes a few seconds.';
  } else if (payment.state.step === 'added') {
    notice = `${formatAiApiUsd(payment.state.amountUsd)} added to your balance.`;
  } else if (cancelled) {
    notice = 'Payment cancelled. You weren’t charged.';
  }

  return (
    <>
      {notice ? (
        <Text
          accessibilityLiveRegion="polite"
          className="text-center text-[14px] leading-5 text-white/70"
        >
          {notice}
        </Text>
      ) : null}
      {funded || payment.waiting ? null : (
        <AiApiBanner
          icon={<Wallet size={20} color={AI_API_AMBER} />}
          title={
            overview?.paused
              ? 'Your keys are paused'
              : first
                ? 'Add credits first'
                : 'Top up to use it'
          }
          body={
            overview?.paused
              ? 'Our team paused them. Contact support to find out more.'
              : `Your balance is ${formatAiApiUsd(balanceUsd)}. ${
                  aiApiKeepsMinimum(minimumUsd)
                    ? `${name} needs at least ${formatAiApiUsd(minimumUsd)} in it to make requests, free models too.`
                    : `${name} needs credits to make requests.`
                }${first ? ' Add them now, or approve and add them later.' : ''}`
          }
          // Asked first, it gets the main button below instead.
          {...(overview?.paused || first ? {} : { actionLabel: 'Top up', onAction: topUp })}
        />
      )}
      {first ? <Submit label="Add credits" busy={false} disabled={false} onPress={topUp} /> : null}
      {sheet ? (
        <TopUpSheet
          // And over for another account: the address on it is the last one's.
          key={`${sheet.session}:${secret}`}
          // Not before it is known what can be paid with.
          isOpen={sheet.isOpen && !terms.isLoading}
          onClose={close}
          secret={secret}
          optionsUsd={terms.optionsUsd}
          methods={terms.methods}
        />
      ) : null}
    </>
  );
};
