import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Redirect, router, useIsFocused } from 'expo-router';
import Head from 'expo-router/head';
import { useShallow } from 'zustand/react/shallow';

import { Problem, Submit } from '@/components/AiApi/AiKeySheets';
import AiKeyAccountLayout from '@/components/AiApi/keyFirst/AiKeyAccountLayout';
import AiKeyAccountSteps from '@/components/AiApi/keyFirst/AiKeyAccountSteps';
import { useAiKeyOverview } from '@/components/AiApi/keyFirst/useAiKeyOverview';
import { useStillHere } from '@/components/AiApi/keyFirst/useStillHere';
import PasskeySupportGate from '@/components/PasskeySupportGate';
import { path } from '@/constants/path';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { usePrefetchBotProtection } from '@/hooks/usePrefetchBotProtection';
import { CAN_BUY_AI_API_CREDITS } from '@/lib/aiApiCredits';
import { useBrowserAiKey } from '@/lib/aiKeyBrowser';
import { AI_KEY_TOP_UP, aiKeyRegisterHref } from '@/lib/aiKeyRegistration';
import { track } from '@/lib/analytics';
import { saveAiKeyToAccount } from '@/lib/api/ai-api';
import { aiKeyErrorMessage, type AiKeyOverview } from '@/lib/api/ai-key';
import { Status } from '@/lib/types';
import { withRefreshToken } from '@/lib/utils';
import { useUserStore } from '@/store/useUserStore';

/**
 * Between a key and its first top-up: a Solid account to keep it in. Sign-up
 * and login both finish back here, and whoever is signed in has the key saved
 * to their account at once, so this page is passed through more than it is seen.
 */
export default function AiApi3Account() {
  const focused = useIsFocused();
  const here = useStillHere();
  usePrefetchBotProtection(CAN_BUY_AI_API_CREDITS);
  const secret = useBrowserAiKey();
  const { data, error, refetch } = useAiKeyOverview(CAN_BUY_AI_API_CREDITS ? secret : null);
  // Login empties the query cache before its passkey prompt. The steps must stay
  // open through that, to say so when the prompt is refused.
  const [last, setLast] = useState<{ secret: string; overview: AiKeyOverview } | null>(null);
  useEffect(() => {
    if (secret && data) setLast({ secret, overview: data });
  }, [secret, data]);
  const overview = data ?? (last?.secret === secret ? last?.overview : undefined);
  const { hydrated, userId, loggingIn } = useUserStore(
    useShallow(state => ({
      hydrated: state._hasHydrated,
      userId: state.users.find(user => user.selected)?.userId,
      // The user is stored before login is over, and login then moves the page.
      loggingIn: state.loginInfo.status === Status.PENDING,
    })),
  );
  const [problem, setProblem] = useState<string | null>(null);
  const saving = useRef(false);

  const needsAccount = !!overview && !!aiKeyRegisterHref(overview);
  // This page stays open under the passkey and setup steps, which store the
  // user before they are done: it has to wait until they come back to it.
  const canSave = focused && needsAccount && hydrated && !!userId && !loggingIn;

  const save = useCallback(async () => {
    if (!secret || saving.current) return;
    saving.current = true;
    setProblem(null);
    try {
      await withRefreshToken(() => saveAiKeyToAccount(secret));
      track(TRACKING_EVENTS.AI_KEY_SAVED);
      // The dashboard goes by it: what is kept still says there is no account.
      await refetch();
      if (here.current) router.replace(AI_KEY_TOP_UP);
    } catch (failure) {
      track(TRACKING_EVENTS.AI_KEY_SAVE_FAILED);
      setProblem(await aiKeyErrorMessage(failure));
    } finally {
      saving.current = false;
    }
  }, [secret, refetch, here]);

  useEffect(() => {
    if (canSave) void save();
  }, [canSave, save]);

  if (!CAN_BUY_AI_API_CREDITS) return <Redirect href={path.ONBOARDING} />;
  if (secret === null) return <Redirect href={path.AI_KEY_FIRST} />;
  // The dashboard says what is wrong with a key, and can find another.
  if (error && !overview) return <Redirect href={path.AI_KEY_DASHBOARD} />;
  if (overview && !needsAccount) return <Redirect href={AI_KEY_TOP_UP} />;

  let content;
  if (canSave && problem) {
    content = (
      <AiKeyAccountLayout step="Save your key">
        <View className="gap-4">
          <Problem>{problem}</Problem>
          <Submit label="Try again" busy={false} disabled={false} onPress={() => void save()} />
        </View>
      </AiKeyAccountLayout>
    );
  } else if (needsAccount && hydrated && !userId) {
    // Kept while logging in, so a refused passkey is answered where it was asked.
    content = (
      <PasskeySupportGate>
        <AiKeyAccountSteps />
      </PasskeySupportGate>
    );
  } else {
    content = (
      <View className="flex-1 items-center justify-center bg-[#111]">
        <ActivityIndicator color="#94F27F" />
      </View>
    );
  }

  return (
    <>
      <Head>
        <title>Solid AI API | Create your account</title>
        <meta name="robots" content="noindex" />
      </Head>
      {content}
    </>
  );
}
