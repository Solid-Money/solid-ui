import {
  completeRecoveryLogin,
  confirmEmailChange,
  verifyGenericOtp,
  verifyRecoveryOtp,
  verifySignupOtp,
} from '@/lib/api';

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

const originalFetch = global.fetch;
const mockFetch = jest.fn();
beforeEach(() => {
  mockFetch.mockReset();
  mockFetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({ success: true }) });
  global.fetch = mockFetch;
});
afterEach(() => {
  global.fetch = originalFetch;
});

/** The JSON body of the one request made. */
const sentBody = () => {
  const [, init] = mockFetch.mock.calls[0] as [string, { body: string }];
  return JSON.parse(init.body) as Record<string, unknown>;
};

/**
 * SEC-010: the backend refuses to verify an email-change code for an app that
 * cannot finish the change with a passkey, so this build has to say it can.
 */
describe('email change requests', () => {
  it('declares that this build confirms the change with a passkey', async () => {
    await verifyGenericOtp('otp-1', { encryptedOtpBundle: 'sealed' }, 'new@example.com');

    expect(mockFetch.mock.calls[0][0]).toMatch(/\/accounts\/v1\/auths\/verify-generic-otp$/);
    expect(sentBody()).toEqual({
      otpId: 'otp-1',
      encryptedOtpBundle: 'sealed',
      email: 'new@example.com',
      supportsPasskeyConfirmation: true,
    });
  });

  it('sends the passkey-signed request to the backend verbatim', async () => {
    const signedRequest = {
      url: 'https://api.turnkey.com/public/v1/submit/update_user_email',
      body: '{"type":"ACTIVITY_TYPE_UPDATE_USER_EMAIL"}',
      stamp: { stampHeaderName: 'X-Stamp-WebAuthn', stampHeaderValue: '{}' },
    };

    await confirmEmailChange('otp-1', signedRequest);

    expect(mockFetch.mock.calls[0][0]).toMatch(/\/accounts\/v1\/auths\/confirm-email-change$/);
    expect(sentBody()).toEqual({ otpId: 'otp-1', signedRequest });
  });

  it('throws the backend error body, so its code reaches the caller', async () => {
    const body = { statusCode: 403, code: 'EMAIL_CHANGE_STEP_UP_REQUIRED', message: 'No' };
    mockFetch.mockResolvedValue({ ok: false, status: 403, json: async () => body });

    await expect(
      confirmEmailChange('otp-1', {
        url: 'u',
        body: 'b',
        stamp: { stampHeaderName: 'X-Stamp-WebAuthn', stampHeaderValue: '{}' },
      }),
    ).rejects.toEqual(body);
  });
});

/**
 * Encrypted email codes: each verify sends the code sealed to Turnkey's
 * enclave (or as typed, when the request came with nothing to seal it to), and
 * a recovery finishes with this device's signature over the login.
 */
describe('email code requests', () => {
  it('sends a signup code sealed, never alongside the typed one', async () => {
    await verifySignupOtp('otp-1', { encryptedOtpBundle: 'sealed' }, 'a@example.com', 'REF1');

    expect(mockFetch.mock.calls[0][0]).toMatch(/\/accounts\/v1\/auths\/verify-signup-otp$/);
    expect(sentBody()).toEqual({
      otpId: 'otp-1',
      encryptedOtpBundle: 'sealed',
      email: 'a@example.com',
      referralCode: 'REF1',
    });
  });

  it('sends a recovery code with the session key it is for', async () => {
    await verifyRecoveryOtp('otp-1', { otpCode: '123456' }, undefined, '02abc');

    expect(mockFetch.mock.calls[0][0]).toMatch(/\/accounts\/v1\/auths\/verify-recovery-otp$/);
    expect(sentBody()).toEqual({ otpId: 'otp-1', otpCode: '123456', publicKey: '02abc' });
  });

  it('finishes a recovery with the login signature', async () => {
    const signature = 'ab'.repeat(64);

    await completeRecoveryLogin('otp-1', signature);

    expect(mockFetch.mock.calls[0][0]).toMatch(/\/accounts\/v1\/auths\/complete-recovery-login$/);
    expect(sentBody()).toEqual({ otpId: 'otp-1', signature });
  });

  it('throws the backend error body, so a refused older-build code is recognisable', async () => {
    const body = { statusCode: 400, code: 'OTP_CLIENT_OUTDATED', message: 'Update the app.' };
    mockFetch.mockResolvedValue({ ok: false, status: 400, json: async () => body });

    await expect(verifySignupOtp('otp-1', { otpCode: '1' }, 'a@example.com')).rejects.toEqual(body);
  });
});
