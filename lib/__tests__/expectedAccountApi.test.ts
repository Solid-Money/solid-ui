import {
  createMyPrivacyRequest,
  getMarketingConsent,
  getMyPrivacyRequests,
  updateMarketingConsent,
} from '@/lib/api';

jest.mock('@/constants/rewards', () => ({ MOCK_REWARDS_USER_DATA: {}, MOCK_TIER_BENEFITS: {} }));
jest.mock('@/store/useUserStore', () => ({ useUserStore: { getState: () => ({ users: [] }) } }));
jest.mock('@sentry/react-native', () => ({
  addBreadcrumb: jest.fn(),
  captureException: jest.fn(),
  captureMessage: jest.fn(),
}));
jest.mock('axios', () => {
  const instance = {
    post: jest.fn(),
    get: jest.fn(),
    interceptors: { request: { use: jest.fn() }, response: { use: jest.fn() } },
  };
  const axios = { ...instance, create: () => instance };
  return { __esModule: true, default: axios, ...axios };
});

/**
 * On web these calls are signed in by a session cookie that another tab can
 * switch, so each one names the account it was started for and the server
 * refuses it (409) when someone else is signed in by then.
 */

const originalFetch = global.fetch;
const mockFetch = jest.fn();

beforeEach(() => {
  mockFetch.mockReset();
  mockFetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({}) });
  global.fetch = mockFetch;
});
afterEach(() => {
  global.fetch = originalFetch;
});

const CALLS: [string, (account?: string) => Promise<unknown>][] = [
  ['reading the marketing choice', account => getMarketingConsent(account)],
  ['saving the marketing choice', account => updateMarketingConsent(false, account)],
  ['reading privacy requests', account => getMyPrivacyRequests(account)],
  ['asking for a privacy request', account => createMyPrivacyRequest('erasure', account)],
];

const headersSent = (): Record<string, string> =>
  (mockFetch.mock.calls[0][1] as { headers: Record<string, string> }).headers;

describe('naming the account a request is for', () => {
  it.each(CALLS)('%s sends the account it was started for', async (_, call) => {
    await call('account-a');
    expect(headersSent()['X-Expected-Account']).toBe('account-a');
  });

  it.each(CALLS)('%s names no account when none was given', async (_, call) => {
    await call(undefined);
    expect(headersSent()).not.toHaveProperty('X-Expected-Account');
  });
});
