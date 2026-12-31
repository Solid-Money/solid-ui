/**
 * The native half of bot protection: an App Check token on recovery, signup and
 * account-lookup requests, ready before the request when a screen prefetched
 * it, and never a broken request when App Check can't produce one (an older
 * binary receiving this bundle over the air, a simulator, a refused
 * attestation).
 */
import {
  APP_CHECK_HEADER,
  getBotProtectionHeaders,
  prefetchBotProtection,
  resetBotProtectionForTests,
  startBotProtection,
  TURNSTILE_HEADER,
} from '@/lib/botProtection';
import { reportError } from '@/lib/telemetry/reportError';

const mockInitializeAppCheck = jest.fn();
const mockGetToken = jest.fn();
const mockGetApp = jest.fn();

jest.mock('@react-native-firebase/app-check', () => ({
  initializeAppCheck: (...args: unknown[]) => mockInitializeAppCheck(...args),
  getToken: (...args: unknown[]) => mockGetToken(...args),
}));

jest.mock('@react-native-firebase/app', () => ({
  getApp: (...args: unknown[]) => mockGetApp(...args),
}));

jest.mock('@/lib/telemetry/reportError', () => ({ reportError: jest.fn() }));

const mockRequestDeviceCheckToken = jest.fn();
jest.mock('@/lib/deviceCheckFallback', () => ({
  requestDeviceCheckToken: () => mockRequestDeviceCheckToken(),
}));

const mockReportError = reportError as jest.MockedFunction<typeof reportError>;

const IOS_APP_ID = '1:71770671644:ios:705dcdc1c053524fa92dd9';

/** How long a request waits for a token (TOKEN_WAIT_MS). */
const TOKEN_WAIT_MS = 15_000;
/** How long, once App Check has failed in a launch, before falling back (RETRY_WAIT_MS). */
const RETRY_WAIT_MS = 3_000;

/** A promise the test settles by hand, as a slow attestation would. */
const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(res => {
    resolve = res;
  });
  return { promise, resolve };
};

/** Runs `run` as a release build, where the real App Attest / Play Integrity providers are used. */
const asReleaseBuild = async (run: () => Promise<void>) => {
  const globals = globalThis as { __DEV__?: boolean };
  const wasDev = globals.__DEV__;
  globals.__DEV__ = false;
  try {
    await run();
  } finally {
    globals.__DEV__ = wasDev;
  }
};

/** What App Check's native module rejects with: a NativeFirebaseError. */
const nativeFirebaseError = (code: string, message: string) =>
  Object.assign(new Error(`[${code}] ${message}`), {
    code,
    nativeErrorCode: null,
    nativeErrorMessage: null,
  });

describe('getBotProtectionHeaders (native, App Check)', () => {
  beforeEach(() => {
    jest.useRealTimers();
    resetBotProtectionForTests();
    mockInitializeAppCheck.mockReset().mockResolvedValue({ app: 'instance' });
    mockGetToken.mockReset().mockResolvedValue({ token: 'app-check-token' });
    mockGetApp.mockReset().mockReturnValue({ options: { appId: IOS_APP_ID } });
    mockReportError.mockReset();
    // No device check to fall back on unless a test says so.
    mockRequestDeviceCheckToken.mockReset().mockResolvedValue(null);
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  it('sends the App Check token', async () => {
    await expect(getBotProtectionHeaders()).resolves.toEqual({
      [APP_CHECK_HEADER]: 'app-check-token',
    });
    expect(mockGetToken).toHaveBeenCalledWith({ app: 'instance' }, false);
    expect(mockRequestDeviceCheckToken).not.toHaveBeenCalled();
  });

  describe('falling back on the device check', () => {
    it('sends a device-check token when App Check refuses', async () => {
      mockGetToken.mockRejectedValue(nativeFirebaseError('appCheck/token-error', 'refused'));
      mockRequestDeviceCheckToken.mockResolvedValue('turnstile-token');

      await expect(getBotProtectionHeaders()).resolves.toEqual({
        [TURNSTILE_HEADER]: 'turnstile-token',
      });
      // The App Check failure is still reported, for the Errors page.
      expect(mockReportError.mock.calls[0][0]).toMatchObject({ code: 'app_check_token' });
    });

    it('sends a device-check token when this build has no App Check', async () => {
      mockInitializeAppCheck.mockRejectedValue(new Error('native module not found'));
      mockRequestDeviceCheckToken.mockResolvedValue('turnstile-token');

      await expect(getBotProtectionHeaders()).resolves.toEqual({
        [TURNSTILE_HEADER]: 'turnstile-token',
      });
    });

    it('falls back after the wait when attestation hangs, and waits less next time', async () => {
      jest.useFakeTimers();
      mockGetToken.mockReturnValue(new Promise(() => undefined));
      mockRequestDeviceCheckToken.mockResolvedValue('turnstile-token');

      const first = getBotProtectionHeaders();
      await jest.advanceTimersByTimeAsync(TOKEN_WAIT_MS - 1);
      expect(mockRequestDeviceCheckToken).not.toHaveBeenCalled();
      await jest.advanceTimersByTimeAsync(1);
      await expect(first).resolves.toEqual({ [TURNSTILE_HEADER]: 'turnstile-token' });

      const second = getBotProtectionHeaders();
      await jest.advanceTimersByTimeAsync(RETRY_WAIT_MS);
      await expect(second).resolves.toEqual({ [TURNSTILE_HEADER]: 'turnstile-token' });
      expect(mockRequestDeviceCheckToken).toHaveBeenCalledTimes(2);
    });

    it('waits the full time again once App Check has given a token', async () => {
      jest.useFakeTimers();
      mockGetToken.mockRejectedValueOnce(nativeFirebaseError('appCheck/token-error', 'flaky'));
      await getBotProtectionHeaders();

      // Succeeds now: later requests are back to the full wait.
      await expect(getBotProtectionHeaders()).resolves.toEqual({
        [APP_CHECK_HEADER]: 'app-check-token',
      });
      mockGetToken.mockReturnValue(new Promise(() => undefined));
      const slow = getBotProtectionHeaders();
      await jest.advanceTimersByTimeAsync(RETRY_WAIT_MS);
      expect(mockRequestDeviceCheckToken).toHaveBeenCalledTimes(1);
      await jest.advanceTimersByTimeAsync(TOKEN_WAIT_MS - RETRY_WAIT_MS);
      await slow;
      expect(mockRequestDeviceCheckToken).toHaveBeenCalledTimes(2);
    });

    it('sends nothing when the device check gives no token either', async () => {
      mockGetToken.mockRejectedValue(nativeFirebaseError('appCheck/token-error', 'refused'));
      mockRequestDeviceCheckToken.mockRejectedValue(new Error('unexpected'));

      await expect(getBotProtectionHeaders()).resolves.toEqual({});
    });
  });

  it('initializes App Check once, without background refresh', async () => {
    await getBotProtectionHeaders();
    await getBotProtectionHeaders();

    expect(mockInitializeAppCheck).toHaveBeenCalledTimes(1);
    const [, options] = mockInitializeAppCheck.mock.calls[0];
    expect(options).toMatchObject({ isTokenAutoRefreshEnabled: false });
    // Development builds can't attest; they use the debug provider.
    expect(options.provider.providerOptions.apple.provider).toBe('debug');
    expect(options.provider.providerOptions.android.provider).toBe('debug');
    // The debug token is a credential: the provider makes one per device, and
    // none is shipped in the bundle.
    expect(options.provider.providerOptions.apple).not.toHaveProperty('debugToken');
    expect(options.provider.providerOptions.android).not.toHaveProperty('debugToken');
  });

  it('sends nothing when this build has no App Check', async () => {
    mockInitializeAppCheck.mockRejectedValue(new Error('native module not found'));
    await expect(getBotProtectionHeaders()).resolves.toEqual({});
  });

  it('sends nothing when no token can be had', async () => {
    mockGetToken.mockRejectedValue(new Error('attestation failed'));
    await expect(getBotProtectionHeaders()).resolves.toEqual({});

    mockGetToken.mockResolvedValue({ token: '' });
    await expect(getBotProtectionHeaders()).resolves.toEqual({});
  });

  it('does not hold the request up when attestation hangs', async () => {
    jest.useFakeTimers();
    mockGetToken.mockReturnValue(new Promise(() => undefined));

    const headers = getBotProtectionHeaders();
    await jest.advanceTimersByTimeAsync(TOKEN_WAIT_MS);

    await expect(headers).resolves.toEqual({});
  });

  it('waits out a slow first attestation instead of going without a token', async () => {
    // Production: the first App Attest / Play Integrity token took 5–8 s.
    jest.useFakeTimers();
    const token = deferred<{ token: string }>();
    mockGetToken.mockReturnValue(token.promise);

    const headers = getBotProtectionHeaders();
    await jest.advanceTimersByTimeAsync(8_000);
    token.resolve({ token: 'slow-token' });

    await expect(headers).resolves.toEqual({ [APP_CHECK_HEADER]: 'slow-token' });
    expect(mockReportError).not.toHaveBeenCalled();
  });

  it('shares one token fetch between requests made while it is in flight', async () => {
    const token = deferred<{ token: string }>();
    mockGetToken.mockReturnValue(token.promise);

    const first = getBotProtectionHeaders();
    const second = getBotProtectionHeaders();
    token.resolve({ token: 'shared-token' });

    await expect(first).resolves.toEqual({ [APP_CHECK_HEADER]: 'shared-token' });
    await expect(second).resolves.toEqual({ [APP_CHECK_HEADER]: 'shared-token' });
    expect(mockGetToken).toHaveBeenCalledTimes(1);
  });

  it('lets the next request pick up a token that arrived after an earlier one gave up', async () => {
    jest.useFakeTimers();
    const token = deferred<{ token: string }>();
    mockGetToken.mockReturnValue(token.promise);

    const gaveUp = getBotProtectionHeaders();
    await jest.advanceTimersByTimeAsync(TOKEN_WAIT_MS);
    await expect(gaveUp).resolves.toEqual({});

    const next = getBotProtectionHeaders();
    token.resolve({ token: 'late-token' });

    await expect(next).resolves.toEqual({ [APP_CHECK_HEADER]: 'late-token' });
    expect(mockGetToken).toHaveBeenCalledTimes(1);
  });

  describe('getting ready ahead of the request', () => {
    it('starts App Check at launch without fetching a token', async () => {
      startBotProtection();
      await Promise.resolve();

      expect(mockInitializeAppCheck).toHaveBeenCalledTimes(1);
      expect(mockGetToken).not.toHaveBeenCalled();

      // The request reuses that start.
      await getBotProtectionHeaders();
      expect(mockInitializeAppCheck).toHaveBeenCalledTimes(1);
    });

    it('prefetches a token that the request then joins', async () => {
      const token = deferred<{ token: string }>();
      mockGetToken.mockReturnValue(token.promise);

      prefetchBotProtection();
      // The screen opened; the request goes out before the token is back.
      const headers = getBotProtectionHeaders();
      token.resolve({ token: 'prefetched-token' });

      await expect(headers).resolves.toEqual({ [APP_CHECK_HEADER]: 'prefetched-token' });
      expect(mockGetToken).toHaveBeenCalledTimes(1);
    });

    it('never throws from a prefetch, and reports its failure once', async () => {
      mockGetToken.mockRejectedValue(nativeFirebaseError('appCheck/token-error', 'failed'));

      expect(() => prefetchBotProtection()).not.toThrow();
      await expect(getBotProtectionHeaders()).resolves.toEqual({});

      expect(mockReportError).toHaveBeenCalledTimes(1);
    });
  });

  describe('first launch after install on iOS', () => {
    // The SDK's own first refresh ran through the debug provider, before the
    // App Attest provider was installed; a request that joined it failed with
    // the debug exchange. Seen in production on 2.2.1.
    const debugProviderRace = () =>
      nativeFirebaseError(
        'appCheck/token-error',
        'The operation couldn’t be completed. The server responded with an error: \n' +
          ` - URL: https://firebaseappcheck.googleapis.com/v1/projects/p/apps/${IOS_APP_ID}:exchangeDebugToken \n` +
          ' - HTTP status code: 403',
      );

    it('tries once more and sends the App Attest token', () =>
      asReleaseBuild(async () => {
        mockGetToken
          .mockRejectedValueOnce(debugProviderRace())
          .mockResolvedValueOnce({ token: 'app-attest-token' });

        await expect(getBotProtectionHeaders()).resolves.toEqual({
          [APP_CHECK_HEADER]: 'app-attest-token',
        });
        expect(mockGetToken).toHaveBeenCalledTimes(2);
        expect(mockReportError).not.toHaveBeenCalled();
      }));

    it('reports the second failure when the retry fails too', () =>
      asReleaseBuild(async () => {
        mockGetToken.mockRejectedValue(debugProviderRace());

        await expect(getBotProtectionHeaders()).resolves.toEqual({});
        expect(mockGetToken).toHaveBeenCalledTimes(2);
        expect(mockReportError.mock.calls[0][0]).toMatchObject({
          code: 'app_check_token',
          message: expect.stringContaining('exchangeDebugToken'),
        });
      }));

    it('does not retry other refusals', () =>
      asReleaseBuild(async () => {
        mockGetToken.mockRejectedValue(
          nativeFirebaseError('appCheck/token-error', 'App attestation failed.'),
        );

        await getBotProtectionHeaders();
        expect(mockGetToken).toHaveBeenCalledTimes(1);
      }));

    it('does not retry in development builds, which use the debug provider on purpose', async () => {
      mockGetToken.mockRejectedValue(debugProviderRace());

      await getBotProtectionHeaders();
      expect(mockGetToken).toHaveBeenCalledTimes(1);
    });
  });

  describe('reporting why there is no token', () => {
    it('reports nothing when a token comes back', async () => {
      await getBotProtectionHeaders();
      expect(mockReportError).not.toHaveBeenCalled();
    });

    it('reports a refused token with the error and the Firebase app this build runs as', async () => {
      mockGetToken.mockRejectedValue(
        nativeFirebaseError('appCheck/token-error', 'App attestation failed.'),
      );

      await getBotProtectionHeaders();

      expect(mockReportError).toHaveBeenCalledTimes(1);
      expect(mockReportError).toHaveBeenCalledWith({
        kind: 'flow',
        flow: 'app',
        step: 'app_check_token',
        code: 'app_check_token',
        severity: 'warning',
        message:
          `App Check gave no token (token). Firebase app: ${IOS_APP_ID}. ` +
          'Error: [appCheck/token-error] App attestation failed.',
      });
    });

    it('includes the native code and wording when the platform gives them', async () => {
      mockGetToken.mockRejectedValue(
        Object.assign(nativeFirebaseError('appCheck/token-error', 'failed'), {
          nativeErrorCode: 'DCError 2',
          nativeErrorMessage: 'feature unsupported',
        }),
      );

      await getBotProtectionHeaders();

      expect(mockReportError.mock.calls[0][0].message).toContain(
        'Error: [appCheck/token-error] failed (native DCError 2: feature unsupported)',
      );
    });

    it('reports each kind of failure once per launch, however many requests hit it', async () => {
      mockGetToken.mockRejectedValue(nativeFirebaseError('appCheck/token-error', 'failed'));

      await getBotProtectionHeaders();
      await getBotProtectionHeaders();
      await getBotProtectionHeaders();
      expect(mockReportError).toHaveBeenCalledTimes(1);

      // A different error code is a different failure.
      mockGetToken.mockRejectedValue(nativeFirebaseError('appCheck/token-null', 'no token'));
      await getBotProtectionHeaders();
      expect(mockReportError).toHaveBeenCalledTimes(2);

      // And a new launch reports again.
      resetBotProtectionForTests();
      await getBotProtectionHeaders();
      expect(mockReportError).toHaveBeenCalledTimes(3);
    });

    it('reports a build whose App Check would not start', async () => {
      mockInitializeAppCheck.mockRejectedValue(new Error('native module not found'));

      await getBotProtectionHeaders();
      await getBotProtectionHeaders();

      expect(mockReportError).toHaveBeenCalledTimes(1);
      expect(mockReportError.mock.calls[0][0]).toMatchObject({
        code: 'app_check_init',
        message: expect.stringContaining('Error: native module not found'),
      });
    });

    it('reports a call that succeeded without a token', async () => {
      mockGetToken.mockResolvedValue({ token: '' });

      await getBotProtectionHeaders();

      expect(mockReportError.mock.calls[0][0]).toMatchObject({
        code: 'app_check_no_token',
        message: `App Check gave no token (no_token). Firebase app: ${IOS_APP_ID}.`,
      });
    });

    it('reports attestation that took too long', async () => {
      jest.useFakeTimers();
      mockGetToken.mockReturnValue(new Promise(() => undefined));

      const headers = getBotProtectionHeaders();
      await jest.advanceTimersByTimeAsync(TOKEN_WAIT_MS);
      await headers;

      expect(mockReportError.mock.calls[0][0]).toMatchObject({ code: 'app_check_token_timeout' });
    });

    it('reports App Check that took too long to start', async () => {
      jest.useFakeTimers();
      mockInitializeAppCheck.mockReturnValue(new Promise(() => undefined));

      const headers = getBotProtectionHeaders();
      await jest.advanceTimersByTimeAsync(TOKEN_WAIT_MS);

      await expect(headers).resolves.toEqual({});
      expect(mockReportError.mock.calls[0][0]).toMatchObject({ code: 'app_check_init_timeout' });
    });

    it('still reports when the Firebase app cannot be read', async () => {
      mockGetApp.mockImplementation(() => {
        throw new Error('No Firebase App [DEFAULT]');
      });
      mockGetToken.mockRejectedValue(nativeFirebaseError('appCheck/token-error', 'failed'));

      await expect(getBotProtectionHeaders()).resolves.toEqual({});

      expect(mockReportError.mock.calls[0][0].message).toContain('Firebase app: unavailable.');
    });

    it('never lets a failing report break the request', async () => {
      mockReportError.mockImplementation(() => {
        throw new Error('reporting broke');
      });
      mockGetToken.mockRejectedValue(nativeFirebaseError('appCheck/token-error', 'failed'));

      await expect(getBotProtectionHeaders()).resolves.toEqual({});
    });
  });
});
