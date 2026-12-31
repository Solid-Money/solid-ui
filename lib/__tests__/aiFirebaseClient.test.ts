import { initializeAnalytics, logEvent } from 'firebase/analytics';
import {
  activate,
  ensureInitialized,
  fetchConfig,
  getString,
  setCustomSignals,
} from 'firebase/remote-config';

import { startAiAnalytics } from '@/lib/aiFirebaseAnalytics';

jest.mock('@/lib/config', () => ({
  EXPO_PUBLIC_FIREBASE_APP_ID: 'app',
  EXPO_PUBLIC_FIREBASE_API_KEY: 'key',
}));
jest.mock('firebase/app', () => ({ initializeApp: jest.fn(() => 'app') }));
jest.mock('firebase/analytics', () => ({
  initializeAnalytics: jest.fn(() => 'analytics'),
  logEvent: jest.fn((_analytics, _event, params) => params.event_callback()),
}));
jest.mock('firebase/remote-config', () => ({
  activate: jest.fn(),
  ensureInitialized: jest.fn(),
  fetchConfig: jest.fn(),
  getRemoteConfig: jest.fn(() => ({})),
  getString: jest.fn(() => ' From Firebase '),
  setCustomSignals: jest.fn(),
}));

const PAGE = 'https://app.solid.xyz/ai4';
const soon = () => Date.now() + 2500;
// Starts Firebase once, so each test gets its own copy.
const load = () => {
  let module: typeof import('../aiFirebaseClient') | undefined;
  jest.isolateModules(() => {
    module = jest.requireActual<typeof import('../aiFirebaseClient')>('../aiFirebaseClient');
  });
  return module!;
};

beforeEach(() => {
  jest.clearAllMocks();
});

it.each([
  ['?gclid=1&ad=cheap', { lp: 'ai4_ads', ad: 'cheap' }],
  ['?ad=cheap', { lp: 'ai4_ads', ad: 'cheap' }],
  ['?gclid=1', { lp: 'ai4_ads', ad: null }],
])('sets the signals for %s before fetching', async (query, signals) => {
  expect(await load().fetchAiCtaText(PAGE + query, soon(), startAiAnalytics)).toBe('From Firebase');
  expect(setCustomSignals).toHaveBeenCalledWith(expect.anything(), signals);
  expect((setCustomSignals as jest.Mock).mock.invocationCallOrder[0]).toBeLessThan(
    (fetchConfig as jest.Mock).mock.invocationCallOrder[0],
  );
});

it('sets no signals without an ad', async () => {
  await load().fetchAiCtaText(PAGE, soon(), startAiAnalytics);
  expect(setCustomSignals).not.toHaveBeenCalled();
});

it('gives no text, and joins no test, when the answer fails or is late', async () => {
  (fetchConfig as jest.Mock).mockRejectedValueOnce(new Error('offline'));
  await expect(load().fetchAiCtaText(PAGE, soon(), startAiAnalytics)).rejects.toThrow('offline');

  const now = jest.spyOn(Date, 'now').mockReturnValue(0);
  (fetchConfig as jest.Mock).mockImplementationOnce(async () => void now.mockReturnValue(9000));
  expect(await load().fetchAiCtaText(PAGE, soon(), startAiAnalytics)).toBe('');
  now.mockRestore();

  expect(activate).not.toHaveBeenCalled();
  expect(getString).not.toHaveBeenCalled();
});

it('logs events without a second page view', async () => {
  await load().logAiFirebaseEvent('ai_cta_click', startAiAnalytics);
  expect(initializeAnalytics).toHaveBeenCalledWith('app', { config: { send_page_view: false } });
  expect(logEvent).toHaveBeenCalledWith('analytics', 'ai_cta_click', expect.anything());
});

it('logs nothing without Analytics, where the text still works', async () => {
  const { fetchAiCtaText, logAiFirebaseEvent } = load();
  await logAiFirebaseEvent('ai_cta_click', null);
  expect(await fetchAiCtaText(PAGE, soon(), null)).toBe('From Firebase');
  expect(logEvent).not.toHaveBeenCalled();
});

it('reads the signals of an earlier visit before fetching', async () => {
  await load().fetchAiCtaText(PAGE, soon(), null);
  expect((ensureInitialized as jest.Mock).mock.invocationCallOrder[0]).toBeLessThan(
    (fetchConfig as jest.Mock).mock.invocationCallOrder[0],
  );
});
