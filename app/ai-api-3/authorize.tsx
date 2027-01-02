import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { Redirect, useLocalSearchParams } from 'expo-router';
import Head from 'expo-router/head';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import AiApiAgentLogo, { aiApiAgentLogoFor } from '@/components/AiApi/AiApiAgentLogo';
import { leaveFor, Problem, Submit, useAction } from '@/components/AiApi/AiKeySheets';
import {
  AgentFunds,
  AgentLoading,
  AgentTrouble,
  asksTopUpFirst,
  useAgentFunds,
} from '@/components/AiApi/keyFirst/AiAgentConsent';
import AiKeyAccountLayout, { AiKeyTitle } from '@/components/AiApi/keyFirst/AiKeyAccountLayout';
import AiKeyLoginGate, { useAiKeyHere } from '@/components/AiApi/keyFirst/AiKeyLoginGate';
import { AiKeyLimit, useAiKeyLimit } from '@/components/AiApi/workspace/AiKeyLimit';
import { path } from '@/constants/path';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { connectorQueryFrom } from '@/lib/aiAgentSignIn';
import { CAN_BUY_AI_API_CREDITS } from '@/lib/aiApiCredits';
import { keepAiLoginWait } from '@/lib/aiLoginWait';
import { track } from '@/lib/analytics';
import {
  type AiConnectorQuery,
  type AiConnectorRequest,
  aiKeyErrorMessage,
  aiKeyRefusal,
  canRetryAiKey,
  decideAiConnector,
  describeAiConnector,
} from '@/lib/api/ai-key';

/** The app asking, by the name its users know it by. */
const appName = ({ app, clientName }: AiConnectorRequest) => app ?? clientName;

const Consent = ({
  secret,
  query,
  connector,
  funds,
  onLogIn,
  onStale,
}: {
  secret: string;
  query: AiConnectorQuery;
  connector: AiConnectorRequest;
  funds: ReturnType<typeof useAgentFunds>;
  onLogIn: () => void;
  onStale: () => void;
}) => {
  const name = appName(connector);
  const limit = useAiKeyLimit(
    connector.defaultBudgetUsd,
    connector.budgetPresetsUsd,
    connector.maxMonthlyLimitUsd,
  );
  /** Either way the app is told, at the address it gave: the page leaves for it. */
  const decide = (allow: boolean) => async () => {
    try {
      const { redirectTo } = await decideAiConnector(secret, {
        request: query,
        allow,
        ...(allow ? { monthlyLimitUsd: limit.limitUsd } : {}),
      });
      track(TRACKING_EVENTS.AI_KEY_CONNECTOR_DECIDED, {
        app: connector.app ?? 'other',
        allowed: allow,
        limited: allow && limit.limitUsd !== null,
      });
      return leaveFor(redirectTo);
    } catch (error) {
      if (aiKeyRefusal(error) === 401) onStale();
      throw error;
    }
  };
  const allow = useAction(decide(true));
  const cancel = useAction(decide(false));
  const busy = allow.isPending || cancel.isPending;
  /** Credits are offered first: allowing stays, as the second choice. */
  const first = asksTopUpFirst(funds, connector);
  const logo = connector.app === 'ChatGPT' ? 'chatgpt' : connector.app === 'Claude' ? 'claude' : '';
  return (
    <>
      <View className="items-center">
        <AiApiAgentLogo agent={aiApiAgentLogoFor(logo, name)} size={64} />
      </View>
      <AiKeyTitle title={`${name} wants to use your Solid AI API`}>
        {`After you allow it, you go back to ${connector.redirectHost}. ${name} gets a key of its own, which you can change or delete in your dashboard.`}
      </AiKeyTitle>
      <AiKeyLimit limit={limit} subject={`${name}’s key`} />
      <AgentFunds
        secret={secret}
        funds={funds}
        budget={connector}
        name={name}
        source="authorize"
        onLogIn={onLogIn}
        topUpFirst={connector.topUpFirst}
      />
      <Problem>{allow.message ?? cancel.message}</Problem>
      <View className="gap-3">
        <Submit
          secondary={first}
          label={first ? 'Allow, add credits later' : 'Allow'}
          busy={allow.isPending}
          disabled={!limit.valid || busy}
          onPress={() => {
            cancel.clear();
            allow.mutate(undefined);
          }}
        />
        <Submit
          secondary
          label="Cancel"
          busy={cancel.isPending}
          disabled={busy}
          onPress={() => {
            allow.clear();
            cancel.mutate(undefined);
          }}
        />
      </View>
    </>
  );
};

/**
 * `/ai-api-3/authorize?client_id=…`: the consent step of the Solid AI API
 * connector that ChatGPT or Claude adds. The account in this browser gives the
 * app a key of its own, with a limit, and the browser goes back to the app.
 */
export default function AiApi3Authorize() {
  const params = useLocalSearchParams<Record<string, string | string[]>>();
  const secret = useAiKeyHere();
  const queries = useQueryClient();
  const funds = useAgentFunds(secret, typeof params.credits === 'string' ? params.credits : '');
  const [wantsLogIn, setWantsLogIn] = useState(false);
  /** The key a decision was refused for: it needs a log-in, whatever else loads. */
  const [refusedKey, setRefusedKey] = useState<string | null>(null);
  const request = useMemo(() => connectorQueryFrom(params), [params]);
  const requestKey = JSON.stringify(request);

  const queryKey = ['ai-connector', secret, requestKey];
  const described = useQuery({
    queryKey,
    queryFn: () => describeAiConnector(secret!, request),
    enabled: CAN_BUY_AI_API_CREDITS && !!secret,
    retry: (count, error) => count < 2 && canRetryAiKey(error),
    refetchOnWindowFocus: false,
  });
  const refusal = aiKeyRefusal(described.error);
  const loggedOut = refusal === 401 || (!!secret && refusedKey === secret);
  const working = !!described.data;
  useEffect(() => {
    if (working) keepAiLoginWait(null);
  }, [working]);
  // What a refused request says is wrong with it, worded by the backend.
  const [invalid, setInvalid] = useState<string | null>(null);
  const { error } = described;
  useEffect(() => {
    let current = true;
    if (aiKeyRefusal(error) === 400) {
      void aiKeyErrorMessage(error).then(message => current && setInvalid(message));
    } else setInvalid(null);
    return () => {
      current = false;
    };
  }, [error]);

  if (!CAN_BUY_AI_API_CREDITS) return <Redirect href={path.ONBOARDING} />;

  const page = (content: ReactNode) => (
    <>
      <Head>
        <title>Solid AI API | Connect an app</title>
        <meta name="robots" content="noindex" />
      </Head>
      {content}
    </>
  );

  if (secret === undefined) return page(<AgentLoading step={1} />);
  if (!secret || loggedOut || (wantsLogIn && funds.needsLogin)) {
    return page(
      <AiKeyLoginGate
        title={loggedOut ? 'Log in again' : 'Connect to Solid AI API'}
        body={
          loggedOut
            ? 'The key in this browser no longer works. Enter your email and we’ll send you a link.'
            : 'Enter your email and we’ll send you a link. No password needed.'
        }
        then="Open it, then come back to this tab to finish connecting."
        onBack={wantsLogIn ? () => setWantsLogIn(false) : undefined}
        showBonus={!loggedOut}
      />,
    );
  }
  // A refusal wins over an earlier answer kept from before: the request is wrong.
  if (refusal === 400) {
    if (invalid === null) return page(<AgentLoading step={2} />);
    return page(
      <AiKeyAccountLayout step={2} name="invalid">
        <AgentTrouble title="This connection request isn’t valid">
          {`${invalid} Start again from the app you were connecting.`}
        </AgentTrouble>
      </AiKeyAccountLayout>,
    );
  }
  if (!described.data) {
    if (!described.error) return page(<AgentLoading step={2} />);
    return page(
      <AiKeyAccountLayout step={2} name="failed">
        <AgentTrouble
          title="We couldn’t load this request"
          action={
            <Submit
              label="Try again"
              busy={described.isFetching}
              disabled={false}
              onPress={() => void described.refetch()}
            />
          }
        >
          Check your connection and try again.
        </AgentTrouble>
      </AiKeyAccountLayout>,
    );
  }

  return page(
    <AiKeyAccountLayout step={2} name="consent">
      <Consent
        key={requestKey}
        secret={secret}
        query={request}
        connector={described.data}
        funds={funds}
        onLogIn={() => setWantsLogIn(true)}
        onStale={() => {
          setRefusedKey(secret);
          void queries.invalidateQueries({ queryKey });
        }}
      />
    </AiKeyAccountLayout>,
  );
}
