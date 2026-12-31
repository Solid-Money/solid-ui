/// <reference types="jest" />

import { track as amplitudeTrack } from '@amplitude/analytics-react-native';

import { trackScreen } from '@/lib/analytics';
import { getReferrer } from '@/lib/attribution';
import { useAttributionStore } from '@/store/useAttributionStore';

/**
 * Opening `/ai-api-3/connect?code=…` on the web: neither the page view nor
 * the attribution every event carries (its landing page) has the agent's
 * sign-in code. Only the browser and storage around them are stand-ins.
 */
jest.mock('react-native', () => {
  const native = jest.requireActual('react-native');
  Object.defineProperty(native.Platform, 'OS', { get: () => 'web' });
  return native;
});
jest.mock('@amplitude/analytics-react-native', () => ({
  add: jest.fn(),
  getDeviceId: jest.fn(() => 'device-1'),
  getSessionId: jest.fn(() => 1),
  Identify: jest.fn(),
  identify: jest.fn(),
  init: jest.fn(),
  setUserId: jest.fn(),
  track: jest.fn(),
}));
jest.mock('@react-native-async-storage/async-storage', () => ({ __esModule: true, default: {} }));
jest.mock('@react-native-firebase/analytics', () => ({
  getAnalytics: jest.fn(),
  logEvent: jest.fn(),
  setUserId: jest.fn(),
  setUserProperties: jest.fn(),
}));
jest.mock('@react-native-firebase/app', () => ({
  getApps: () => [],
  initializeApp: jest.fn(),
  setReactNativeAsyncStorage: jest.fn(),
}));
jest.mock('@sentry/react-native', () => ({
  captureException: jest.fn(),
  captureMessage: jest.fn(),
}));
jest.mock('@/lib/gtm', () => ({ trackGTMEvent: jest.fn() }));
jest.mock('@/lib/utils/utils', () => ({
  sanitize: (value: Record<string, unknown>) =>
    Object.fromEntries(Object.entries(value).filter(([, item]) => item != null)),
  toTitleCase: (word: string) => word.charAt(0).toUpperCase() + word.slice(1),
}));
jest.mock('@/lib/posthog', () => ({
  identifyPostHog: jest.fn(),
  trackPostHog: jest.fn(),
  trackPostHogPage: jest.fn(),
}));
jest.mock('@/lib/telemetry/errorIngestQueue', () => ({ isErrorIngestEnabled: () => false }));
jest.mock('@/lib/mmvkStorage', () => ({
  __esModule: true,
  default: () => ({ getItem: () => null, setItem: () => undefined, removeItem: () => undefined }),
}));
jest.mock('@/store/useReferralStore', () => ({
  useReferralStore: { getState: () => ({ setReferralCode: jest.fn(), referralCode: null }) },
}));

const CONNECT = 'https://app.solid.xyz/ai-api-3/connect?code=ABCD-EFGH&utm_source=agent';
const mockAmplitudeTrack = amplitudeTrack as jest.MockedFunction<typeof amplitudeTrack>;
const dev = (global as any).__DEV__;
const browserDocument = (global as any).document;

beforeEach(() => {
  (global as any).__DEV__ = false;
  mockAmplitudeTrack.mockClear();
  useAttributionStore.getState().clearAttribution();
});
afterEach(() => {
  (global as any).__DEV__ = dev;
  (global as any).document = browserDocument;
});

/** A page loaded from a connect link: the browser's referrer is that link. */
const arriveFromConnect = () => {
  (global as any).document = { referrer: CONNECT };
};

it('keeps the sign-in code out of the landing page in attribution', () => {
  const captured = useAttributionStore.getState().captureFromURL(CONNECT);
  expect(captured?.landing_page).toBe('https://app.solid.xyz/ai-api-3/connect?utm_source=agent');
  expect(JSON.stringify(useAttributionStore.getState().getAttributionForEvent())).not.toContain(
    'ABCD-EFGH',
  );
});

it('sends a page view without the code, in its params or its attribution', async () => {
  useAttributionStore.getState().captureFromURL(CONNECT);
  trackScreen('/ai-api-3/connect', { code: 'ABCD-EFGH', utm_source: 'agent' });
  await Promise.resolve();
  expect(mockAmplitudeTrack).toHaveBeenCalled();
  const [, props] = mockAmplitudeTrack.mock.calls[0];
  expect(props).toMatchObject({ pathname: '/ai-api-3/connect', utm_source: 'agent' });
  expect(props).not.toHaveProperty('code');
  expect(JSON.stringify(props)).not.toContain('ABCD-EFGH');
});

it('keeps the code out of the referrer, when a page is opened from a connect link', async () => {
  arriveFromConnect();
  expect(getReferrer()).toBe('https://app.solid.xyz/ai-api-3/connect?utm_source=agent');
  useAttributionStore.getState().captureFromURL('https://app.solid.xyz/ai-api-3/account');
  expect(useAttributionStore.getState().attributionData.landing_page_referrer).toBe(
    'https://app.solid.xyz/ai-api-3/connect?utm_source=agent',
  );
  trackScreen('/ai-api-3/account', {});
  await Promise.resolve();
  expect(JSON.stringify(mockAmplitudeTrack.mock.calls[0][1])).not.toContain('ABCD-EFGH');
});
