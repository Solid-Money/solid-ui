import { useQuery } from '@tanstack/react-query';

import { canRetryAiKey, fetchAiKeyOverview } from '@/lib/api/ai-key';

/**
 * What the key in this browser has and has used. Read again every `everyMs`
 * while something is awaited; the backend allows 20 reads a minute.
 */
export const useAiKeyOverview = (secret: string | null | undefined, everyMs = 30_000) =>
  useQuery({
    queryKey: ['ai-key-overview', secret],
    enabled: !!secret,
    queryFn: () => fetchAiKeyOverview(secret!),
    refetchInterval: query =>
      // A key that was replaced or removed stays that way.
      query.state.error && !canRetryAiKey(query.state.error) ? false : everyMs,
    retry: (count, error) => count < 2 && canRetryAiKey(error),
    // Kept in memory between the workspace's pages; signing out clears it.
    gcTime: 60_000,
  });
