import { Platform } from 'react-native';

import { EXPO_PUBLIC_ALCHEMY_API_KEY, EXPO_PUBLIC_FLASH_API_BASE_URL } from '@/lib/config';
import { fetchWithTimeout } from '@/lib/fetchWithTimeout';
import { useUserStore } from '@/store/useUserStore';

import type { AxiosError, InternalAxiosRequestConfig } from 'axios';

/**
 * How the app authenticates to Alchemy: a short-lived JWT from the backend
 * (POST /accounts/v1/alchemy/token), sent as `Authorization: Bearer`, so no
 * key that works forever has to ship in the app.
 *
 * Alchemy URLs in the app carry no key (`https://eth-mainnet.g.alchemy.com/v2`,
 * `https://api.g.alchemy.com/prices/v1/tokens/...`); each request is given one
 * here, at the moment it leaves. When there is no token (signed out, or the
 * backend can't issue one, e.g. a platform whose signing key isn't set up yet),
 * the request falls back to EXPO_PUBLIC_ALCHEMY_API_KEY in the URL while that
 * is still set. Never both: Alchemy reads a Bearer header in preference to a
 * key in the path.
 *
 * Kept free of lib/api.ts imports, which imports this module.
 */

/** Replace a token this long before it expires, so none leaves about to lapse. */
const REFRESH_MARGIN_MS = 2 * 60 * 1000;
/** After the backend gives no token, how long to wait before asking again. */
const RETRY_AFTER_FAILURE_MS = 60 * 1000;
const TOKEN_REQUEST_TIMEOUT_MS = 8_000;

/** The part of an Alchemy URL a key goes after: `/v2` for nodes, `/prices/v1` for prices. */
const KEY_SLOT = /^(https:\/\/[a-z0-9-]+\.g\.alchemy\.com\/(?:v2|prices\/v1))(?=[/?#]|$)/;

export type AlchemyPlatform = 'web' | 'ios' | 'android';

interface CachedToken {
  token: string;
  /** Whose session it was issued to: dropped when the signed-in account changes. */
  session: string;
  refreshAt: number;
  expiresAt: number;
}

let cached: CachedToken | null = null;
/** Token requests in progress, by the session each is for. */
const inFlight = new Map<string, Promise<CachedToken | null>>();
/**
 * Sessions the backend gave no token, and when to ask again for each. Kept
 * per session so one account's refusal neither delays another account nor
 * cuts another's wait short.
 */
const refusedUntil = new Map<string, number>();
let preflight: (() => Promise<void>) | null = null;

/**
 * Renews an expired session before the token request, as the Solid API calls
 * do. Registered by lib/utils (ensureFreshAccessToken), which this module
 * can't import.
 */
export const setAlchemyAuthPreflight = (fn: () => Promise<void>) => {
  preflight = fn;
};

const isNative = () => Platform.OS === 'ios' || Platform.OS === 'android';

export const alchemyPlatform = (): AlchemyPlatform =>
  Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web';

/** The signed-in account, or null when nobody is: tokens are for users only. */
const currentSession = (): { id: string; accessToken: string | null } | null => {
  const user = useUserStore.getState().users.find(candidate => candidate.selected);
  if (!user) return null;
  // Native sends its access token as a header; web's is an httpOnly cookie.
  const accessToken = isNative() ? (user.tokens?.accessToken ?? null) : null;
  if (isNative() && !accessToken) return null;
  return { id: user.userId || user.safeAddress || user.username, accessToken };
};

export const isAlchemyUrl = (url: string): boolean => KEY_SLOT.test(url);

/** `url` with `apiKey` in its path, where Alchemy reads a key from. */
export const withAlchemyApiKey = (url: string, apiKey: string): string =>
  url.replace(KEY_SLOT, `$1/${encodeURIComponent(apiKey)}`);

const requestToken = async (sessionId: string): Promise<CachedToken | null> => {
  try {
    await preflight?.();
    // The preflight may have renewed the session's access token.
    const session = currentSession();
    if (!session || session.id !== sessionId) return null;

    // The body is read inside the timeout too: a response that stalls after its
    // headers would otherwise hold every caller waiting on this request.
    const body = await fetchWithTimeout(
      `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/alchemy/token`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(isNative() ? { 'X-Platform': 'mobile' } : {}),
          ...(session.accessToken ? { Authorization: `Bearer ${session.accessToken}` } : {}),
        },
        credentials: 'include',
        body: JSON.stringify({ platform: alchemyPlatform() }),
      },
      TOKEN_REQUEST_TIMEOUT_MS,
      async response => {
        if (!response.ok) throw new Error(`Alchemy token request answered ${response.status}`);
        return (await response.json()) as { token?: unknown; expiresIn?: unknown } | null;
      },
    );
    const { token, expiresIn } = body ?? {};
    if (
      typeof token !== 'string' ||
      token.split('.').length !== 3 ||
      typeof expiresIn !== 'number' ||
      !(expiresIn > 0)
    ) {
      throw new Error('Unexpected Alchemy token response');
    }

    // Timed from when it arrived rather than from the server's `expiresAt`,
    // so a device clock that is off can't keep a dead token in use.
    const receivedAt = Date.now();
    const lifetime = expiresIn * 1000;
    refusedUntil.delete(sessionId);
    return {
      token,
      session: sessionId,
      expiresAt: receivedAt + lifetime,
      refreshAt: receivedAt + Math.max(lifetime - REFRESH_MARGIN_MS, lifetime / 2),
    };
  } catch {
    // Signed out on the server, offline, or no signing key for this platform
    // (503): use the API key, if any, and ask again in a minute.
    refusedUntil.set(sessionId, Date.now() + RETRY_AFTER_FAILURE_MS);
    return null;
  }
};

/** A token for the signed-in account, or null when there is none to be had. */
export const getAlchemyToken = async (): Promise<string | null> => {
  const session = currentSession();
  if (!session) {
    cached = null;
    return null;
  }
  if (cached && cached.session !== session.id) cached = null;

  const now = Date.now();
  if (cached && now < cached.refreshAt) return cached.token;

  const retryAt = refusedUntil.get(session.id);
  const waiting = retryAt !== undefined && now < retryAt;
  if (!waiting) {
    // Shared with callers for the same account only: one that signed in while
    // another account's request was out asks for its own token, and switching
    // back joins the request already out for that account.
    let request = inFlight.get(session.id);
    if (!request) {
      const promise = requestToken(session.id).finally(() => {
        if (inFlight.get(session.id) === promise) inFlight.delete(session.id);
      });
      inFlight.set(session.id, promise);
      request = promise;
    }
    const fresh = await request;
    if (fresh && fresh.session === currentSession()?.id) cached = fresh;
  }

  // A token due for replacement still works until it expires.
  return cached && cached.session === session.id && Date.now() < cached.expiresAt
    ? cached.token
    : null;
};

/** Stop using `token` (Alchemy refused it), so the next request asks for a new one. */
export const invalidateAlchemyToken = (token: string) => {
  if (cached?.token === token) cached = null;
};

/** The URL and headers an Alchemy request should leave with. */
export const authorizeAlchemyRequest = async (
  url: string,
): Promise<{ url: string; headers: Record<string, string>; token: string | null }> => {
  const token = await getAlchemyToken();
  if (token) return { url, headers: { Authorization: `Bearer ${token}` }, token };
  if (EXPO_PUBLIC_ALCHEMY_API_KEY) {
    return { url: withAlchemyApiKey(url, EXPO_PUBLIC_ALCHEMY_API_KEY), headers: {}, token: null };
  }
  return { url, headers: {}, token: null };
};

const requestUrl = (input: string | URL | Request): string =>
  typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

const abortError = () => Object.assign(new Error('Aborted'), { name: 'AbortError' });

/**
 * `promise`, or an AbortError as soon as `signal` aborts. The work behind
 * `promise` (a token request other callers may share) carries on regardless.
 */
const untilAborted = <T>(promise: Promise<T>, signal?: AbortSignal | null): Promise<T> => {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(abortError());
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(abortError());
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      value => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      error => {
        signal.removeEventListener('abort', onAbort);
        reject(error);
      },
    );
  });
};

/**
 * `fetch` for viem's http transport (`http(url, { fetchFn: alchemyFetch })`).
 * A request Alchemy answers 401 is sent once more with a new token: the key
 * may have been rotated, or this token revoked. Waiting for a token stops when
 * the caller's signal aborts, so viem's own timeout still holds.
 */
export const alchemyFetch = async (
  input: string | URL | Request,
  init?: RequestInit,
): Promise<Response> => {
  const send = async () => {
    const auth = await untilAborted(authorizeAlchemyRequest(requestUrl(input)), init?.signal);
    const headers = new Headers(init?.headers);
    for (const [name, value] of Object.entries(auth.headers)) headers.set(name, value);
    return { auth, response: await fetch(auth.url, { ...init, headers }) };
  };

  const first = await send();
  if (first.response.status !== 401 || !first.auth.token) return first.response;
  invalidateAlchemyToken(first.auth.token);

  // One retry only. A token refused again is dropped too, so the next request
  // asks for a new one rather than sending it a third time.
  const second = await send();
  if (second.response.status === 401 && second.auth.token) {
    invalidateAlchemyToken(second.auth.token);
  }
  return second.response;
};

/** Request interceptor for axios instances that call Alchemy. */
export const authorizeAlchemyAxiosRequest = async (
  config: InternalAxiosRequestConfig,
): Promise<InternalAxiosRequestConfig> => {
  if (!config.url || !isAlchemyUrl(config.url)) return config;
  const auth = await authorizeAlchemyRequest(config.url);
  config.url = auth.url;
  for (const [name, value] of Object.entries(auth.headers)) config.headers.set(name, value);
  return config;
};

/** Response error interceptor: drop a token Alchemy refused. */
export const forgetRefusedAlchemyToken = (error: AxiosError) => {
  const authorization = error.config?.headers?.get?.('Authorization');
  if (
    error.response?.status === 401 &&
    error.config?.url &&
    isAlchemyUrl(error.config.url) &&
    typeof authorization === 'string' &&
    authorization.startsWith('Bearer ')
  ) {
    invalidateAlchemyToken(authorization.slice('Bearer '.length));
  }
  return Promise.reject(error);
};

/** For tests: forget every token, request and refusal. */
export const resetAlchemyAuth = () => {
  cached = null;
  inFlight.clear();
  refusedUntil.clear();
};
