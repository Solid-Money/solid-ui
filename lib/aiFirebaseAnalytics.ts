import { initializeAnalytics, logEvent } from 'firebase/analytics';

import type { FirebaseApp } from 'firebase/app';

/**
 * Only imported in production, as QA would report to the same Analytics
 * property. Importing it is enough for that: Remote Config starts Analytics by
 * itself when it finds it, to say which test a visitor is in.
 */
export const startAiAnalytics = (app: FirebaseApp) => {
  // GTM already reports page views to this property, so Firebase must not. It
  // shares GTM's `dataLayer`: on a queue of its own, a second Google tag takes
  // over from GTM's, and page views inside the app go missing.
  const analytics = initializeAnalytics(app, { config: { send_page_view: false } });
  return (event: string) =>
    new Promise<void>(resolve => {
      logEvent(analytics, event, { event_callback: () => resolve() });
    });
};
