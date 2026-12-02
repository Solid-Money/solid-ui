/**
 * The native half of bot protection: an App Check token on recovery, signup and
 * account-lookup requests, and never a broken request when App Check can't
 * produce one (an older binary receiving this bundle over the air, a simulator,
 * a slow first attestation).
 */
import {
  APP_CHECK_HEADER,
  getBotProtectionHeaders,
  resetBotProtectionForTests,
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

const mockReportError = reportError as jest.MockedFunction<typeof reportError>;

const IOS_APP_ID = '1:71770671644:ios:705dcdc1c053524fa92dd9';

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
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  it('sends the App Check token', async () => {
    await expect(getBotProtectionHeaders()).resolves.toEqual({
      [APP_CHECK_HEADER]: 'app-check-token',
    });
    expect(mockGetToken).toHaveBeenCalledWith({ app: 'instance' }, false);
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
    await jest.advanceTimersByTimeAsync(5_000);

    await expect(headers).resolves.toEqual({});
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
      await jest.advanceTimersByTimeAsync(5_000);
      await headers;

      expect(mockReportError.mock.calls[0][0]).toMatchObject({ code: 'app_check_token_timeout' });
    });

    it('reports App Check that took too long to start', async () => {
      jest.useFakeTimers();
      mockInitializeAppCheck.mockReturnValue(new Promise(() => undefined));

      const headers = getBotProtectionHeaders();
      await jest.advanceTimersByTimeAsync(5_000);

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
