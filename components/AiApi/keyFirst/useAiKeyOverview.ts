import { useQuery } from '@tanstack/react-query';

import { type AiKeyOverview, canRetryAiKey, fetchAiKeyOverview } from '@/lib/api/ai-key';

export const aiKeyOverviewQuery = (secret: string | null | undefined) => ({
  queryKey: ['ai-key-overview', secret],
  queryFn: () => fetchAiKeyOverview(secret!),
  // Kept in memory between the workspace's pages; logging out clears it.
  gcTime: 60_000,
});

/**
 * What the key in this browser has and has used. Read again every `everyMs`
 * while something is awaited; the backend allows 20 reads a minute.
 */
export const useAiKeyOverview = (secret: string | null | undefined, everyMs = 30_000) =>
  useQuery({
    ...aiKeyOverviewQuery(secret),
    enabled: !!secret,
    refetchInterval: query =>
      // A key that was replaced or removed stays that way.
      query.state.error && !canRetryAiKey(query.state.error) ? false : everyMs,
    retry: (count, error) => count < 2 && canRetryAiKey(error),
  });

/**
 * Whether a key's owner has to log in before paying: a key from when none was
 * asked for, which nothing but this browser could open again. One paid for by
 * card has its email from Stripe, and is let be.
 *
 * Only a plain no counts: a backend that can't send log-in links says nothing.
 */
export const needsAiLogin = ({ loggedIn, email }: Pick<AiKeyOverview, 'loggedIn' | 'email'>) =>
  loggedIn === false && !email;
