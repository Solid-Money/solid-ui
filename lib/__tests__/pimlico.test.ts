const mockPlatform = { OS: 'ios' as 'ios' | 'android' | 'web' };
jest.mock('react-native', () => ({
  Platform: {
    get OS() {
      return mockPlatform.OS;
    },
  },
}));

jest.mock('@/lib/config', () => ({ EXPO_PUBLIC_FLASH_API_BASE_URL: 'https://api.test' }));
jest.mock('@/lib/wagmi', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  getChain: () => require('viem/chains').base,
}));

type MockUser = {
  selected: boolean;
  userId: string;
  safeAddress?: string;
  username: string;
  tokens?: { accessToken?: string };
};
const mockUsers: MockUser[] = [];
const mockMarkSynced = jest.fn();
jest.mock('@/store/useUserStore', () => ({
  useUserStore: {
    getState: () => ({ users: mockUsers, markSafeAddressSynced: mockMarkSynced }),
  },
}));

const mockLink = jest.fn();
jest.mock('@/lib/utils/safeAddressSync', () => ({
  linkSafeAddress: (address: string, options: unknown) => mockLink(address, options),
}));

// Behaves like lib/utils withRefreshToken: a thrown suspension refusal ends the
// session as suspended (here: mockSuspended), on the first send or the one
// after a renewal; on a 401 the session is renewed (here: the access token
// replaced) and the call made once more.
const mockRefresh = jest.fn();
const mockSuspended = jest.fn();
jest.mock('@/lib/utils/utils', () => {
  const { readAccountSuspended } = jest.requireActual('@/lib/errors/accountSuspended');
  const endSessionIfSuspended = async (error: any) => {
    if (error?.status === 403 && (await readAccountSuspended(error))) mockSuspended();
  };
  return {
    withRefreshToken: async <T>(apiCall: () => Promise<T>): Promise<T> => {
      try {
        return await apiCall();
      } catch (error: any) {
        await endSessionIfSuspended(error);
        if (error?.status !== 401) throw error;
        await mockRefresh();
        try {
          return await apiCall();
        } catch (retryError) {
          await endSessionIfSuspended(retryError);
          throw retryError;
        }
      }
    },
  };
});

/* eslint-disable @typescript-eslint/no-require-imports */
const pimlico = require('@/lib/pimlico') as typeof import('@/lib/pimlico');
/* eslint-enable @typescript-eslint/no-require-imports */

const SAFE = '0x1111111111111111111111111111111111111111';
const PROXY_URL = 'https://api.test/accounts/v1/pimlico/8453/rpc';

const rpcBody = (method: string, params: unknown[] = []) =>
  JSON.stringify({ jsonrpc: '2.0', id: 1, method, params });

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

const notLinked = () =>
  json({
    jsonrpc: '2.0',
    id: 1,
    error: {
      code: -32001,
      message: "This account's wallet is not linked yet",
      data: { reason: 'SAFE_NOT_LINKED' },
    },
  });

/** The accounts API's refusal for a suspended account, as its auth guard sends it. */
const SUSPENDED = {
  statusCode: 403,
  code: 'ACCOUNT_SUSPENDED',
  message: 'Your Solid account has been suspended. Please contact support for help.',
};

const signIn = (accessToken = 'access-1') => {
  mockUsers.splice(0, mockUsers.length, {
    selected: true,
    userId: 'user-1',
    username: 'user-1',
    safeAddress: SAFE,
    tokens: { accessToken },
  });
};

let fetchMock: jest.SpyInstance;

/** The headers and options of the proxy's `n`th request. */
const sentRequest = (n = 0) => {
  const [url, init] = fetchMock.mock.calls[n] as [string, RequestInit];
  return { url, init, headers: new Headers(init.headers) };
};

const post = (method: string) =>
  pimlico.pimlicoFetch(PROXY_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: rpcBody(method),
  });

beforeEach(() => {
  mockPlatform.OS = 'ios';
  signIn();
  fetchMock = jest.spyOn(global, 'fetch');
  mockLink.mockReset().mockResolvedValue(undefined);
  mockMarkSynced.mockReset();
  mockRefresh.mockReset().mockImplementation(async () => signIn('access-2'));
  mockSuspended.mockReset();
});

afterEach(() => {
  fetchMock.mockRestore();
});

describe('pimlicoProxyUrl', () => {
  it("is the accounts API's proxy for the chain, with no Pimlico key", () => {
    expect(pimlico.pimlicoProxyUrl(8453)).toBe(PROXY_URL);
  });
});

describe('pimlicoFetch', () => {
  it("sends native requests with the user's access token, keeping viem's headers", async () => {
    fetchMock.mockResolvedValueOnce(json({ jsonrpc: '2.0', id: 1, result: '0x2105' }));

    const response = await post('eth_chainId');

    expect(response.status).toBe(200);
    const { url, init, headers } = sentRequest();
    expect(url).toBe(PROXY_URL);
    expect(headers.get('Authorization')).toBe('Bearer access-1');
    expect(headers.get('X-Platform')).toBe('mobile');
    expect(headers.get('Content-Type')).toBe('application/json');
    expect(init.credentials).toBe('include');
    expect(init.body).toBe(rpcBody('eth_chainId'));
  });

  it('sends web requests with the session cookie and no Authorization header', async () => {
    mockPlatform.OS = 'web';
    fetchMock.mockResolvedValueOnce(json({ jsonrpc: '2.0', id: 1, result: '0x2105' }));

    await post('eth_chainId');

    const { init, headers } = sentRequest();
    expect(headers.get('Authorization')).toBeNull();
    expect(headers.get('X-Platform')).toBeNull();
    expect(init.credentials).toBe('include');
  });

  it('renews an expired session and sends again with the new token', async () => {
    fetchMock
      .mockResolvedValueOnce(json({ message: 'Unauthorized' }, 401))
      .mockResolvedValueOnce(json({ jsonrpc: '2.0', id: 1, result: '0x2105' }));

    const response = await post('eth_chainId');

    expect(response.status).toBe(200);
    expect(mockRefresh).toHaveBeenCalledTimes(1);
    expect(sentRequest(1).headers.get('Authorization')).toBe('Bearer access-2');
  });

  it('returns a 401 that survives the renewal instead of throwing, for viem to report', async () => {
    fetchMock
      .mockResolvedValueOnce(json({ message: 'Unauthorized' }, 401))
      .mockResolvedValueOnce(json({ message: 'Unauthorized' }, 401));

    const response = await post('eth_chainId');

    expect(response.status).toBe(401);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('ends the session as suspended when the proxy refuses a suspended account', async () => {
    fetchMock.mockResolvedValueOnce(json(SUSPENDED, 403));

    const response = await post('eth_sendUserOperation');

    expect(mockSuspended).toHaveBeenCalledTimes(1);
    expect(mockRefresh).not.toHaveBeenCalled();
    expect(mockLink).not.toHaveBeenCalled();
    // Still the proxy's answer, unread, for viem to report.
    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual(SUSPENDED);
  });

  it('ends the session as suspended when the send after a renewal is refused as suspended', async () => {
    fetchMock
      .mockResolvedValueOnce(json({ message: 'Unauthorized' }, 401))
      .mockResolvedValueOnce(json(SUSPENDED, 403));

    const response = await post('eth_chainId');

    expect(mockRefresh).toHaveBeenCalledTimes(1);
    expect(mockSuspended).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual(SUSPENDED);
  });

  it('returns any other 403 as it came, without ending the session', async () => {
    fetchMock.mockResolvedValueOnce(json({ message: 'Forbidden' }, 403));

    const response = await post('eth_chainId');

    expect(mockSuspended).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await expect(response.json()).resolves.toEqual({ message: 'Forbidden' });
  });

  it.each(['eth_sendUserOperation', 'pm_getPaymasterStubData'])(
    "links the account's Safe and sends %s once more when the proxy says it isn't linked",
    async method => {
      fetchMock
        .mockResolvedValueOnce(notLinked())
        .mockResolvedValueOnce(json({ jsonrpc: '2.0', id: 1, result: '0xhash' }));

      const response = await post(method);

      expect(mockLink).toHaveBeenCalledWith(SAFE, { retryDelaysMs: [] });
      expect(mockMarkSynced).toHaveBeenCalledWith('user-1');
      expect(fetchMock).toHaveBeenCalledTimes(2);
      await expect(response.json()).resolves.toMatchObject({ result: '0xhash' });
    },
  );

  it("returns the proxy's refusal, still readable, when the Safe can't be linked", async () => {
    mockLink.mockRejectedValueOnce(Object.assign(new Error('Conflict'), { status: 409 }));
    fetchMock.mockResolvedValueOnce(notLinked());

    const response = await post('eth_sendUserOperation');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(mockMarkSynced).not.toHaveBeenCalled();
    await expect(response.json()).resolves.toMatchObject({
      error: { data: { reason: 'SAFE_NOT_LINKED' } },
    });
  });

  it('does not try to link for a call that carries no UserOperation', async () => {
    fetchMock.mockResolvedValueOnce(notLinked());

    await post('eth_getUserOperationReceipt');

    expect(mockLink).not.toHaveBeenCalled();
  });

  it('leaves other errors to the app, as Pimlico sent them', async () => {
    const refusal = {
      jsonrpc: '2.0',
      id: 1,
      error: { code: -32602, message: 'sponsorshipPolicy perOpMaximumUsd reached' },
    };
    fetchMock.mockResolvedValueOnce(json(refusal));

    const response = await post('pm_getPaymasterStubData');

    expect(mockLink).not.toHaveBeenCalled();
    await expect(response.json()).resolves.toEqual(refusal);
  });
});

describe('pimlicoClient', () => {
  it('reaches Pimlico only through the proxy', async () => {
    fetchMock.mockResolvedValueOnce(
      json({
        jsonrpc: '2.0',
        id: 0,
        result: {
          slow: { maxFeePerGas: '0x1', maxPriorityFeePerGas: '0x1' },
          standard: { maxFeePerGas: '0x2', maxPriorityFeePerGas: '0x1' },
          fast: { maxFeePerGas: '0x3', maxPriorityFeePerGas: '0x1' },
        },
      }),
    );

    const price = await pimlico.pimlicoClient(8453).getUserOperationGasPrice();

    expect(price.fast.maxFeePerGas).toBe(3n);
    const { url, init, headers } = sentRequest();
    expect(url).toBe(PROXY_URL);
    expect(url).not.toContain('pimlico.io');
    expect(JSON.parse(init.body as string)).toMatchObject({
      method: 'pimlico_getUserOperationGasPrice',
    });
    expect(headers.get('Authorization')).toBe('Bearer access-1');
  });
});
