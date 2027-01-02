import { type ReactNode, useEffect, useState } from 'react';
import { View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import Head from 'expo-router/head';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import AiApiAgentLogo, { aiApiAgentLogoFor } from '@/components/AiApi/AiApiAgentLogo';
import { AI_API_BRAND } from '@/components/AiApi/AiApiPrimitives';
import {
  INPUT_STYLE,
  PLACEHOLDER,
  Problem,
  Submit,
  useAction,
} from '@/components/AiApi/AiKeySheets';
import {
  AgentDone,
  AgentFunds,
  AgentLoading,
  AgentTrouble,
  asksTopUpFirst,
  ToDashboard,
  useAgentFunds,
} from '@/components/AiApi/keyFirst/AiAgentConsent';
import AiKeyAccountLayout, { AiKeyTitle } from '@/components/AiApi/keyFirst/AiKeyAccountLayout';
import AiKeyLoginGate, { useAiKeyHere } from '@/components/AiApi/keyFirst/AiKeyLoginGate';
import { AiKeyLimit, useAiKeyLimit } from '@/components/AiApi/workspace/AiKeyLimit';
import SheetTextInput from '@/components/Card/NewCardDetails/SpendMode/SheetTextInput';
import { Text } from '@/components/ui/text';
import { path } from '@/constants/path';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { agentCodeFrom, firstParam, formatAgentCode } from '@/lib/aiAgentSignIn';
import { CAN_BUY_AI_API_CREDITS } from '@/lib/aiApiCredits';
import { keepAiLoginWait } from '@/lib/aiLoginWait';
import { track } from '@/lib/analytics';
import {
  type AiAgentSignIn,
  aiKeyRefusal,
  approveAiAgentSignIn,
  canRetryAiKey,
  denyAiAgentSignIn,
  fetchAiAgentSignIn,
} from '@/lib/api/ai-key';

/** Answers that say the page is out of date: read the sign-in again. */
const STALE = [401, 404, 409, 410];
const LONGEST_TIMER_MS = 2 ** 31 - 1;

const signInQuery = (secret: string | null | undefined, userCode: string | null) => ({
  queryKey: ['ai-agent-sign-in', secret, userCode],
  queryFn: () => fetchAiAgentSignIn(secret!, userCode!),
});

/** The code the agent shows, when the link it gave didn't bring it along. */
const EnterCode = ({
  initial,
  problem,
  onCode,
}: {
  initial: string;
  problem: string | null;
  onCode: (code: string) => void;
}) => {
  const [typed, setTyped] = useState(initial);
  const code = agentCodeFrom(typed);
  const submit = () => {
    if (code) onCode(code);
  };
  return (
    <>
      <AiKeyTitle title="Enter your agent’s code">
        Your agent shows a code like ABCD-EFGH with the link it gave you.
      </AiKeyTitle>
      <View className="gap-4">
        <View className="gap-2">
          <Text className="text-[14px] text-white/60">Code</Text>
          <SheetTextInput
            value={typed}
            onChangeText={text => setTyped(formatAgentCode(text))}
            onSubmitEditing={submit}
            placeholder="ABCD-EFGH"
            placeholderTextColor={PLACEHOLDER}
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect={false}
            enterKeyHint="go"
            selectionColor={AI_API_BRAND}
            accessibilityLabel="Code"
            style={{
              ...INPUT_STYLE,
              borderColor: 'rgba(255,255,255,0.35)',
              borderRadius: 16,
              paddingHorizontal: 18,
              paddingVertical: 16,
            }}
          />
        </View>
        <Problem>{problem}</Problem>
        <Submit label="Continue" busy={false} disabled={!code} onPress={submit} />
      </View>
    </>
  );
};

/** The agent, the code to check, a limit for its key, and the answer. */
const Approve = ({
  secret,
  signIn,
  funds,
  onLogIn,
  onAnswer,
  onStale,
}: {
  secret: string;
  signIn: AiAgentSignIn;
  funds: ReturnType<typeof useAgentFunds>;
  onLogIn: () => void;
  onAnswer: (next: AiAgentSignIn) => Promise<void>;
  onStale: (refusal: number) => void;
}) => {
  const { userCode, agent, agentLabel: label } = signIn;
  const limit = useAiKeyLimit(
    signIn.defaultBudgetUsd,
    signIn.budgetPresetsUsd,
    signIn.maxMonthlyLimitUsd,
  );
  const answering = async <T,>(answer: () => Promise<T>) => {
    try {
      return await answer();
    } catch (error) {
      // Decided elsewhere, expired, or the key stopped working: say what is so now.
      const refusal = aiKeyRefusal(error) ?? 0;
      if (STALE.includes(refusal)) onStale(refusal);
      throw error;
    }
  };
  const approve = useAction(async () => {
    const approved = await answering(() => approveAiAgentSignIn(secret, userCode, limit.limitUsd));
    track(TRACKING_EVENTS.AI_KEY_AGENT_APPROVED, { agent, limited: limit.limitUsd !== null });
    await onAnswer({ ...signIn, status: 'approved', agentLabel: approved.agentLabel || label });
  });
  const deny = useAction(async () => {
    await answering(() => denyAiAgentSignIn(secret, userCode));
    track(TRACKING_EVENTS.AI_KEY_AGENT_DENIED, { agent });
    await onAnswer({ ...signIn, status: 'denied' });
  });
  const busy = approve.isPending || deny.isPending;
  /** Credits are offered first: approving stays, as the second choice. */
  const first = asksTopUpFirst(funds, signIn);
  return (
    <>
      <View className="items-center">
        <AiApiAgentLogo agent={aiApiAgentLogoFor(agent, label)} size={64} />
      </View>
      <AiKeyTitle title={`${label} wants to use your Solid AI API`}>
        {`Check that ${label} shows the code ${userCode}. It gets a key of its own, which you can change or delete in your dashboard.`}
      </AiKeyTitle>
      <AiKeyLimit limit={limit} subject={`${label}’s key`} />
      <AgentFunds
        secret={secret}
        funds={funds}
        budget={signIn}
        name={label}
        source="connect"
        onLogIn={onLogIn}
        topUpFirst={signIn.topUpFirst}
      />
      <Problem>{approve.message ?? deny.message}</Problem>
      <View className="gap-3">
        <Submit
          secondary={first}
          label={first ? 'Approve, add credits later' : 'Approve'}
          busy={approve.isPending}
          disabled={!limit.valid || busy}
          onPress={() => {
            deny.clear();
            approve.mutate(undefined);
          }}
        />
        <Submit
          secondary
          label="Deny"
          busy={deny.isPending}
          disabled={busy}
          onPress={() => {
            approve.clear();
            deny.mutate(undefined);
          }}
        />
      </View>
    </>
  );
};

/**
 * `/ai-api-3/connect?code=ABCD-EFGH`: a coding agent that read the setup file
 * asks for a key, and the account in this browser gives it one, with a limit
 * of its own. The key goes to the agent directly, never through this page.
 */
export default function AiApi3Connect() {
  const params = useLocalSearchParams<{ code?: string | string[]; credits?: string | string[] }>();
  // A link can repeat a parameter; the first is the one that counts.
  const linkCode = firstParam(params.code);
  const secret = useAiKeyHere();
  const queries = useQueryClient();
  const [entered, setEntered] = useState<string | null>(null);
  const userCode = entered ?? agentCodeFrom(linkCode);
  const funds = useAgentFunds(secret, firstParam(params.credits));
  const [wantsLogIn, setWantsLogIn] = useState(false);
  /** The key an answer was refused for: no need to read the sign-in again to know. */
  const [refusedKey, setRefusedKey] = useState<string | null>(null);

  const query = signInQuery(secret, userCode);
  const signIn = useQuery({
    ...query,
    enabled: CAN_BUY_AI_API_CREDITS && !!secret && !!userCode,
    retry: (count, error) => count < 2 && canRetryAiKey(error),
    // Its balance follows the overview; nothing else here changes by itself.
    refetchInterval: false,
  });
  const refusal = aiKeyRefusal(signIn.error);
  const refused = refusal === 401 || (!!secret && refusedKey === secret);
  const working = !!signIn.data;
  useEffect(() => {
    if (working) keepAiLoginWait(null);
  }, [working]);

  // Told as soon as it runs out, not when the user gets round to answering.
  const expiresAt = signIn.data?.status === 'pending' ? Date.parse(signIn.data.expiresAt) : NaN;
  const { refetch } = signIn;
  useEffect(() => {
    if (!Number.isFinite(expiresAt)) return;
    // Past what a timer can hold it would fire at once, over and over.
    const wait = Math.min(Math.max(0, expiresAt - Date.now()) + 1_000, LONGEST_TIMER_MS);
    const timer = setTimeout(() => void refetch(), wait);
    return () => clearTimeout(timer);
  }, [expiresAt, refetch]);

  if (!CAN_BUY_AI_API_CREDITS) return <Redirect href={path.ONBOARDING} />;

  const head = (
    <Head>
      <title>Solid AI API | Connect your agent</title>
      <meta name="robots" content="noindex" />
    </Head>
  );
  const page = (content: ReactNode) => (
    <>
      {head}
      {content}
    </>
  );

  if (secret === undefined) return page(<AgentLoading step={1} />);
  if (!secret || refused || (wantsLogIn && funds.needsLogin)) {
    return page(
      <AiKeyLoginGate
        title={refused ? 'Log in again' : 'Connect your agent'}
        body={
          refused
            ? 'The key in this browser no longer works. Enter your email and we’ll send you a link.'
            : 'Enter your email and we’ll send you a link. No password needed.'
        }
        then="Open it, then come back to this tab to finish."
        onBack={wantsLogIn ? () => setWantsLogIn(false) : undefined}
        showBonus={!refused}
      />,
    );
  }

  const choose = (code: string) => {
    setEntered(code);
    router.setParams({ code });
  };
  if (!userCode || refusal === 404) {
    return page(
      <AiKeyAccountLayout step={2} name={userCode ? 'unknown-code' : 'code'}>
        <EnterCode
          key={userCode ?? ''}
          initial={userCode ?? formatAgentCode(linkCode ?? '')}
          problem={
            userCode
              ? `We couldn’t find ${userCode}. Check the code your agent shows, or ask it to start again.`
              : null
          }
          onCode={choose}
        />
      </AiKeyAccountLayout>,
    );
  }
  // Past its expiry, a sign-in whose check failed is not offered for approval.
  const expiredUnchecked = !!signIn.error && Number.isFinite(expiresAt) && Date.now() >= expiresAt;
  if (!signIn.data || expiredUnchecked) {
    if (!signIn.error) return page(<AgentLoading step={2} />);
    return page(
      <AiKeyAccountLayout step={2} name="failed">
        <AgentTrouble
          title="We couldn’t load this sign-in"
          action={
            <Submit
              label="Try again"
              busy={signIn.isFetching}
              disabled={false}
              onPress={() => void refetch()}
            />
          }
        >
          Check your connection and try again.
        </AgentTrouble>
      </AiKeyAccountLayout>,
    );
  }

  const { status, agentLabel: label } = signIn.data;
  // A read still on its way would put back the `pending` it started with.
  const answer = async (next: AiAgentSignIn) => {
    await queries.cancelQueries({ queryKey: query.queryKey });
    queries.setQueryData(query.queryKey, next);
  };
  const stale = (refusal: number) => {
    if (refusal === 401) setRefusedKey(secret);
    void queries.invalidateQueries({ queryKey: query.queryKey });
  };
  let content: ReactNode;
  if (status === 'pending') {
    content = (
      <Approve
        key={signIn.data.userCode}
        secret={secret}
        signIn={signIn.data}
        funds={funds}
        onLogIn={() => setWantsLogIn(true)}
        onAnswer={answer}
        onStale={stale}
      />
    );
  } else if (status === 'approved') {
    content = (
      <>
        <AgentDone title="Done">{`Go back to ${label}, it will finish the setup.`}</AgentDone>
        <AgentFunds
          secret={secret}
          funds={funds}
          budget={signIn.data}
          name={label}
          source="connect"
          onLogIn={() => setWantsLogIn(true)}
        />
      </>
    );
  } else if (status === 'claimed') {
    content = (
      <AgentDone title={`${label} is set up`} action={<ToDashboard />}>
        {`It already has its key. You can change its limit or delete it in your dashboard.`}
      </AgentDone>
    );
  } else if (status === 'denied') {
    content = (
      <AgentTrouble title="Sign-in denied">
        {`${label} didn’t get a key. To connect it, ask it to start the setup again.`}
      </AgentTrouble>
    );
  } else {
    content = (
      <AgentTrouble title="This sign-in has expired">
        {`Ask ${label} to start the setup again. It will give you a new link.`}
      </AgentTrouble>
    );
  }
  return page(
    <AiKeyAccountLayout step={2} name={status}>
      {content}
    </AiKeyAccountLayout>,
  );
}
