/**
 * Proof that a public auth request (recovery, signup, account lookups, email
 * change) comes from this app on a real device: a Firebase App Check token —
 * App Attest on iOS, Play Integrity on Android — sent as
 * `X-Firebase-AppCheck`. The backend checks it before mailing a code or
 * answering a lookup (BotProtectionGuard in accounts-service), which a script
 * calling the API from rotating IPs can't satisfy.
 *
 * The web build uses Cloudflare Turnstile instead (botProtection.web.ts); Metro
 * picks the right file per platform.
 *
 * The first App Attest / Play Integrity token takes several seconds (5–8 s in
 * production), so App Check starts when the app launches (startBotProtection)
 * and screens that make protected requests fetch a token as they open
 * (usePrefetchBotProtection). A request joins the fetch already in flight
 * rather than starting its own, and later ones reuse the cached token.
 *
 * When App Check can't produce a token within TOKEN_WAIT_MS — a phone without
 * Google Play services or whose attestation is refused, a binary built before
 * this module was added (it can still receive this bundle over the air), a
 * simulator whose debug token isn't registered — the app falls back on a
 * Cloudflare Turnstile check on the web app's device-check page
 * (lib/deviceCheckFallback.ts) and sends that token as `X-Turnstile-Token`.
 * Once App Check has failed in a launch, later requests wait only
 * RETRY_WAIT_MS for it before falling back. Each kind of App Check failure is
 * reported to the admin Errors page once per launch, with the Firebase app id
 * this build runs as, so a platform that never gets a token shows why.
 *
 * Never throws: with neither token, the request goes without one and the
 * backend decides (monitor mode logs it, enforce refuses it).
 *
 * Development builds use the debug provider. On first launch it logs a debug
 * token to the device console; register that in the Firebase console (App
 * Check → Manage debug tokens). The token is a credential, so it is never
 * read from an EXPO_PUBLIC_ variable, which would ship it in the bundle.
 */
import { requestDeviceCheckToken } from '@/lib/deviceCheckFallback';

export const APP_CHECK_HEADER = 'X-Firebase-AppCheck';
/** The fallback's token (lib/deviceCheckFallback.ts); the web app sends it too. */
export const TURNSTILE_HEADER = 'X-Turnstile-Token';

/**
 * How long a request waits for an App Check token before falling back on the
 * device check. The first attestation on a device took 5–8 s in production; a
 * prefetched or cached token comes back at once.
 */
const TOKEN_WAIT_MS = 15_000;
/**
 * Once App Check has given no token in this launch, how long a later request
 * waits for it before using the fallback: enough for a cached token or a quick
 * success, without another 15 s wait on a phone that can't attest.
 */
const RETRY_WAIT_MS = 3_000;

type AppCheckModule = typeof import('@react-native-firebase/app-check');
type AppCheckInstance = Awaited<ReturnType<AppCheckModule['initializeAppCheck']>>;
// Both are loaded only when a failure is reported. lib/api.ts imports this
// file, and either one at the top would load native modules (Firebase,
// AsyncStorage) with it, and close an import cycle through the error queue.
type FirebaseAppModule = typeof import('@react-native-firebase/app');
type ReportErrorModule = typeof import('@/lib/telemetry/reportError');

/**
 * Where App Check stopped short of a token. Each is its own group on the
 * Errors page (`code` is `app_check_<stage>`).
 */
export type AppCheckFailureStage =
  | 'init' // the native module is missing or would not start
  | 'init_timeout'
  | 'token' // App Attest / Play Integrity or Firebase's exchange refused
  | 'token_timeout'
  | 'no_token'; // the call succeeded without a token

type AppCheck = { module: AppCheckModule; instance: AppCheckInstance };

let appCheckReady: Promise<AppCheck | null> | null = null;
/** Whether initialization has finished, to tell a slow start from a slow token. */
let appCheckSettled = false;
/** The token fetch in flight, shared by every request that needs one meanwhile. */
let pendingToken: Promise<string | null> | null = null;
/** App Check gave no token (failed or too slow) earlier in this launch. */
let appCheckFailed = false;

/** Failures already reported this launch, by stage and error code. */
const reportedFailures = new Set<string>();

/**
 * The Firebase app this build runs as: GOOGLE_APP_ID from the
 * GoogleService-Info.plist / google-services.json baked into the binary. A
 * build carrying another app's file can never get a token the backend accepts.
 */
const firebaseAppId = (): string => {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const firebaseApp: FirebaseAppModule = require('@react-native-firebase/app');
    return firebaseApp.getApp().options.appId || 'none';
  } catch {
    return 'unavailable';
  }
};

const describeError = (error: unknown): string => {
  if (!(error instanceof Error)) return error === undefined ? '' : String(error);
  // A NativeFirebaseError's message reads "[appCheck/token-error] <reason>";
  // the native fields, when set, carry the platform's own code and wording.
  const native = error as Error & {
    nativeErrorCode?: string | number | null;
    nativeErrorMessage?: string | null;
  };
  const nativePart =
    native.nativeErrorCode || native.nativeErrorMessage
      ? ` (native ${native.nativeErrorCode ?? '-'}: ${native.nativeErrorMessage ?? '-'})`
      : '';
  return `${error.message}${nativePart}`;
};

/**
 * Report, once per launch for each stage and error code, that App Check gave no
 * token. Dev builds send nothing (reportError is off there), so simulators
 * without a registered debug token stay quiet.
 */
const reportNoToken = (stage: AppCheckFailureStage, error?: unknown) => {
  try {
    const errorCode =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code: unknown }).code)
        : '';
    const key = `${stage}|${errorCode}`;
    if (reportedFailures.has(key)) return;
    reportedFailures.add(key);

    const detail = describeError(error);
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const telemetry: ReportErrorModule = require('@/lib/telemetry/reportError');
    telemetry.reportError({
      kind: 'flow',
      flow: 'app',
      step: `app_check_${stage}`,
      code: `app_check_${stage}`,
      severity: 'warning',
      message:
        `App Check gave no token (${stage}). Firebase app: ${firebaseAppId()}.` +
        (detail ? ` Error: ${detail}` : ''),
    });
  } catch {
    // Reporting must never break the request it describes.
  }
};

function initializeAppCheck() {
  appCheckReady ??= (async () => {
    try {
      // Loaded on first use, as lib/observe.ts loads expo-observe: a binary
      // built before this module was added (runtimeVersion is appVersion, so it
      // can receive this bundle over the air) fails here, not at app start.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const module: AppCheckModule = require('@react-native-firebase/app-check');
      const instance = await module.initializeAppCheck(undefined, {
        provider: {
          providerOptions: {
            android: { provider: __DEV__ ? 'debug' : 'playIntegrity' },
            // React Native Firebase uses DeviceCheck here only below iOS 14,
            // where App Attest doesn't exist; it is not a fallback for App
            // Attest failing.
            apple: { provider: __DEV__ ? 'debug' : 'appAttestWithDeviceCheckFallback' },
          },
        },
        // Tokens are fetched only when a protected request needs one. Background
        // refresh would spend a Play Integrity call per active user per hour,
        // against a daily quota, for requests most sessions never make.
        isTokenAutoRefreshEnabled: false,
      });
      return { module, instance };
    } catch (error) {
      console.warn('[botProtection] App Check is unavailable on this build:', error);
      reportNoToken('init', error);
      return null;
    } finally {
      appCheckSettled = true;
    }
  })();
  return appCheckReady;
}

/**
 * On the first launch after install, the iOS SDK creates App Check with
 * auto-refresh on (its default until our setting is stored) and starts a
 * refresh before React Native Firebase has installed the App Attest provider,
 * so that refresh runs through the debug provider and fails at
 * `exchangeDebugToken`. A token request made meanwhile joins it and fails the
 * same way. By then App Attest is in place, so one more try gets a real token.
 * Development builds use the debug provider on purpose: no retry there.
 */
const isDebugProviderRace = (error: unknown): boolean =>
  !__DEV__ && /exchangeDebugToken/.test(describeError(error));

async function requestToken({ module, instance }: AppCheck): Promise<string | null> {
  try {
    // Cached until it nears expiry, so repeat calls cost nothing.
    let result: Awaited<ReturnType<AppCheckModule['getToken']>>;
    try {
      result = await module.getToken(instance, false);
    } catch (error) {
      if (!isDebugProviderRace(error)) throw error;
      result = await module.getToken(instance, false);
    }
    if (!result?.token) {
      reportNoToken('no_token');
      return null;
    }
    return result.token;
  } catch (error) {
    console.warn('[botProtection] Could not get an App Check token:', error);
    reportNoToken('token', error);
    return null;
  }
}

/** The token, from the fetch in flight or a new one; never rejects. */
function fetchToken(): Promise<string | null> {
  pendingToken ??= (async () => {
    try {
      const appCheck = await initializeAppCheck();
      // A failed start was already reported by initializeAppCheck.
      const token = appCheck ? await requestToken(appCheck) : null;
      appCheckFailed = !token;
      return token;
    } finally {
      pendingToken = null;
    }
  })();
  return pendingToken;
}

const TIMED_OUT = Symbol('timed out');

const withTimeout = <T>(promise: Promise<T>, ms: number): Promise<T | typeof TIMED_OUT> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<typeof TIMED_OUT>(resolve => {
    timer = setTimeout(() => resolve(TIMED_OUT), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
};

/**
 * Start App Check when the app launches, so the native provider is in place
 * long before a protected request. Fetches no token: that costs an App Attest
 * or Play Integrity call, made only where one is about to be needed.
 */
export function startBotProtection() {
  void initializeAppCheck();
}

/**
 * Fetch a token ahead of a protected request (on opening sign-up, recovery or
 * the email form), so the request doesn't wait for a first attestation.
 * Reuses the cached token when there is one.
 */
export function prefetchBotProtection() {
  void fetchToken();
}

/** The fallback's token as a header, or `{}`. */
async function fallbackHeaders(): Promise<Record<string, string>> {
  try {
    const token = await requestDeviceCheckToken();
    return token ? { [TURNSTILE_HEADER]: token } : {};
  } catch {
    return {};
  }
}

/**
 * Headers proving this request comes from the app: an App Check token, else a
 * device-check (Turnstile) token, else `{}`.
 */
export async function getBotProtectionHeaders(): Promise<Record<string, string>> {
  try {
    // A request that gives up leaves the fetch running: the next one joins it.
    const token = await withTimeout(fetchToken(), appCheckFailed ? RETRY_WAIT_MS : TOKEN_WAIT_MS);
    if (token === TIMED_OUT) {
      reportNoToken(appCheckSettled ? 'token_timeout' : 'init_timeout');
      appCheckFailed = true;
      return fallbackHeaders();
    }
    if (token) return { [APP_CHECK_HEADER]: token };
  } catch (error) {
    console.warn('[botProtection] Could not get an App Check token:', error);
    reportNoToken('token', error);
  }
  appCheckFailed = true;
  return fallbackHeaders();
}

/** Test seam: forget the initialized App Check instance and what was reported. */
export function resetBotProtectionForTests() {
  appCheckReady = null;
  appCheckSettled = false;
  pendingToken = null;
  appCheckFailed = false;
  reportedFailures.clear();
}
