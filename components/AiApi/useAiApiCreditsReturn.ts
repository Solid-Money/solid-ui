import { useEffect, useMemo, useRef, useState } from 'react';
import Toast from 'react-native-toast-message';
import { router, useLocalSearchParams } from 'expo-router';

import { TRACKING_EVENTS } from '@/constants/tracking-events';
import {
  type AiApiKeyDraft,
  clearPendingCreditsPurchase,
  readPendingCreditsPurchase,
} from '@/lib/aiApiCredits';
import { track } from '@/lib/analytics';

import { formatAiApiBalance, formatAiApiUsd } from './aiApiFormat';
import { creditsNeeded, paysByCard } from './aiApiPage';

import type { AiApiOverview } from '@/lib/types/ai-api';

/** Stripe usually tells us within seconds. After this, say it is taking long. */
export const CREDITS_LATE_MS = 60 * 1000;

/** How long to keep refreshing when there is no balance from before paying to compare with. */
export const CREDITS_CHECK_MS = 15 * 1000;

/**
 * `null` when not back from Stripe. `waiting` while a payment is on its way to
 * the credit balance, `late` once that has taken too long. `checking` when
 * nothing says what the balance was before: the credits may be in it already,
 * so it only refreshes for a moment and never claims a delay.
 */
export type AiApiCreditsReturn = 'waiting' | 'late' | 'checking' | null;

/**
 * Stripe's way back, `?credits=success` or `?credits=cancelled`, read before
 * the overview is asked for. Success only says the user paid. The parameter
 * stays in the address until the credits land, so a reload keeps waiting.
 */
export const useAiApiCreditsReturn = (userId: string | undefined): AiApiCreditsReturn => {
  const { credits } = useLocalSearchParams<{ credits?: string }>();
  const waiting = credits === 'success';
  const [late, setLate] = useState(false);
  // Missing when the link opened the installed app, or the browser kept nothing.
  const knowsBefore = useMemo(
    () => waiting && readPendingCreditsPurchase(userId) !== null,
    [waiting, userId],
  );

  useEffect(() => {
    if (!waiting) return;
    if (!knowsBefore) {
      const timer = setTimeout(() => {
        track(TRACKING_EVENTS.AI_API_CREDITS_RETURNED, { outcome: 'unconfirmed' });
        router.setParams({ credits: undefined });
      }, CREDITS_CHECK_MS);
      return () => clearTimeout(timer);
    }
    const timer = setTimeout(() => setLate(true), CREDITS_LATE_MS);
    return () => {
      clearTimeout(timer);
      setLate(false);
    };
  }, [waiting, knowsBefore]);

  if (!waiting) return null;
  if (!knowsBefore) return 'checking';
  return late ? 'late' : 'waiting';
};

/** What the user has after paying, and whether it pays for their agents yet. */
const landedMessage = ({ billing, walletMinimumUsd }: AiApiOverview): string => {
  const balance = formatAiApiBalance(billing.credits?.balanceUsd ?? 0);
  if (paysByCard(billing)) return `You have ${balance} of credits left.`;
  // Not enough for what they already owe, so the purchase left them on the Wallet.
  const needed = creditsNeeded(billing, walletMinimumUsd);
  return `You have ${balance}, but still pay from your Wallet.${
    needed > 0 ? ` Your agents need ${formatAiApiUsd(needed)} more to run on credits.` : ''
  }`;
};

/**
 * Finish the way back once the overview answers: say what happened, and hand
 * back the new-key form when credits were bought from it.
 */
export const useFinishAiApiCreditsReturn = ({
  userId,
  overview,
  onLanded,
  onResumeKey,
}: {
  userId: string | undefined;
  overview: AiApiOverview | undefined;
  onLanded: () => void;
  onResumeKey: (draft: AiApiKeyDraft, outcome: 'success' | 'cancelled') => void;
}) => {
  const { credits: outcome } = useLocalSearchParams<{ credits?: string }>();
  const balance = overview?.billing.credits?.balanceUsd;
  const purchased = overview?.billing.credits?.purchasedUsd;
  /**
   * The lowest balance seen since before paying. Any rise above it is the
   * payment: usage only ever takes the balance down. Only for when the total
   * bought isn't known from before and now.
   */
  const lowest = useRef<number | null>(null);
  const finished = useRef(false);

  useEffect(() => {
    if (outcome !== 'success' && outcome !== 'cancelled') {
      lowest.current = null;
      finished.current = false;
      return;
    }
    if (!overview || !userId || finished.current) return;
    const pending = readPendingCreditsPurchase(userId);

    if (outcome === 'success') {
      if (balance === undefined) return;
      if (pending?.purchasedUsd !== undefined && purchased !== undefined) {
        if (purchased <= pending.purchasedUsd) return;
      } else {
        const before = lowest.current ?? pending?.balanceUsd ?? balance;
        if (balance <= before) {
          lowest.current = balance;
          return;
        }
      }
      Toast.show({
        type: 'success',
        text1: 'Credits added',
        text2: landedMessage(overview),
      });
      onLanded();
    } else {
      Toast.show({
        type: 'info',
        text1: 'Payment cancelled',
        text2: 'Your card wasn’t charged.',
      });
    }

    finished.current = true;
    track(TRACKING_EVENTS.AI_API_CREDITS_RETURNED, { outcome });
    clearPendingCreditsPurchase();
    router.setParams({ credits: undefined });
    if (pending?.draft) onResumeKey(pending.draft, outcome);
  }, [outcome, overview, balance, purchased, userId, onLanded, onResumeKey]);
};
