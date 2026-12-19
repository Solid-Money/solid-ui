import { encryptOtpCodeToBundle, generateP256KeyPair } from '@turnkey/crypto';
import { createPublicKey, verify } from 'crypto';

import { UserCopyError } from '@/lib/errors/UserCopyError';
import {
  OTP_ENCRYPTION_FAILED_MESSAGE,
  prepareOtpCode,
  RECOVERY_LOGIN_MISMATCH_MESSAGE,
  signRecoveryLogin,
} from '@/lib/turnkeyOtp';

// Only Turnkey's enclave can sign a target bundle, so a real one cannot be made
// here. The encryption step is stubbed per test where a bundle has to be
// accepted; by default it runs for real, so a forged bundle is refused.
jest.mock('@turnkey/crypto', () => {
  const actual = jest.requireActual('@turnkey/crypto');
  return {
    ...actual,
    encryptOtpCodeToBundle: jest.fn(actual.encryptOtpCodeToBundle),
  };
});

const mockEncrypt = encryptOtpCodeToBundle as jest.MockedFunction<typeof encryptOtpCodeToBundle>;
const realEncrypt =
  jest.requireActual<typeof import('@turnkey/crypto')>('@turnkey/crypto').encryptOtpCodeToBundle;

const loginMessage = (sessionPublicKey: string, overrides: Record<string, unknown> = {}) =>
  JSON.stringify({
    login: { publicKey: sessionPublicKey },
    tokenId: 'token-1',
    type: 'USAGE_TYPE_LOGIN',
    ...overrides,
  });

/** Checks a hex r||s signature over `message` independently, with Node's own P-256. */
const verifiesWith = (publicKeyUncompressed: string, message: string, signature: string) => {
  const point = Buffer.from(publicKeyUncompressed, 'hex');
  const key = createPublicKey({
    key: {
      kty: 'EC',
      crv: 'P-256',
      x: point.subarray(1, 33).toString('base64url'),
      y: point.subarray(33, 65).toString('base64url'),
    },
    format: 'jwk',
  });
  return verify(
    'sha256',
    Buffer.from(message),
    { key, dsaEncoding: 'ieee-p1363' },
    Buffer.from(signature, 'hex'),
  );
};

describe('prepareOtpCode', () => {
  beforeEach(() => {
    mockEncrypt.mockReset();
    mockEncrypt.mockImplementation(realEncrypt);
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('sends the code as typed when its request came with nothing to encrypt to', async () => {
    await expect(prepareOtpCode('123456', undefined)).resolves.toEqual({
      body: { otpCode: '123456' },
    });
    expect(mockEncrypt).not.toHaveBeenCalled();
  });

  it('encrypts the code with a fresh key and keeps that key for the login', async () => {
    mockEncrypt.mockResolvedValueOnce('sealed');

    const prepared = await prepareOtpCode('123456', 'target');

    expect(prepared.body).toEqual({ encryptedOtpBundle: 'sealed' });
    expect(prepared.body).not.toHaveProperty('otpCode');
    expect(prepared.key?.publicKey).toMatch(/^0[23][0-9a-f]{64}$/);
    expect(mockEncrypt).toHaveBeenCalledWith('123456', 'target', prepared.key?.publicKey);
  });

  it('never reuses a key between codes', async () => {
    mockEncrypt.mockResolvedValue('sealed');

    const first = await prepareOtpCode('123456', 'target');
    const second = await prepareOtpCode('123456', 'target');

    expect(first.key?.publicKey).not.toBe(second.key?.publicKey);
  });

  it('refuses a target bundle the enclave did not sign, without sending the code', async () => {
    const forged = JSON.stringify({
      enclaveQuorumPublic: generateP256KeyPair().publicKeyUncompressed,
      dataSignature: '00',
      data: Buffer.from(JSON.stringify({ targetPublic: '04' })).toString('hex'),
    });

    const error = await prepareOtpCode('123456', forged).catch((err: unknown) => err);

    expect(error).toBeInstanceOf(UserCopyError);
    expect((error as Error).message).toBe(OTP_ENCRYPTION_FAILED_MESSAGE);
  });

  it('refuses a target bundle that is not a bundle at all', async () => {
    await expect(prepareOtpCode('123456', 'not json')).rejects.toThrow(
      OTP_ENCRYPTION_FAILED_MESSAGE,
    );
  });
});

describe('signRecoveryLogin', () => {
  const sessionKey = generateP256KeyPair();
  const codeKey = generateP256KeyPair();
  const key = { publicKey: codeKey.publicKey, privateKey: codeKey.privateKey };

  it('signs the login for this device’s session key, as raw r||s', async () => {
    const message = loginMessage(sessionKey.publicKey);

    const signature = await signRecoveryLogin(message, sessionKey.publicKey, key);

    expect(signature).toMatch(/^[0-9a-f]{128}$/);
    expect(verifiesWith(codeKey.publicKeyUncompressed, message, signature)).toBe(true);
    // Signed by the key the code went with, not the session key.
    expect(verifiesWith(sessionKey.publicKeyUncompressed, message, signature)).toBe(false);
  });

  it.each([
    ['a session key this device does not hold', loginMessage(generateP256KeyPair().publicKey)],
    ['anything but a login', loginMessage(sessionKey.publicKey, { type: 'USAGE_TYPE_SIGNUP' })],
    ['a login with no token', loginMessage(sessionKey.publicKey, { tokenId: '' })],
    ['something that is not a message', 'not json'],
  ])('refuses to sign %s', async (_case, message) => {
    const error = await signRecoveryLogin(message, sessionKey.publicKey, key).catch(
      (err: unknown) => err,
    );

    expect(error).toBeInstanceOf(UserCopyError);
    expect((error as Error).message).toBe(RECOVERY_LOGIN_MISMATCH_MESSAGE);
  });
});
