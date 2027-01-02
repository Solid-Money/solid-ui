import { useEffect, useReducer, useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { AI_API_BRAND } from '@/components/AiApi/AiApiPrimitives';
import { useBrowserAiKey } from '@/lib/aiKeyBrowser';
import { type AiLoginWait, keepAiLoginWait, readAiLoginWait } from '@/lib/aiLoginWait';

import AiKeyAccountLayout, { AiKeyBadge, AiKeyTitle } from './AiKeyAccountLayout';
import {
  CheckEmail,
  EnterEmail,
  LinkExpired,
  LinkFailed,
  useSendAiLoginLink,
} from './AiKeyLoginSteps';
import { useAiKeyOffer } from './useAiKeyOffer';
import { useAiLoginLink } from './useAiLoginLink';

/**
 * The key this browser holds, looked at again whenever the tab is back in
 * front. A log-in link opens in a tab of its own and stores the key there:
 * the `storage` event says so, and coming back to this tab makes sure.
 */
export const useAiKeyHere = (): string | null | undefined => {
  const secret = useBrowserAiKey();
  const [, look] = useReducer((times: number) => times + 1, 0);
  useEffect(() => {
    window.addEventListener?.('focus', look);
    return () => window.removeEventListener?.('focus', look);
  }, []);
  return secret;
};

/**
 * The key-first log-in, for a page that needs the account's key before it can
 * go on: an email, and the link sent to it. It only gets the key into this
 * browser; the page sees it there and carries on by itself, and forgets the
 * wait (`keepAiLoginWait(null)`) once the key works.
 */
const AiKeyLoginGate = ({
  title,
  body,
  then,
  onBack,
  showBonus = true,
}: {
  title: string;
  body: string;
  /** What to do once the link is open. */
  then: string;
  onBack?: () => void;
  /** The first top-up offer, for someone who may be new. Not for logging in again. */
  showBonus?: boolean;
}) => {
  const { link, retry, dismiss } = useAiLoginLink();
  const { data: offer } = useAiKeyOffer();
  const [wait, setWait] = useState<AiLoginWait | null>(null);
  // A reload keeps what was sent. Not known while the page is drawn ahead of time.
  useEffect(() => setWait(readAiLoginWait()), []);
  const [email, setEmail] = useState('');

  const waitFor = (next: AiLoginWait | null) => {
    keepAiLoginWait(next);
    setWait(next);
  };
  const send = useSendAiLoginLink(sent => {
    setEmail(sent.email);
    dismiss();
    waitFor(sent);
  });
  const askAgain = () => {
    if (wait) setEmail(wait.email);
    send.clear();
    dismiss();
    waitFor(null);
  };

  if (link.step === 'expired') {
    return (
      <AiKeyAccountLayout step={1} name="expired" onBack={onBack}>
        <LinkExpired email={link.email} send={send} onAnother={askAgain} />
      </AiKeyAccountLayout>
    );
  }
  if (link.step === 'failed') {
    return (
      <AiKeyAccountLayout step={1} name="failed" onBack={onBack}>
        <LinkFailed message={link.message} onRetry={retry} onAnother={askAgain} />
      </AiKeyAccountLayout>
    );
  }
  if (link.step === 'opening') {
    return (
      <AiKeyAccountLayout step={1} name="opening">
        <AiKeyBadge>
          <ActivityIndicator color={AI_API_BRAND} />
        </AiKeyBadge>
        <AiKeyTitle title="Opening your account">This takes a few seconds.</AiKeyTitle>
      </AiKeyAccountLayout>
    );
  }
  if (wait) {
    return (
      <AiKeyAccountLayout
        step={1}
        name="sent"
        // A new link being sent would bring this step back over the email.
        onBack={send.isPending ? undefined : askAgain}
      >
        <CheckEmail wait={wait} send={send} onChange={askAgain} then={then} />
      </AiKeyAccountLayout>
    );
  }
  return (
    <AiKeyAccountLayout step={1} name="email" onBack={onBack}>
      <EnterEmail
        initialEmail={email}
        send={send}
        // A new customer connecting an agent tops up next: the offer is worth knowing now.
        bonus={(showBonus && offer?.available && offer.firstTopUpBonus) || null}
        title={title}
        body={body}
      />
    </AiKeyAccountLayout>
  );
};

export default AiKeyLoginGate;
