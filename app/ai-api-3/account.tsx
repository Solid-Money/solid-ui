import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import Head from 'expo-router/head';

import { AI_API_BRAND } from '@/components/AiApi/AiApiPrimitives';
import AiKeyAccountLayout, {
  AiKeyBadge,
  AiKeyTitle,
} from '@/components/AiApi/keyFirst/AiKeyAccountLayout';
import {
  CheckEmail,
  EnterEmail,
  LinkExpired,
  LinkFailed,
  useSendAiLoginLink,
} from '@/components/AiApi/keyFirst/AiKeyLoginSteps';
import { useAiKeyOffer } from '@/components/AiApi/keyFirst/useAiKeyOffer';
import { needsAiLogin, useAiKeyOverview } from '@/components/AiApi/keyFirst/useAiKeyOverview';
import { useAiLoginLink } from '@/components/AiApi/keyFirst/useAiLoginLink';
import { path } from '@/constants/path';
import { CAN_BUY_AI_API_CREDITS } from '@/lib/aiApiCredits';
import { useBrowserAiKey } from '@/lib/aiKeyBrowser';
import { leaveForAiLanding } from '@/lib/aiKeyLanding';
import { type AiLoginWait, keepAiLoginWait, readAiLoginWait } from '@/lib/aiLoginWait';

/** While the link may be opened in another tab: this one then follows. */
const WAITING_MS = 5_000;

/**
 * Between "Get API key" and the key: an email, and the link we send to it. The
 * link opens this page too, with its token (lib/aiKeyLink.ts).
 *
 * Every step is this one page, and the only way on from it is the redirect
 * below: whatever puts the account's key in this browser, here or in another
 * tab, is noticed there.
 */
export default function AiApi3Account() {
  const secret = useBrowserAiKey();
  const { link, retry, dismiss } = useAiLoginLink();
  const [wait, setWait] = useState<AiLoginWait | null>(null);
  // A reload keeps what was sent. Not known while the page is drawn ahead of time.
  useEffect(() => setWait(readAiLoginWait()), []);
  const [email, setEmail] = useState('');
  const { data: offer } = useAiKeyOffer();
  const { data: overview, error } = useAiKeyOverview(
    CAN_BUY_AI_API_CREDITS ? secret : null,
    wait ? WAITING_MS : undefined,
  );

  const waitFor = (next: AiLoginWait | null) => {
    keepAiLoginWait(next);
    setWait(next);
  };
  const send = useSendAiLoginLink(sent => {
    setEmail(sent.email);
    dismiss();
    waitFor(sent);
  });

  const isIn = link.step === 'none' && !!overview && !needsAiLogin(overview);
  useEffect(() => {
    if (isIn) keepAiLoginWait(null);
  }, [isIn]);

  if (!CAN_BUY_AI_API_CREDITS) return <Redirect href={path.ONBOARDING} />;
  if (isIn) return <Redirect href={path.AI_KEY_DASHBOARD} />;

  const leave = () => (secret ? router.replace(path.AI_KEY_DASHBOARD) : leaveForAiLanding());
  const askAgain = () => {
    if (wait) setEmail(wait.email);
    send.clear();
    dismiss();
    waitFor(null);
  };

  let content;
  if (link.step === 'expired') {
    content = (
      <AiKeyAccountLayout step={1} name="expired" onBack={leave}>
        <LinkExpired email={link.email} send={send} onAnother={askAgain} />
      </AiKeyAccountLayout>
    );
  } else if (link.step === 'failed') {
    content = (
      <AiKeyAccountLayout step={1} name="failed" onBack={leave}>
        <LinkFailed message={link.message} onRetry={retry} onAnother={askAgain} />
      </AiKeyAccountLayout>
    );
  } else if (link.step === 'opening') {
    content = (
      <AiKeyAccountLayout step={2} name="opening">
        <AiKeyBadge>
          <ActivityIndicator color={AI_API_BRAND} />
        </AiKeyBadge>
        <AiKeyTitle title="Opening your account">This takes a few seconds.</AiKeyTitle>
      </AiKeyAccountLayout>
    );
  } else if (secret === undefined || (secret && !overview && !error)) {
    // Which step this is isn't known yet: the wrong one must not flash by.
    content = (
      <AiKeyAccountLayout step={1} name="loading">
        <View className="h-[300px] items-center justify-center">
          <ActivityIndicator color={AI_API_BRAND} />
        </View>
      </AiKeyAccountLayout>
    );
  } else if (wait) {
    content = (
      <AiKeyAccountLayout
        step={1}
        name="sent"
        // A new link being sent would bring this step back over the email.
        onBack={send.isPending ? undefined : askAgain}
      >
        <CheckEmail wait={wait} send={send} onChange={askAgain} />
      </AiKeyAccountLayout>
    );
  } else {
    content = (
      <AiKeyAccountLayout step={1} name="email" onBack={leave}>
        <EnterEmail
          initialEmail={email}
          send={send}
          bonus={(offer?.available && offer.firstTopUpBonus) || null}
        />
      </AiKeyAccountLayout>
    );
  }

  return (
    <>
      <Head>
        <title>Solid AI API | Get your API key</title>
        <meta name="robots" content="noindex" />
      </Head>
      {content}
    </>
  );
}
