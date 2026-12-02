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
 * Never throws and never holds a request up for long: when App Check can't
 * produce a token — a binary built before this module was added (it can still
 * receive this bundle over the air), a simulator whose debug token isn't
 * registered, a slow first attestation — the request goes without one and the
 * backend decides (monitor mode logs it, enforce refuses it). Each kind of
 * failure is reported to the admin Errors page once per launch, with the
 * Firebase app id this build runs as, so a platform that never gets a token
 * shows why.
 *
 * Development builds use the debug provider. On first launch it logs a debug
 * token to the device console; register that in the Firebase console (App
 * Check → Manage debug tokens). The token is a credential, so it is never
 * read from an EXPO_PUBLIC_ variable, which would ship it in the bundle.
 */
export const APP_CHECK_HEADER = 'X-Firebase-AppCheck';

/** The first App Attest / Play Integrity round trip can take a few seconds. */
const TOKEN_TIMEOUT_MS = 5000;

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

let appCheckReady: Promise<{ module: AppCheckModule; instance: AppCheckInstance } | null> | null =
  null;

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
    }
  })();
  return appCheckReady;
}

const TIMED_OUT = Symbol('timed out');

const withTimeout = <T>(promise: Promise<T>, ms: number): Promise<T | typeof TIMED_OUT> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<typeof TIMED_OUT>(resolve => {
    timer = setTimeout(() => resolve(TIMED_OUT), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
};

/** Headers proving this request comes from the app; `{}` when App Check can't say. */
export async function getBotProtectionHeaders(): Promise<Record<string, string>> {
  try {
    const appCheck = await withTimeout(initializeAppCheck(), TOKEN_TIMEOUT_MS);
    if (appCheck === TIMED_OUT) {
      reportNoToken('init_timeout');
      return {};
    }
    // Already reported by initializeAppCheck.
    if (!appCheck) return {};

    // Cached until it nears expiry, so repeat calls cost nothing.
    const result = await withTimeout(
      appCheck.module.getToken(appCheck.instance, false),
      TOKEN_TIMEOUT_MS,
    );
    if (result === TIMED_OUT) {
      reportNoToken('token_timeout');
      return {};
    }
    if (!result?.token) {
      reportNoToken('no_token');
      return {};
    }
    return { [APP_CHECK_HEADER]: result.token };
  } catch (error) {
    console.warn('[botProtection] Could not get an App Check token:', error);
    reportNoToken('token', error);
    return {};
  }
}

/** Test seam: forget the initialized App Check instance and what was reported. */
export function resetBotProtectionForTests() {
  appCheckReady = null;
  reportedFailures.clear();
}
