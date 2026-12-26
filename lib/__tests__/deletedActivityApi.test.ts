import { fetchDeletedActivityIds, fetchPaidRecipients } from '@/lib/api';
import { FetchTimeoutError } from '@/lib/fetchWithTimeout';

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
 * The hidden-rows page moves the sync's cursor, so a page it cannot use must
 * fail rather than be read as "nothing hidden", and a stalled request must not
 * hold the wallet refresh that waits on it.
 */

const originalFetch = global.fetch;
const mockFetch = jest.fn();
const respond = (body: unknown) =>
  mockFetch.mockResolvedValue({ ok: true, status: 200, json: async () => body });

beforeEach(() => {
  mockFetch.mockReset();
  global.fetch = mockFetch;
});
afterEach(() => {
  global.fetch = originalFetch;
  jest.useRealTimers();
});

const PAGE = {
  clientTxIds: ['webhook_poison'],
  until: '2026-12-09T10:00:00.000Z',
  hasMore: false,
  next: '2026-12-09T10:00:00.000Z',
};

describe('reading the rows the server hid', () => {
  it('returns a well-formed page, and sends the resume point as after and since', async () => {
    respond(PAGE);
    await expect(
      fetchDeletedActivityIds('2026-12-05T00:00:00.000Z~0000000000000000001001f3'),
    ).resolves.toEqual(PAGE);
    const [url] = mockFetch.mock.calls[0];
    expect(url).toContain('since=2026-12-05T00%3A00%3A00.000Z');
    expect(url).toContain('after=2026-12-05T00%3A00%3A00.000Z~0000000000000000001001f3');
  });

  it('accepts an empty page, and one from a server that sends no next', async () => {
    respond({ clientTxIds: [], until: PAGE.until, hasMore: false });
    await expect(fetchDeletedActivityIds()).resolves.toEqual({
      clientTxIds: [],
      until: PAGE.until,
      hasMore: false,
    });
  });

  it.each([
    ['no id list', { ...PAGE, clientTxIds: null }],
    ['an id that is not a string', { ...PAGE, clientTxIds: ['a', 7] }],
    ['no until', { ...PAGE, until: undefined }],
    ['an until that is not a time', { ...PAGE, until: 'soon' }],
    ['no hasMore', { ...PAGE, hasMore: undefined }],
    ['a next that is not a string', { ...PAGE, next: 5 }],
    ['no body', null],
  ])('refuses a page with %s', async (_, body) => {
    respond(body);
    await expect(fetchDeletedActivityIds()).rejects.toThrow('Unexpected deleted-activity page');
  });

  it('throws the response when the server refuses', async () => {
    const response = { ok: false, status: 404, json: async () => ({}) };
    mockFetch.mockResolvedValue(response);
    await expect(fetchDeletedActivityIds()).rejects.toBe(response);
  });

  it('gives up on a request that never answers', async () => {
    jest.useFakeTimers();
    mockFetch.mockReturnValue(new Promise(() => {}));
    const request = fetchDeletedActivityIds();
    const outcome = expect(request).rejects.toBeInstanceOf(FetchTimeoutError);
    await jest.advanceTimersByTimeAsync(15000);
    await outcome;
  });
});

/**
 * The send review checks a lookalike against these, so a list it cannot read
 * must fail (the check then asks to confirm the full address), never read as
 * "paid no one".
 */
describe('reading the recipients the user paid from the app', () => {
  it('returns the addresses and asks the activity endpoint', async () => {
    respond({ addresses: ['0xb1e1f7807d802989eae36df7d919e119c1d47a81'] });
    await expect(fetchPaidRecipients()).resolves.toEqual([
      '0xb1e1f7807d802989eae36df7d919e119c1d47a81',
    ]);
    expect(mockFetch.mock.calls[0][0]).toContain('/accounts/v1/activity/paid-recipients');
  });

  it.each([
    ['no list', {}],
    ['a list that is not one', { addresses: 'none' }],
    ['no body', null],
  ])('refuses a response with %s', async (_, body) => {
    respond(body);
    await expect(fetchPaidRecipients()).rejects.toThrow('Invalid paid recipients response');
  });

  it('throws the response when the server refuses', async () => {
    const response = { ok: false, status: 404, json: async () => ({}) };
    mockFetch.mockResolvedValue(response);
    await expect(fetchPaidRecipients()).rejects.toBe(response);
  });
});
