import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { logAiFirebaseEvent } from '@/lib/aiFirebase';
import {
  markAiKeyDeposit,
  readAiKeyDepositWatch,
  useAiKeyDepositWatch,
  watchAiKeyDeposits,
} from '@/lib/aiKeyBrowser';
import { track } from '@/lib/analytics';
import {
  type AiCryptoDeposit,
  type AiKeyOverview,
  canRetryAiKey,
  fetchAiCryptoDeposits,
} from '@/lib/api/ai-key';
import { pushApiKeyCreated } from '@/lib/gtm';

/** Bitcoin can take over an hour. After this it is still added, and still emailed about. */
const WATCHED_MS = 3 * 60 * 60_000;
/** The clock that dates a payment is the server's, and this browser's can be ahead of it. */
const CLOCK_SLACK_MS = 10 * 60_000;
const SOON_MS = 8_000;
const LATER_MS = 20_000;

export const isDepositOver = ({ state }: AiCryptoDeposit) =>
  state === 'added' || state === 'returned';

/**
 * Start looking out for a payment to the account's own address, and say which
 * ones were there already: none of those is the one about to be made.
 */
export const startAiKeyDeposit = async (secret: string): Promise<string[]> => {
  const now = Date.now();
  const since = Math.min(now, readAiKeyDepositWatch()?.since ?? now);
  const before = await fetchAiCryptoDeposits(secret, since - CLOCK_SLACK_MS);
  watchAiKeyDeposits(
    before.filter(isDepositOver).map(({ id }) => id),
    // One still on its way stays in sight.
    before.every(isDepositOver) ? now : since,
  );
  return before.map(({ id }) => id);
};

/** Payments to the account's address since one was last awaited, newest first. */
export const useAiKeyDeposits = (secret: string | null | undefined, soon = false) => {
  const watch = useAiKeyDepositWatch();
  const since = watch?.since ?? 0;
  const { data } = useQuery({
    // Under the overview's key, so what clears that on logging out clears this too.
    queryKey: ['ai-key-overview', secret, 'deposits', since],
    enabled: !!secret && since > 0,
    queryFn: () => fetchAiCryptoDeposits(secret!, since - CLOCK_SLACK_MS),
    gcTime: 60_000,
    // Awaiting another payment asks from another moment: what is known stays meanwhile.
    placeholderData: (known, from) => (from?.queryKey[1] === secret ? known : undefined),
    refetchInterval: query => {
      if (query.state.error && !canRetryAiKey(query.state.error)) return false;
      const underway = query.state.data?.some(deposit => !isDepositOver(deposit));
      if (!underway && Date.now() - since > WATCHED_MS) return false;
      return soon || underway ? SOON_MS : LATER_MS;
    },
    retry: (count, error) => count < 2 && canRetryAiKey(error),
  });
  return { deposits: data ?? [], watch };
};

/**
 * The payment to tell the user about on the workspace's pages, until they close
 * it. Once one is added the balance is read again, and the payment counted.
 */
export const useAiKeyDepositNotice = (
  secret: string | null | undefined,
  overview: AiKeyOverview | undefined,
) => {
  const queries = useQueryClient();
  const { deposits, watch } = useAiKeyDeposits(secret);
  useEffect(() => {
    if (!secret || !overview) return;
    for (const { id, state, addedUsd } of deposits) {
      if (state !== 'added' || watch?.seen.includes(id)) continue;
      // Another tab may have been first.
      if (!markAiKeyDeposit('counted', id)) continue;
      void queries.invalidateQueries({ queryKey: ['ai-key-overview', secret], exact: true });
      track(TRACKING_EVENTS.AI_KEY_READY, { added_usd: addedUsd, method: 'crypto' });
      void logAiFirebaseEvent('ai_topup');
      const isFirst =
        overview.purchasedUsd === 0 || Math.abs(overview.purchasedUsd - (addedUsd ?? 0)) < 0.005;
      // A key counts for the ads once it is paid for, however it is.
      if (isFirst) {
        pushApiKeyCreated(`${overview.key.last4}-${Date.parse(overview.key.createdAt)}`);
      }
    }
  }, [deposits, watch, secret, overview, queries]);

  const unseen = deposits.filter(({ id }) => !watch?.seen.includes(id));
  const deposit = unseen.find(row => !isDepositOver(row)) ?? unseen[0] ?? null;
  return {
    deposit,
    dismiss: () => {
      if (deposit) markAiKeyDeposit('seen', deposit.id);
    },
  };
};
