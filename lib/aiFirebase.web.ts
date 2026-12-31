import { isProduction } from '@/lib/config';

import type { AiFirebaseEvent } from './aiFirebase';

/** After this the page keeps the text it has: a button mustn't change late. */
const TEXT_PATIENCE_MS = 2500;

// Firebase is loaded only when used, so no page waits for it. When it can't be
// loaded or reached, whatever called goes on as if it weren't there.
const load = () =>
  Promise.all([
    import('./aiFirebaseClient'),
    isProduction ? import('./aiFirebaseAnalytics') : undefined,
  ]).then(([client, analytics]) => ({ client, analytics: analytics?.startAiAnalytics ?? null }));

/** Resolves once sent. With an ad blocker that can be never, so don't wait on it alone. */
export const logAiFirebaseEvent = (event: AiFirebaseEvent): Promise<void> =>
  load()
    .then(({ client, analytics }) => client.logAiFirebaseEvent(event, analytics))
    .catch(() => undefined);

/** The text to put on the button, or '' to leave it as it is. */
export const fetchAiCtaText = (url: string): Promise<string> => {
  const deadline = Date.now() + TEXT_PATIENCE_MS;
  return load()
    .then(({ client, analytics }) => client.fetchAiCtaText(url, deadline, analytics))
    .catch(() => '');
};
