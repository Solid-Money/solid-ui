/**
 * Firebase for the button text test on `/ai4`: Remote Config picks the text and
 * Analytics counts what follows. The landing page and the app both use it, under
 * the same app name: Firebase knows a visitor by it, and the test needs the key
 * and the payment to be the same visitor's. Loaded through aiFirebase.web.ts.
 *
 * Not through `track()`: these are the test's own goals, and only for Firebase.
 */
import { initializeAnalytics, logEvent } from 'firebase/analytics';
import { initializeApp } from 'firebase/app';
import {
  activate,
  fetchConfig,
  getRemoteConfig,
  getString,
  setCustomSignals,
} from 'firebase/remote-config';

import {
  EXPO_PUBLIC_FIREBASE_API_KEY,
  EXPO_PUBLIC_FIREBASE_APP_ID,
  EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID,
  EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  isProduction,
} from '@/lib/config';

import type { AiFirebaseEvent } from './aiFirebase';

const APP_NAME = 'solid-ai';
/** Remote Config refuses all signals when one is longer. */
const MAX_SIGNAL_LENGTH = 500;

const start = () => {
  if (!EXPO_PUBLIC_FIREBASE_APP_ID || !EXPO_PUBLIC_FIREBASE_API_KEY) return null;
  const app = initializeApp(
    {
      apiKey: EXPO_PUBLIC_FIREBASE_API_KEY,
      appId: EXPO_PUBLIC_FIREBASE_APP_ID,
      authDomain: EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
      measurementId: EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID,
      messagingSenderId: EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
      projectId: EXPO_PUBLIC_FIREBASE_PROJECT_ID,
      storageBucket: EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
    },
    APP_NAME,
  );
  // QA would report to the same Analytics property, as with the ad conversions.
  if (!isProduction) return { app, log: null };
  try {
    // GTM already reports page views to this property, so Firebase must not. It
    // shares GTM's `dataLayer`: on a queue of its own, a second Google tag takes
    // over from GTM's, and page views inside the app go missing.
    const analytics = initializeAnalytics(app, { config: { send_page_view: false } });
    const log = (event: string) =>
      new Promise<void>(resolve => {
        logEvent(analytics, event, { event_callback: () => resolve() });
      });
    return { app, log };
  } catch {
    // The text doesn't depend on it.
    return { app, log: null };
  }
};

let started: ReturnType<typeof start> | null = null;
const firebase = () => (started ??= start());

export const logAiFirebaseEvent = async (event: AiFirebaseEvent): Promise<void> => {
  await firebase()?.log?.(event);
};

const adSignals = (url: string) => {
  const params = new URL(url).searchParams;
  if (!params.has('gclid') && !params.has('ad')) return null;
  // Firebase remembers signals: without an ad here, an earlier visit's must go.
  return { lp: 'ai4_ads', ad: params.get('ad')?.slice(0, MAX_SIGNAL_LENGTH) || null };
};

/** Rejects when Firebase can't be reached. */
export const fetchAiCtaText = async (url: string, deadline: number): Promise<string> => {
  const ready = firebase();
  const patience = deadline - Date.now();
  if (!ready || patience <= 0) return '';
  const config = getRemoteConfig(ready.app);
  // By default an answer is kept for 12 hours, even for a visit from another ad.
  config.settings = { minimumFetchIntervalMillis: 0, fetchTimeoutMillis: patience };
  const signals = adSignals(url);
  if (signals) await setCustomSignals(config, signals);
  await fetchConfig(config);
  // Activating puts the visitor in the test, so not once it's too late to show.
  if (Date.now() > deadline) return '';
  await activate(config);
  return getString(config, 'ai4_cta_text').trim();
};
