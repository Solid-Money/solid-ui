import { useEffect } from 'react';

import { prefetchBotProtection } from '@/lib/botProtection';

/**
 * Get bot protection ready while a screen that makes protected requests
 * (sign-up, recovery, email change) is open: an App Check token on iOS and
 * Android, the Turnstile script on the web. Without it the first request waits
 * for a first attestation, which can outlast the request's wait for a token.
 *
 * Pass `enabled` to hold off until the user is about to need it; each change
 * to true prefetches again, which costs nothing while a token is cached.
 */
export function usePrefetchBotProtection(enabled = true) {
  useEffect(() => {
    if (enabled) prefetchBotProtection();
  }, [enabled]);
}
