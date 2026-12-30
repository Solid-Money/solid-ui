import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { getBrowserAiKey, setBrowserAiKey } from '@/lib/aiKeyBrowser';
import { forgetAiLoginToken, getAiLoginToken, subscribeAiKeyLinkToken } from '@/lib/aiKeyLink';
import { track } from '@/lib/analytics';
import {
  addExistingAiKey,
  aiKeyErrorMessage,
  expiredAiLoginLink,
  fetchAiKeyOverview,
  openAiLoginLink,
} from '@/lib/api/ai-key';

import { aiKeyOverviewQuery } from './useAiKeyOverview';

export type AiLoginLink =
  /** No link, or it has done its job. */
  | { step: 'none' }
  | { step: 'opening' }
  | { step: 'expired'; email: string | null }
  | { step: 'failed'; message: string };

const sameEmail = (one: string | null, other: string | null) =>
  !!one && one.trim().toLowerCase() === other?.trim().toLowerCase();

/**
 * The key this browser keeps after logging in. One it had before may be in the
 * user's apps already, so it goes into the account when it is plainly theirs:
 * paid for with this email, or never paid for and the account is new. Any other
 * is left alone: it goes on working where it is used, and can be added by hand.
 */
const keyAfterLogin = async (login: {
  secret: string;
  email: string;
  isNew: boolean;
}): Promise<string> => {
  const before = getBrowserAiKey();
  if (!before || before === login.secret) return login.secret;
  try {
    const { loggedIn, email, purchasedUsd } = await fetchAiKeyOverview(before);
    if (loggedIn !== false) return login.secret;
    const theirs = email ? sameEmail(email, login.email) : login.isNew && purchasedUsd === 0;
    if (!theirs) return login.secret;
    await addExistingAiKey(login.secret, before);
    return before;
  } catch {
    // Refused or unreachable: the account's own key works either way.
    return login.secret;
  }
};

/** Whether this browser is in the account an old link was for, and needs no new one. */
const alreadyIn = async (email: string | null): Promise<boolean> => {
  const secret = getBrowserAiKey();
  if (!secret) return false;
  const overview = await fetchAiKeyOverview(secret).catch(() => null);
  return !!overview?.loggedIn && (!email || sameEmail(email, overview.email));
};

/**
 * Opens the account an emailed link is for, once per link. It only stores the
 * key: the page sees it and moves on, so there is one redirect and not two.
 */
export const useAiLoginLink = () => {
  const queries = useQueryClient();
  const token = useSyncExternalStore(subscribeAiKeyLinkToken, getAiLoginToken, () => null);
  const [result, setResult] = useState<Extract<AiLoginLink, { step: 'expired' | 'failed' }> | null>(
    null,
  );
  const opening = useRef<string | null>(null);

  const open = useCallback(
    async (link: string) => {
      if (opening.current === link) return;
      opening.current = link;
      setResult(null);
      try {
        const login = await openAiLoginLink(link);
        const secret = await keyAfterLogin(login);
        // The workspace is then drawn at once. Without it, it loads by itself.
        await queries
          .fetchQuery({ ...aiKeyOverviewQuery(secret), staleTime: 0, retry: 1 })
          .catch(() => undefined);
        track(TRACKING_EVENTS.AI_KEY_LOGGED_IN, { new_account: login.isNew });
        setBrowserAiKey(secret);
        forgetAiLoginToken();
      } catch (error) {
        const expired = await expiredAiLoginLink(error);
        if (!expired) {
          // The link stays, to try again with.
          setResult({ step: 'failed', message: await aiKeyErrorMessage(error) });
          return;
        }
        if (!(await alreadyIn(expired.email))) {
          track(TRACKING_EVENTS.AI_KEY_LOGIN_LINK_EXPIRED);
          setResult({ step: 'expired', email: expired.email });
        }
        forgetAiLoginToken();
      } finally {
        opening.current = null;
      }
    },
    [queries],
  );

  useEffect(() => {
    if (token) void open(token);
  }, [token, open]);

  let link: AiLoginLink = { step: 'none' };
  if (result) link = result;
  else if (token) link = { step: 'opening' };
  return {
    link,
    retry: () => {
      if (token) void open(token);
    },
    /** Back to asking for an email. */
    dismiss: () => {
      setResult(null);
      forgetAiLoginToken();
    },
  };
};
