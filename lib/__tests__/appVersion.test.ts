import { fetchMinimumAppVersion, isBelowMinimum, parseAppVersion } from '@/lib/appVersion';

jest.mock('@/lib/config', () => ({ EXPO_PUBLIC_FLASH_API_BASE_URL: 'https://api.test' }));

// Stands in for the network; applies the caller's reader as fetchWithTimeout does.
const mockFetch = jest.fn();
jest.mock('@/lib/fetchWithTimeout', () => ({
  fetchWithTimeout: async (
    input: string,
    init: RequestInit,
    timeoutMs: number,
    read: (response: unknown) => Promise<unknown>,
  ) => read(await mockFetch(input, init, timeoutMs)),
}));

const answer = (body: unknown, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

beforeEach(() => mockFetch.mockReset());

describe('parseAppVersion', () => {
  it.each([
    ['2.2.2', [2, 2, 2]],
    [' 10.0.12 ', [10, 0, 12]],
  ])('reads %p', (version, parts) => {
    expect(parseAppVersion(version)).toEqual(parts);
  });

  it.each([null, undefined, '', '2.2', 'v2.2.2', '2.2.2-beta', '2.2.2.1', 'latest'])(
    'refuses %p',
    version => {
      expect(parseAppVersion(version)).toBeNull();
    },
  );
});

describe('isBelowMinimum', () => {
  it.each([
    ['2.2.1', '2.2.2'],
    ['2.1.9', '2.2.0'],
    ['1.99.99', '2.0.0'],
    ['2.2.9', '2.2.10'],
  ])('%s is below %s', (installed, minimum) => {
    expect(isBelowMinimum(installed, minimum)).toBe(true);
  });

  it.each([
    ['2.2.2', '2.2.2'],
    ['2.2.3', '2.2.2'],
    ['2.2.10', '2.2.9'],
    ['3.0.0', '2.9.9'],
  ])('%s is not below %s', (installed, minimum) => {
    expect(isBelowMinimum(installed, minimum)).toBe(false);
  });

  it('never blocks when either version is missing or unreadable', () => {
    expect(isBelowMinimum('2.2.1', null)).toBe(false);
    expect(isBelowMinimum(null, '2.2.2')).toBe(false);
    expect(isBelowMinimum('2.2', '2.2.2')).toBe(false);
    expect(isBelowMinimum('2.2.1', 'latest')).toBe(false);
  });
});

describe('fetchMinimumAppVersion', () => {
  it("reads the platform's minimum from the public accounts API", async () => {
    mockFetch.mockResolvedValueOnce(answer({ minimum: { ios: '2.2.2', android: '2.2.1' } }));

    await expect(fetchMinimumAppVersion('android')).resolves.toEqual({
      ok: true,
      minimum: '2.2.1',
    });
    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toBe('https://api.test/accounts/v1/app-config/app-version');
    expect(init.method).toBe('GET');
    expect(init.headers).not.toHaveProperty('Authorization');
  });

  it('says there is no minimum when none is set, or the one set is not a version', async () => {
    mockFetch.mockResolvedValueOnce(answer({ minimum: { ios: null, android: null } }));
    await expect(fetchMinimumAppVersion('ios')).resolves.toEqual({ ok: true, minimum: null });

    mockFetch.mockResolvedValueOnce(answer({ minimum: { ios: '2.2' } }));
    await expect(fetchMinimumAppVersion('ios')).resolves.toEqual({ ok: true, minimum: null });
  });

  it('reports a failed read as one, apart from "no minimum"', async () => {
    mockFetch.mockResolvedValueOnce(answer({}, 503));
    await expect(fetchMinimumAppVersion('ios')).resolves.toEqual({ ok: false });

    mockFetch.mockRejectedValueOnce(new Error('Network request failed'));
    await expect(fetchMinimumAppVersion('ios')).resolves.toEqual({ ok: false });
  });
});
