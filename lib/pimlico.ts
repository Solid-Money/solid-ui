import { Platform } from 'react-native';
import { createPimlicoClient } from 'permissionless/clients/pimlico';
import { http } from 'viem';
import { entryPoint07Address } from 'viem/account-abstraction';

import { EXPO_PUBLIC_FLASH_API_BASE_URL } from '@/lib/config';
import { linkSafeAddress } from '@/lib/utils/safeAddressSync';
import { withRefreshToken } from '@/lib/utils/utils';
import { getChain } from '@/lib/wagmi';
import { useUserStore } from '@/store/useUserStore';

/**
 * How the app reaches Pimlico (bundler and paymaster): through the backend's
 * proxy, POST /accounts/v1/pimlico/:chainId/rpc, as the signed-in user. The
 * Pimlico key and the sponsorship policy stay on the server, so neither ships
 * in the app or the web bundle any more (T-751).
 *
 * The proxy only forwards an operation sent from this account's own linked
 * Safe, and sets the sponsorship policy itself; Pimlico's answers, errors
 * included, come back as they were, so error handling is unchanged.
 */

/** The proxy's JSON-RPC endpoint for a chain. */
export const pimlicoProxyUrl = (chainId: number) =>
  `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/pimlico/${chainId}/rpc`;

/** The proxy's refusal when the account's Safe isn't linked on the backend yet. */
export const SAFE_NOT_LINKED = 'SAFE_NOT_LINKED';

/** The methods the proxy checks the sender of, and so can answer SAFE_NOT_LINKED. */
const USER_OPERATION_METHODS = new Set([
  'eth_estimateUserOperationGas',
  'eth_sendUserOperation',
  'pm_getPaymasterStubData',
  'pm_getPaymasterData',
]);

const isNative = () => Platform.OS === 'ios' || Platform.OS === 'android';

const selectedUser = () => useUserStore.getState().users.find(user => user.selected);

/** A 401 from the proxy, thrown so `withRefreshToken` renews the session and sends again. */
class ProxySessionRefused extends Error {
  readonly status = 401;

  constructor(readonly response: Response) {
    super('The Pimlico proxy refused the session (401)');
    this.name = 'ProxySessionRefused';
  }
}

/** The request as the signed-in user, as the Solid API calls send it. */
const sendAsUser = (input: string | URL | Request, init?: RequestInit) => {
  const headers = new Headers(init?.headers);
  if (isNative()) {
    // Native sends its access token as a header; web's is an httpOnly cookie.
    headers.set('X-Platform', 'mobile');
    // Read per send: a refresh between attempts replaces it.
    const accessToken = selectedUser()?.tokens?.accessToken;
    if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  }
  return fetch(input, { ...init, headers, credentials: 'include' });
};

/**
 * The request, sent once more on a new session after a 401, as `withRefreshToken`
 * does for the Solid API. A 401 that survives that comes back as the response,
 * so viem reports it like any other HTTP error.
 */
const sendWithSession = async (input: string | URL | Request, init?: RequestInit) => {
  try {
    return await withRefreshToken(async () => {
      const response = await sendAsUser(input, init);
      if (response.status === 401) throw new ProxySessionRefused(response);
      return response;
    });
  } catch (error) {
    if (error instanceof ProxySessionRefused) return error.response;
    throw error;
  }
};

const requestMethod = (init?: RequestInit): string | undefined => {
  if (typeof init?.body !== 'string') return undefined;
  try {
    const method = (JSON.parse(init.body) as { method?: unknown })?.method;
    return typeof method === 'string' ? method : undefined;
  } catch {
    return undefined;
  }
};

/** The proxy's `data.reason` in a JSON-RPC error answer, read without using up the response. */
const refusalReason = async (response: Response): Promise<string | undefined> => {
  try {
    const body = (await response.clone().json()) as { error?: { data?: { reason?: unknown } } };
    const reason = body?.error?.data?.reason;
    return typeof reason === 'string' ? reason : undefined;
  } catch {
    return undefined;
  }
};

/**
 * Links the signed-in account's Safe now, for an operation the proxy refused
 * because the link made after signup hasn't landed. Says whether it is linked.
 */
const linkSelectedSafe = async (): Promise<boolean> => {
  const user = selectedUser();
  if (!user?.safeAddress) return false;
  try {
    // No 503 retries here: the user is waiting on this operation.
    await linkSafeAddress(user.safeAddress, { retryDelaysMs: [] });
    useUserStore.getState().markSafeAddressSynced(user.userId);
    return true;
  } catch {
    return false;
  }
};

/**
 * `fetch` for viem's http transport (`http(url, { fetchFn: pimlicoFetch })`):
 * sends as the signed-in user, renews an expired session, and when the proxy
 * says the account's Safe isn't linked yet, links it and sends once more.
 */
export const pimlicoFetch = async (
  input: string | URL | Request,
  init?: RequestInit,
): Promise<Response> => {
  const response = await sendWithSession(input, init);
  if (!response.ok || !USER_OPERATION_METHODS.has(requestMethod(init) ?? '')) return response;
  if ((await refusalReason(response)) !== SAFE_NOT_LINKED) return response;
  if (!(await linkSelectedSafe())) return response;
  return sendWithSession(input, init);
};

/** The transport for bundler and paymaster calls on a chain. */
export const pimlicoTransport = (chainId: number): ReturnType<typeof http> =>
  http(pimlicoProxyUrl(chainId), { fetchFn: pimlicoFetch });

export const pimlicoClient = (chainId: number) => {
  const chain = getChain(chainId);
  return createPimlicoClient({
    chain,
    transport: pimlicoTransport(chainId),
    entryPoint: {
      address: entryPoint07Address,
      version: '0.7',
    },
  });
};
