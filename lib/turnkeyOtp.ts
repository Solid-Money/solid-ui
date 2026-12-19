import { ApiKeyStamper, SignatureFormat } from '@turnkey/api-key-stamper';
import { encryptOtpCodeToBundle, generateP256KeyPair } from '@turnkey/crypto';

import { UserCopyError } from '@/lib/errors/UserCopyError';

/**
 * Email codes under Turnkey's encrypted OTP flow (INIT_OTP_V3 → VERIFY_OTP_V2
 * → OTP_LOGIN_V2).
 *
 * Every code request answers with `otpEncryptionTargetBundle`: a key signed by
 * Turnkey's enclave. The code the user types is encrypted to it on this device,
 * together with the public half of a throwaway key, so the backend only ever
 * relays a ciphertext. Turnkey binds the verification token it issues to that
 * throwaway key, and a recovery login then needs the same key's signature, so
 * the key stays in memory for the one attempt and is never stored.
 */

/** What a verify endpoint takes in place of the code as typed. */
export type OtpCodeBody = { encryptedOtpBundle: string } | { otpCode: string };

/** The throwaway key a code was encrypted with, hex encoded (public compressed). */
export type OtpSigningKey = { publicKey: string; privateKey: string };

export type PreparedOtpCode = {
  body: OtpCodeBody;
  /** Absent when the code went as typed (no target to encrypt to). */
  key?: OtpSigningKey;
};

/** Shown when this device could not encrypt the code; a new code fixes it. */
export const OTP_ENCRYPTION_FAILED_MESSAGE =
  'We could not secure this code on your device. Request a new code and try again.';

/** Shown when a recovery login this device was asked to sign is not the one it started. */
export const RECOVERY_LOGIN_MISMATCH_MESSAGE =
  'We could not confirm this device. Request a new code and try again.';

/**
 * The code, ready for a verify endpoint.
 *
 * Without a target bundle the code goes as typed. That is the App Store
 * reviewer account (its fixed code never reaches Turnkey) and a backend that
 * predates encrypted codes; the backend decides what it accepts.
 */
export const prepareOtpCode = async (
  otpCode: string,
  otpEncryptionTargetBundle?: string | null,
): Promise<PreparedOtpCode> => {
  if (!otpEncryptionTargetBundle) {
    return { body: { otpCode } };
  }

  const { publicKey, privateKey } = generateP256KeyPair();
  try {
    // Checks the enclave's signature on the bundle before encrypting to it.
    const encryptedOtpBundle = await encryptOtpCodeToBundle(
      otpCode,
      otpEncryptionTargetBundle,
      publicKey,
    );
    return { body: { encryptedOtpBundle }, key: { publicKey, privateKey } };
  } catch (error) {
    console.warn('[turnkey-otp] could not encrypt the code:', error);
    throw new UserCopyError(OTP_ENCRYPTION_FAILED_MESSAGE);
  }
};

type LoginMessage = {
  login?: { publicKey?: unknown };
  tokenId?: unknown;
  type?: unknown;
};

/**
 * Signs the login message the backend returned after a recovery code verified.
 *
 * The message names the verification token and the session key the login is
 * for. It is signed only if it is a login and names this device's session key:
 * a signature here is what lets Turnkey open a session, so it must never be
 * given for a key this device does not hold.
 *
 * Returns the signature as hex r||s, the form OTP_LOGIN_V2 takes.
 */
export const signRecoveryLogin = async (
  loginMessage: string,
  sessionPublicKey: string,
  key: OtpSigningKey,
): Promise<string> => {
  let parsed: LoginMessage;
  try {
    parsed = JSON.parse(loginMessage) as LoginMessage;
  } catch {
    throw new UserCopyError(RECOVERY_LOGIN_MISMATCH_MESSAGE);
  }

  if (
    parsed?.type !== 'USAGE_TYPE_LOGIN' ||
    typeof parsed.tokenId !== 'string' ||
    !parsed.tokenId ||
    parsed.login?.publicKey !== sessionPublicKey
  ) {
    throw new UserCopyError(RECOVERY_LOGIN_MISMATCH_MESSAGE);
  }

  const stamper = new ApiKeyStamper({
    apiPublicKey: key.publicKey,
    apiPrivateKey: key.privateKey,
    // Pure JS (noble) on every platform: no reliance on whichever WebCrypto
    // polyfill happens to be installed.
    runtimeOverride: 'purejs',
  });
  return stamper.sign(loginMessage, SignatureFormat.Raw);
};
