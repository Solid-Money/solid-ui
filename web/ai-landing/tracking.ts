/**
 * The page view, the button press and the ad they came from, in a file of
 * their own that the page doesn't wait for. The same events, visitor ID and
 * stored attribution as lib/analytics in the app, which picks up from here;
 * that module itself would bring most of the app along.
 */
import {
  flush,
  getDeviceId,
  getSessionId,
  init,
  track as trackAmplitude,
} from '@amplitude/analytics-react-native';

import { getAttributionChannel } from '@/lib/attribution';
import { EXPO_PUBLIC_AMPLITUDE_API_KEY, EXPO_PUBLIC_AMPLITUDE_PROXY_URL } from '@/lib/config';
import { trackGTMEvent } from '@/lib/gtm';
import { trackPostHog, trackPostHogPage } from '@/lib/posthog';
import { useAttributionStore } from '@/store/useAttributionStore';
import { useReferralStore } from '@/store/useReferralStore';

type Params = Record<string, unknown>;

const hydrated = (store: typeof useAttributionStore | typeof useReferralStore) =>
  new Promise<void>(resolve => {
    if (store.persist.hasHydrated()) return resolve();
    store.persist.onFinishHydration(() => resolve());
    // Never told of a store it can't read; that one then starts empty.
    setTimeout(resolve, 300);
  });

const enrich = (params: Params): Params => {
  const attribution = useAttributionStore.getState().getAttributionForEvent();
  const all = {
    ...params,
    ...attribution,
    attribution_channel: getAttributionChannel(attribution),
    amplitude_device_id: getDeviceId(),
    amplitude_session_id: getSessionId(),
    platform: 'web',
    timestamp: Date.now(),
  };
  return Object.fromEntries(Object.entries(all).filter(([, value]) => value != null));
};
/** `ai_api_get_key_pressed` is "Ai Api Get Key Pressed" in Amplitude. */
const title = (event: string) =>
  event
    .split('_')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');

export const start = async () => {
  await Promise.all([hydrated(useAttributionStore), hydrated(useReferralStore)]);
  // Before anything is sent, so the first events carry it.
  useAttributionStore.getState().captureFromURL(window.location.href);

  trackPostHogPage(window.location.pathname, enrich({}));
  if (EXPO_PUBLIC_AMPLITUDE_API_KEY) {
    const proxy = EXPO_PUBLIC_AMPLITUDE_PROXY_URL;
    await init(EXPO_PUBLIC_AMPLITUDE_API_KEY, undefined, proxy ? { serverUrl: proxy } : undefined)
      .promise;
  }
  trackAmplitude(
    '[Amplitude] Page Viewed',
    enrich({
      pathname: window.location.pathname,
      ...Object.fromEntries(new URLSearchParams(window.location.search)),
    }),
  );
  return {
    track: (event: string, params: Params = {}) => {
      const enriched = enrich(params);
      trackAmplitude(title(event), enriched);
      trackGTMEvent(event, enriched);
      trackPostHog(event, enriched);
    },
    flush: () => flush().promise,
  };
};
