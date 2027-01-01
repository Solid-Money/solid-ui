import { useEffect, useRef, useState } from 'react';

import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { logAiFirebaseEvent } from '@/lib/aiFirebase';
import { type AiKeyTopUp, forgetAiKeyTopUp, readAiKeyTopUp } from '@/lib/aiKeyBrowser';
import { track } from '@/lib/analytics';
import { pushApiKeyCreated } from '@/lib/gtm';

import type { AiKeyOverview } from '@/lib/api/ai-key';

/** Long enough for a slow webhook, short enough not to leave someone staring. */
const PATIENCE_MS = 60_000;

interface PendingTopUp {
  secret: string;
  topUp: AiKeyTopUp;
}
/** Kept past the page that Stripe returned to: the user may move on before it lands. */
let pending: PendingTopUp | null = null;

export type AiKeyPaymentState =
  | { step: 'none' }
  | { step: 'confirming'; slow: boolean }
  | { step: 'added'; amountUsd: number; bonusUsd: number };

/**
 * A payment on its way back from Stripe. It shows once Stripe has told the
 * backend, which can be after the buyer is here: `overview` is read until then.
 *
 * `returned` is Stripe's own "success"; what was bought is what the browser
 * kept before leaving, so a reload once it has landed shows nothing again.
 */
export const useAiKeyPayment = (
  returned: boolean,
  secret: string | null | undefined,
  overview: AiKeyOverview | undefined,
) => {
  const [found, setFound] = useState<PendingTopUp | null>(null);
  // Another key's payments say nothing about this one's.
  const topUp = found && found.secret === secret ? found.topUp : null;
  const [slow, setSlow] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  // To the cent: the two are sums of cents kept as dollars. This payment's own
  // amount, since what was bought can also rise from another device.
  const extraUsd =
    topUp && overview ? overview.purchasedUsd - topUp.purchasedUsd - topUp.amountUsd : NaN;
  const landed = extraUsd > -0.005;
  const reported = useRef(false);

  // Not as the page is first drawn: that can be ahead of time, where neither
  // the address nor the browser's storage is known.
  useEffect(() => {
    if (returned && secret && !pending) {
      const topUp = readAiKeyTopUp();
      if (topUp) pending = { secret, topUp };
    }
    setFound(kept => kept ?? pending);
  }, [returned, secret]);
  useEffect(() => {
    if (!topUp || landed) return;
    const timer = setTimeout(() => setSlow(true), PATIENCE_MS);
    return () => clearTimeout(timer);
  }, [landed, topUp]);
  useEffect(() => {
    if (!landed || !overview || reported.current) return;
    reported.current = true;
    pending = null;
    forgetAiKeyTopUp();
    track(TRACKING_EVENTS.AI_KEY_READY, { balance_usd: overview.balanceUsd });
    void logAiFirebaseEvent('ai_topup');
    // A key counts for the ads once it is paid for, as on the other pages.
    if (topUp?.purchasedUsd === 0) {
      pushApiKeyCreated(`${overview.key.last4}-${Date.parse(overview.key.createdAt)}`);
    }
  }, [landed, overview, topUp]);

  let state: AiKeyPaymentState = { step: 'none' };
  if (topUp && !dismissed) {
    state = landed
      ? {
          step: 'added',
          amountUsd: topUp.amountUsd,
          // Added in one go with the payment that earned it. With another one in
          // between it can be that one's, so then nothing is said of it here.
          bonusUsd:
            topUp.bonusUsd === undefined || extraUsd > 0.005
              ? 0
              : Math.max(0, (overview?.bonusUsd ?? 0) - topUp.bonusUsd),
        }
      : { step: 'confirming', slow };
  }
  return { state, waiting: !!topUp && !landed, dismiss: () => setDismissed(true) };
};
