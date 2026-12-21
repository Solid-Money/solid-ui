import type { AxiosError, InternalAxiosRequestConfig } from 'axios';

const mockPlatform = { OS: 'ios' as 'ios' | 'android' | 'web' };
jest.mock('react-native', () => ({
  Platform: {
    get OS() {
      return mockPlatform.OS;
    },
  },
}));

const mockConfig = { apiKey: 'fallback-key' };
jest.mock('@/lib/config', () => ({
  get EXPO_PUBLIC_ALCHEMY_API_KEY() {
    return mockConfig.apiKey;
  },
  EXPO_PUBLIC_FLASH_API_BASE_URL: 'https://api.test',
}));

type MockUser = {
  selected: boolean;
  userId?: string;
  safeAddress?: string;
  username: string;
  tokens?: { accessToken?: string };
};
const mockUsers: MockUser[] = [];
jest.mock('@/store/useUserStore', () => ({
  useUserStore: { getState: () => ({ users: mockUsers }) },
}));

// Stands in for the network: resolves with the response. The wrapper applies
// the caller's reader the way fetchWithTimeout does, inside its timeout.
const mockFetchWithTimeout = jest.fn();
const mockReaders: unknown[] = [];
jest.mock('@/lib/fetchWithTimeout', () => ({
  fetchWithTimeout: async (
    input: string,
    init: RequestInit,
    timeoutMs: number,
    read?: (response: unknown) => Promise<unknown>,
  ) => {
    mockReaders.push(read);
    const response = await mockFetchWithTimeout(input, init, timeoutMs);
    return read ? read(response) : response;
  },
}));

/* eslint-disable @typescript-eslint/no-require-imports */
const auth = require('@/lib/alchemyAuth') as typeof import('@/lib/alchemyAuth');
/* eslint-enable @typescript-eslint/no-require-imports */

const NODE_URL = 'https://eth-mainnet.g.alchemy.com/v2';
const PRICES_URL = 'https://api.g.alchemy.com/prices/v1/tokens/by-symbol?symbols=ETH';

const tokenResponse = (token: string, expiresIn = 600) => ({
  ok: true,
  status: 200,
  json: async () => ({ token, expiresIn, expiresAt: new Date().toISOString() }),
});
const failedResponse = (status: number) => ({ ok: false, status, json: async () => ({}) });

const signIn = (userId: string, accessToken = `session-${userId}`) => {
  mockUsers.splice(0, mockUsers.length, {
    selected: true,
    userId,
    username: userId,
    tokens: { accessToken },
  });
};

let now = 1_800_000_000_000;

beforeEach(() => {
  now = 1_800_000_000_000;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  mockPlatform.OS = 'ios';
  mockConfig.apiKey = 'fallback-key';
  mockFetchWithTimeout.mockReset();
  mockReaders.length = 0;
  auth.resetAlchemyAuth();
  auth.setAlchemyAuthPreflight(async () => {});
  signIn('user-1');
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('Alchemy URLs', () => {
  it('recognises node and prices URLs only', () => {
    expect(auth.isAlchemyUrl(NODE_URL)).toBe(true);
    expect(auth.isAlchemyUrl(`${NODE_URL}/`)).toBe(true);
    expect(auth.isAlchemyUrl(PRICES_URL)).toBe(true);
    expect(auth.isAlchemyUrl('https://rpc.fuse.io')).toBe(false);
    expect(auth.isAlchemyUrl('https://eth-mainnet.g.alchemy.com.evil.io/v2')).toBe(false);
    expect(auth.isAlchemyUrl('http://eth-mainnet.g.alchemy.com/v2')).toBe(false);
    expect(auth.isAlchemyUrl('https://eth-mainnet.g.alchemy.com/v22')).toBe(false);
  });

  it('puts a key where Alchemy reads one', () => {
    expect(auth.withAlchemyApiKey(NODE_URL, 'k')).toBe(`${NODE_URL}/k`);
    expect(auth.withAlchemyApiKey(PRICES_URL, 'k')).toBe(
      'https://api.g.alchemy.com/prices/v1/k/tokens/by-symbol?symbols=ETH',
    );
  });
});

describe('getAlchemyToken', () => {
  it('asks the accounts API for a token for this platform, as the signed-in user', async () => {
    mockFetchWithTimeout.mockResolvedValueOnce(tokenResponse('h.p.s'));

    await expect(auth.getAlchemyToken()).resolves.toBe('h.p.s');

    expect(mockFetchWithTimeout).toHaveBeenCalledTimes(1);
    const [url, init] = mockFetchWithTimeout.mock.calls[0];
    expect(url).toBe('https://api.test/accounts/v1/alchemy/token');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ platform: 'ios' });
    expect(init.headers).toMatchObject({
      Authorization: 'Bearer session-user-1',
      'X-Platform': 'mobile',
    });
  });

  it('reads the response body inside the request timeout', async () => {
    mockFetchWithTimeout.mockResolvedValueOnce(tokenResponse('h.p.s'));

    await auth.getAlchemyToken();

    // A body that stalls after its headers then times out like the request.
    expect(mockReaders).toHaveLength(1);
    expect(typeof mockReaders[0]).toBe('function');
  });

  it('on web, relies on the session cookie and asks for the web key', async () => {
    mockPlatform.OS = 'web';
    mockFetchWithTimeout.mockResolvedValueOnce(tokenResponse('h.p.s'));

    await auth.getAlchemyToken();

    const [, init] = mockFetchWithTimeout.mock.calls[0];
    expect(JSON.parse(init.body)).toEqual({ platform: 'web' });
    expect(init.credentials).toBe('include');
    expect(init.headers.Authorization).toBeUndefined();
    expect(init.headers['X-Platform']).toBeUndefined();
  });

  it('reuses a token, and shares one request between concurrent callers', async () => {
    mockFetchWithTimeout.mockResolvedValueOnce(tokenResponse('h.p.s'));

    const tokens = await Promise.all([auth.getAlchemyToken(), auth.getAlchemyToken()]);
    await auth.getAlchemyToken();

    expect(tokens).toEqual(['h.p.s', 'h.p.s']);
    expect(mockFetchWithTimeout).toHaveBeenCalledTimes(1);
  });

  it('replaces a token two minutes before it expires', async () => {
    mockFetchWithTimeout
      .mockResolvedValueOnce(tokenResponse('first.p.s', 600))
      .mockResolvedValueOnce(tokenResponse('second.p.s', 600));

    await auth.getAlchemyToken();
    now += 7 * 60 * 1000;
    await expect(auth.getAlchemyToken()).resolves.toBe('first.p.s');
    now += 60 * 1000 + 1;
    await expect(auth.getAlchemyToken()).resolves.toBe('second.p.s');
  });

  it('keeps using a token due for replacement while the backend gives no new one', async () => {
    mockFetchWithTimeout
      .mockResolvedValueOnce(tokenResponse('first.p.s', 600))
      .mockResolvedValueOnce(failedResponse(503));

    await auth.getAlchemyToken();
    now += 9 * 60 * 1000;
    await expect(auth.getAlchemyToken()).resolves.toBe('first.p.s');
    now += 60 * 1000;
    await expect(auth.getAlchemyToken()).resolves.toBeNull();
  });

  it('after a refusal, waits a minute before asking again', async () => {
    mockFetchWithTimeout
      .mockResolvedValueOnce(failedResponse(503))
      .mockResolvedValueOnce(tokenResponse('h.p.s'));

    await expect(auth.getAlchemyToken()).resolves.toBeNull();
    now += 30 * 1000;
    await expect(auth.getAlchemyToken()).resolves.toBeNull();
    expect(mockFetchWithTimeout).toHaveBeenCalledTimes(1);
    now += 30 * 1000;
    await expect(auth.getAlchemyToken()).resolves.toBe('h.p.s');
  });

  it('rejects a response that is not a token', async () => {
    mockFetchWithTimeout.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ token: 'not-a-jwt', expiresIn: 600 }),
    });

    await expect(auth.getAlchemyToken()).resolves.toBeNull();
  });

  it('asks for nothing while signed out', async () => {
    mockUsers.splice(0, mockUsers.length);

    await expect(auth.getAlchemyToken()).resolves.toBeNull();
    expect(mockFetchWithTimeout).not.toHaveBeenCalled();
  });

  it('drops the token when another account signs in', async () => {
    mockFetchWithTimeout
      .mockResolvedValueOnce(tokenResponse('one.p.s'))
      .mockResolvedValueOnce(tokenResponse('two.p.s'));

    await expect(auth.getAlchemyToken()).resolves.toBe('one.p.s');
    signIn('user-2');
    await expect(auth.getAlchemyToken()).resolves.toBe('two.p.s');
    expect(mockFetchWithTimeout.mock.calls[1][1].headers.Authorization).toBe(
      'Bearer session-user-2',
    );
  });

  it('gives an account that signs in mid-request its own token', async () => {
    let answerFirst!: (value: unknown) => void;
    mockFetchWithTimeout
      .mockImplementationOnce(
        () =>
          new Promise(resolve => {
            answerFirst = resolve;
          }),
      )
      .mockResolvedValueOnce(tokenResponse('two.p.s'));

    const forFirst = auth.getAlchemyToken();
    await Promise.resolve();
    signIn('user-2');
    const forSecond = auth.getAlchemyToken();
    answerFirst(tokenResponse('one.p.s'));

    await expect(forFirst).resolves.toBeNull();
    await expect(forSecond).resolves.toBe('two.p.s');
    expect(mockFetchWithTimeout).toHaveBeenCalledTimes(2);
  });

  it('joins the request already out for an account that signs back in', async () => {
    const answers: ((value: unknown) => void)[] = [];
    mockFetchWithTimeout.mockImplementation(
      () =>
        new Promise(resolve => {
          answers.push(resolve);
        }),
    );

    const first = auth.getAlchemyToken();
    await Promise.resolve();
    signIn('user-2');
    const forSecond = auth.getAlchemyToken();
    await Promise.resolve();
    signIn('user-1');
    const again = auth.getAlchemyToken();
    await Promise.resolve();

    expect(mockFetchWithTimeout).toHaveBeenCalledTimes(2);
    answers[0](tokenResponse('one.p.s'));
    answers[1](tokenResponse('two.p.s'));
    await expect(first).resolves.toBe('one.p.s');
    await expect(again).resolves.toBe('one.p.s');
    await expect(forSecond).resolves.toBeNull();
  });

  it("doesn't hold one account's refusal against the next", async () => {
    mockFetchWithTimeout
      .mockResolvedValueOnce(failedResponse(503))
      .mockResolvedValueOnce(tokenResponse('two.p.s'));

    await expect(auth.getAlchemyToken()).resolves.toBeNull();
    signIn('user-2');
    await expect(auth.getAlchemyToken()).resolves.toBe('two.p.s');
  });

  it("keeps each account's refusal to itself", async () => {
    let answerFirst!: (value: unknown) => void;
    mockFetchWithTimeout
      .mockImplementationOnce(
        () =>
          new Promise(resolve => {
            answerFirst = resolve;
          }),
      )
      .mockResolvedValueOnce(failedResponse(503))
      .mockResolvedValue(tokenResponse('two.p.s'));

    // user-2 is refused while user-1's request is still out; user-1's
    // refusal lands after it and must not replace user-2's wait.
    const forFirst = auth.getAlchemyToken();
    await Promise.resolve();
    signIn('user-2');
    await expect(auth.getAlchemyToken()).resolves.toBeNull();
    answerFirst(failedResponse(503));
    await expect(forFirst).resolves.toBeNull();

    now += 30 * 1000;
    await expect(auth.getAlchemyToken()).resolves.toBeNull();
    signIn('user-1');
    await expect(auth.getAlchemyToken()).resolves.toBeNull();
    expect(mockFetchWithTimeout).toHaveBeenCalledTimes(2);

    now += 31 * 1000;
    signIn('user-2');
    await expect(auth.getAlchemyToken()).resolves.toBe('two.p.s');
    expect(mockFetchWithTimeout).toHaveBeenCalledTimes(3);
  });

  it('renews the session first', async () => {
    const order: string[] = [];
    auth.setAlchemyAuthPreflight(async () => {
      order.push('preflight');
      signIn('user-1', 'renewed');
    });
    mockFetchWithTimeout.mockImplementationOnce(async () => {
      order.push('token');
      return tokenResponse('h.p.s');
    });

    await auth.getAlchemyToken();

    expect(order).toEqual(['preflight', 'token']);
    expect(mockFetchWithTimeout.mock.calls[0][1].headers.Authorization).toBe('Bearer renewed');
  });
});

describe('authorizeAlchemyRequest', () => {
  it('sends the token as a Bearer header and leaves the URL keyless', async () => {
    mockFetchWithTimeout.mockResolvedValueOnce(tokenResponse('h.p.s'));

    await expect(auth.authorizeAlchemyRequest(NODE_URL)).resolves.toEqual({
      url: NODE_URL,
      headers: { Authorization: 'Bearer h.p.s' },
      token: 'h.p.s',
    });
  });

  it('falls back to the API key in the URL, with no Bearer header', async () => {
    mockFetchWithTimeout.mockResolvedValueOnce(failedResponse(503));

    await expect(auth.authorizeAlchemyRequest(NODE_URL)).resolves.toEqual({
      url: `${NODE_URL}/fallback-key`,
      headers: {},
      token: null,
    });
  });

  it('sends neither once the fallback key is gone', async () => {
    mockConfig.apiKey = '';
    mockFetchWithTimeout.mockResolvedValueOnce(failedResponse(503));

    await expect(auth.authorizeAlchemyRequest(NODE_URL)).resolves.toEqual({
      url: NODE_URL,
      headers: {},
      token: null,
    });
  });
});

describe('alchemyFetch', () => {
  it('sends the request with the token, and once more with a new one after a 401', async () => {
    mockFetchWithTimeout
      .mockResolvedValueOnce(tokenResponse('old.p.s'))
      .mockResolvedValueOnce(tokenResponse('new.p.s'));
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce({ status: 401 })
      .mockResolvedValueOnce({ status: 200 });
    global.fetch = fetchMock as unknown as typeof fetch;

    const response = await auth.alchemyFetch(NODE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const authorizations = fetchMock.mock.calls.map(
      ([, init]) => (init.headers as Headers).get('Authorization') as string,
    );
    expect(authorizations).toEqual(['Bearer old.p.s', 'Bearer new.p.s']);
    expect((fetchMock.mock.calls[0][1].headers as Headers).get('Content-Type')).toBe(
      'application/json',
    );
  });

  it('drops a token refused on the retry too, and sends no third time', async () => {
    mockFetchWithTimeout
      .mockResolvedValueOnce(tokenResponse('old.p.s'))
      .mockResolvedValueOnce(tokenResponse('new.p.s'))
      .mockResolvedValueOnce(tokenResponse('newer.p.s'));
    const fetchMock = jest.fn().mockResolvedValue({ status: 401 });
    global.fetch = fetchMock as unknown as typeof fetch;

    const response = await auth.alchemyFetch(NODE_URL, { method: 'POST' });

    expect(response.status).toBe(401);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await expect(auth.getAlchemyToken()).resolves.toBe('newer.p.s');
  });

  it("stops waiting for a token when the caller's signal aborts", async () => {
    let answer!: (value: unknown) => void;
    mockFetchWithTimeout.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          answer = resolve;
        }),
    );
    const fetchMock = jest.fn().mockResolvedValue({ status: 200 });
    global.fetch = fetchMock as unknown as typeof fetch;
    const controller = new AbortController();

    const request = auth.alchemyFetch(NODE_URL, { method: 'POST', signal: controller.signal });
    const other = auth.getAlchemyToken();
    controller.abort();

    await expect(request).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetchMock).not.toHaveBeenCalled();
    // The shared token request carries on for everyone else.
    answer(tokenResponse('h.p.s'));
    await expect(other).resolves.toBe('h.p.s');
    expect(mockFetchWithTimeout).toHaveBeenCalledTimes(1);
  });

  it('does not retry a request sent with the API key', async () => {
    mockFetchWithTimeout.mockResolvedValueOnce(failedResponse(503));
    const fetchMock = jest.fn().mockResolvedValue({ status: 401 });
    global.fetch = fetchMock as unknown as typeof fetch;

    await auth.alchemyFetch(NODE_URL, { method: 'POST' });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(`${NODE_URL}/fallback-key`);
  });
});

describe('axios interceptors', () => {
  const configFor = (url: string) => {
    const headers = new Map<string, string>();
    return {
      url,
      headers: {
        set: (name: string, value: string) => headers.set(name, value),
        get: (name: string) => headers.get(name),
      },
    } as unknown as InternalAxiosRequestConfig;
  };

  it('leaves requests to other hosts alone', async () => {
    const config = configFor('https://api.coingecko.com/api/v3/simple/price');

    await auth.authorizeAlchemyAxiosRequest(config);

    expect(config.url).toBe('https://api.coingecko.com/api/v3/simple/price');
    expect(config.headers.get('Authorization')).toBeUndefined();
    expect(mockFetchWithTimeout).not.toHaveBeenCalled();
  });

  it('authorizes Alchemy requests, and forgets a token Alchemy refuses', async () => {
    mockFetchWithTimeout
      .mockResolvedValueOnce(tokenResponse('old.p.s'))
      .mockResolvedValueOnce(tokenResponse('new.p.s'));
    const config = configFor(PRICES_URL);

    await auth.authorizeAlchemyAxiosRequest(config);
    expect(config.url).toBe(PRICES_URL);
    expect(config.headers.get('Authorization')).toBe('Bearer old.p.s');

    const error = { config, response: { status: 401 } } as unknown as AxiosError;
    await expect(auth.forgetRefusedAlchemyToken(error)).rejects.toBe(error);
    await expect(auth.getAlchemyToken()).resolves.toBe('new.p.s');
  });
});
