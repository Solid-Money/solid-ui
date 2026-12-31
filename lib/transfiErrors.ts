/**
 * Client side of the TransFi error contract.
 *
 * The backend answers every buy-crypto failure with `{ code, message, action }`
 * (see transfi-error.util.ts). `message` is already written for the user, so it
 * is not restated here — this module supplies the parts the server can't know:
 * the headline, and which button the screen offers next.
 */

import { COUNTRIES } from '@/constants/countries';

import type { TransfiKycLevel } from '@/lib/types';

/** Mirrors TransfiErrorAction on the backend. */
export type TransfiErrorAction =
  | 'retry'
  | 'adjust_amount'
  | 'change_payment_method'
  | 'complete_kyc'
  | 'wait'
  | 'contact_support'
  | 'none';

/** Codes the client has to branch on by name, rather than by action alone. */
export const TRANSFI_ERROR_CODE = {
  PROFILE_DATA_INCOMPLETE: 'TRANSFI_PROFILE_DATA_INCOMPLETE',
  KYC_REQUIRED: 'TRANSFI_KYC_REQUIRED',
  QUOTES_LIMIT_ERROR: 'QUOTES_LIMIT_ERROR',
  /** The order breached the limits of the user's current TransFi KYC level. */
  STANDARD_KYC_REQUIRED: 'STANDARD_KYC_REQUIRED',
  ENHANCED_KYC_REQUIRED: 'ENHANCED_KYC_REQUIRED',
  /** Cash-out payout details failed the method's rules; see `fieldErrors`. */
  CASHOUT_INVALID_DETAILS: 'TRANSFI_CASHOUT_INVALID_DETAILS',
  /** A cash-out amount outside the USDC limits; carries them in `details`. */
  CASHOUT_AMOUNT_OUT_OF_LIMITS: 'TRANSFI_CASHOUT_AMOUNT_OUT_OF_LIMITS',
  /** TransFi doesn't serve the country the user's profile is opened under. */
  COUNTRY_NOT_ALLOWED: 'COUNTRY_NOT_ALLOWED',
  // --- Scan to Pay ---------------------------------------------------------
  /** Not a PIX, VietQR, QRIS or QR Ph code, or one for a currency that isn't open. */
  QR_PAY_UNSUPPORTED_CODE: 'TRANSFI_QR_PAY_UNSUPPORTED_CODE',
  /** TransFi couldn't read the code, or it has expired. */
  QR_PAY_INVALID_QR: 'INVALID_QR_DETAILS',
  /** No amount on a static code, or one that isn't a positive number. */
  QR_PAY_INVALID_AMOUNT: 'TRANSFI_QR_PAY_INVALID_AMOUNT',
  /** The decode or quote behind the request is gone or too old (410). */
  QR_PAY_QUOTE_EXPIRED: 'TRANSFI_QR_PAY_QUOTE_EXPIRED',
  /** Switched off, or nowhere to collect the USDC. */
  QR_PAY_TEMPORARILY_UNAVAILABLE: 'TRANSFI_QR_PAY_TEMPORARILY_UNAVAILABLE',
  /** The reported transaction moved no USDC from the user to the collection wallet. */
  QR_PAY_FUNDING_NOT_FOUND: 'TRANSFI_QR_PAY_FUNDING_NOT_FOUND',
  /** The reported transaction already funded a different payment. */
  QR_PAY_FUNDING_MISMATCH: 'TRANSFI_QR_PAY_FUNDING_MISMATCH',
  UNKNOWN: 'TRANSFI_UNKNOWN_ERROR',
} as const;

/**
 * A buy-crypto failure, in the shape the screens render.
 *
 * Carries `status` so it still satisfies `isHTTPError` — a 401 has to reach
 * withRefreshToken's refresh path rather than being shown as a purchase error.
 */
export class TransfiError extends Error {
  readonly name = 'TransfiError';

  constructor(
    readonly code: string,
    readonly action: TransfiErrorAction,
    message: string,
    readonly status: number,
    readonly details: {
      minLimit?: number;
      maxLimit?: number;
      fiatCurrency?: string;
      missing?: string[];
      transfiKycStatus?: string;
      /** Per-field problems with cash-out payout details, keyed by field key. */
      fieldErrors?: Record<string, string>;
    } = {},
  ) {
    super(message);
  }
}

const GENERIC_MESSAGE =
  'We couldn’t start this purchase. Nothing was charged — please try again later.';

/**
 * Headline for the error screen. The server's `message` explains what happened;
 * this is the two-or-three words above it, so it is keyed off the action rather
 * than duplicating the copy table. A handful of codes get their own line where
 * the generic one would be vaguer than the situation deserves.
 */
const TITLE_BY_CODE: Record<string, string> = {
  COUNTRY_NOT_SUPPORTED: 'Not available in your country',
  [TRANSFI_ERROR_CODE.COUNTRY_NOT_ALLOWED]: 'Not available in your country',
  NATIONALITY_NOT_SUPPORTED: 'Not available for your nationality',
  [TRANSFI_ERROR_CODE.PROFILE_DATA_INCOMPLETE]: 'A few details missing',
  MAXIMUM_LIMIT_BREACHED: 'Purchase limit reached',
  DECLINED_BY_BANK: 'Your bank declined this',
  [TRANSFI_ERROR_CODE.STANDARD_KYC_REQUIRED]: 'Upgrade your verification',
  [TRANSFI_ERROR_CODE.ENHANCED_KYC_REQUIRED]: 'Upgrade your verification',
  [TRANSFI_ERROR_CODE.QR_PAY_UNSUPPORTED_CODE]: 'This code isn’t supported yet',
  [TRANSFI_ERROR_CODE.QR_PAY_INVALID_QR]: 'We couldn’t read this code',
  [TRANSFI_ERROR_CODE.QR_PAY_INVALID_AMOUNT]: 'Enter an amount',
  [TRANSFI_ERROR_CODE.QR_PAY_QUOTE_EXPIRED]: 'Price expired',
  [TRANSFI_ERROR_CODE.QR_PAY_TEMPORARILY_UNAVAILABLE]: 'Scan to Pay is paused',
  [TRANSFI_ERROR_CODE.QR_PAY_FUNDING_NOT_FOUND]: 'We couldn’t find your transfer',
  [TRANSFI_ERROR_CODE.QR_PAY_FUNDING_MISMATCH]: 'Transfer already used',
};

const TITLE_BY_ACTION: Record<TransfiErrorAction, string> = {
  retry: 'Something went wrong',
  adjust_amount: 'Amount not accepted',
  change_payment_method: 'Payment method unavailable',
  complete_kyc: 'Finish verifying',
  wait: 'Still being reviewed',
  contact_support: 'We can’t complete this',
  none: 'Can’t buy crypto',
};

export const transfiErrorTitle = (error: TransfiError): string =>
  TITLE_BY_CODE[error.code] ?? TITLE_BY_ACTION[error.action];

/**
 * The KYC level an order refusal asks for, when it is a limit refusal: the user
 * has bought up to what their current TransFi level allows and needs the next
 * one. Only TransFi's own verification page can give them that — our identity
 * flow is already behind them, and re-running it just lands back on `ready`.
 */
export const kycUpgradeLevel = (error: TransfiError): TransfiKycLevel | undefined => {
  switch (error.code) {
    case TRANSFI_ERROR_CODE.STANDARD_KYC_REQUIRED:
      return 'standard';
    case TRANSFI_ERROR_CODE.ENHANCED_KYC_REQUIRED:
      return 'advanced';
    default:
      return undefined;
  }
};

const ACTIONS: readonly TransfiErrorAction[] = [
  'retry',
  'adjust_amount',
  'change_payment_method',
  'complete_kyc',
  'wait',
  'contact_support',
  'none',
];

const isAction = (value: unknown): value is TransfiErrorAction =>
  ACTIONS.includes(value as TransfiErrorAction);

/**
 * Read a failed fetch into a TransfiError.
 *
 * Falls back to the generic retry message for any body that isn't ours — a
 * gateway HTML page, an empty 502 — because the alternative the buy screen had
 * before was showing nothing at all.
 */
export const toTransfiError = async (response: Response): Promise<TransfiError> => {
  let body: Record<string, unknown> | undefined;
  try {
    body = (await response.json()) as Record<string, unknown>;
  } catch {
    body = undefined;
  }
  const code = typeof body?.code === 'string' ? body.code : TRANSFI_ERROR_CODE.UNKNOWN;
  const message = typeof body?.message === 'string' ? body.message : GENERIC_MESSAGE;
  // An unrecognised body is still worth retrying; a recognised one carries its
  // own verdict on that.
  const action = isAction(body?.action) ? body.action : 'retry';
  return new TransfiError(code, action, message, response.status, {
    minLimit: typeof body?.minLimit === 'number' ? body.minLimit : undefined,
    maxLimit: typeof body?.maxLimit === 'number' ? body.maxLimit : undefined,
    fiatCurrency: typeof body?.fiatCurrency === 'string' ? body.fiatCurrency : undefined,
    missing: Array.isArray(body?.missing)
      ? body.missing.filter((item): item is string => typeof item === 'string')
      : undefined,
    transfiKycStatus:
      typeof body?.transfiKycStatus === 'string' ? body.transfiKycStatus : undefined,
    fieldErrors: readFieldErrors(body?.fieldErrors),
  });
};

const readFieldErrors = (value: unknown): Record<string, string> | undefined => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const entries = Object.entries(value as Record<string, unknown>).filter(
    (entry): entry is [string, string] => typeof entry[1] === 'string',
  );
  return entries.length ? Object.fromEntries(entries) : undefined;
};

/**
 * Coerce anything thrown during the flow into something the error screen can
 * render — a dropped connection reaches the mutation as a bare TypeError, and
 * "Failed to fetch" is not an explanation.
 */
export const asTransfiError = (error: unknown): TransfiError => {
  if (error instanceof TransfiError) return error;
  return new TransfiError(TRANSFI_ERROR_CODE.UNKNOWN, 'retry', GENERIC_MESSAGE, 0);
};

/**
 * The screen for a user TransFi won't serve, shown before they start: the
 * status names the country their profile would be opened under
 * (`unsupportedCountry`). It has the same code, headline and lone "Go to home"
 * as the refusal the share would have ended in, but there is no "Nothing was
 * charged", since nothing was tried.
 */
export const unsupportedCountryError = (countryCode: string, isCashout: boolean): TransfiError => {
  const code = countryCode.toUpperCase();
  const country = COUNTRIES.find(entry => entry.code === code)?.name ?? 'your country';
  const product = isCashout ? 'Cashing out to local currency' : 'Buying crypto with local currency';
  return new TransfiError(
    TRANSFI_ERROR_CODE.COUNTRY_NOT_ALLOWED,
    'none',
    `${product} isn’t available in ${country} yet.`,
    0,
  );
};

// -----------------------------------------------------------------------------
// Scan to Pay copy the server can't supply: codes rejected on the phone before
// any request, and the generic line for a failure with no body of ours.
// -----------------------------------------------------------------------------

/** The rails Scan to Pay accepts, as the scanner and the error sheets name them. */
export const QR_PAY_RAILS_LINE = 'PIX, QRIS, VietQR and QR Ph';

/**
 * A code the phone already knows can't be paid — not EMVCo, or EMVCo for a
 * currency Scan to Pay doesn't serve — so nothing was asked of the server.
 */
export const qrPayUnsupportedCodeError = (): TransfiError =>
  new TransfiError(
    TRANSFI_ERROR_CODE.QR_PAY_UNSUPPORTED_CODE,
    'none',
    `Scan to Pay works with ${QR_PAY_RAILS_LINE} codes. Nothing was charged.`,
    0,
  );

/** Whether a decode failure is about the code itself, so scanning another is the fix. */
export const isQrPayCodeError = (error: TransfiError): boolean =>
  error.code === TRANSFI_ERROR_CODE.QR_PAY_UNSUPPORTED_CODE ||
  error.code === TRANSFI_ERROR_CODE.QR_PAY_INVALID_QR;

/** Profile fields a user can supply themselves; see TransfiProfileForm. */
export const FILLABLE_PROFILE_FIELDS = ['residential address', 'phone number'] as const;

/**
 * Whether the incomplete-profile error can be resolved by the user filling a
 * form. Name, date of birth and email come from the verified identity — asking
 * the user to retype those would only make the profile disagree with the
 * documents TransFi is about to be shown, so those go to support instead.
 */
export const canCompleteProfile = (error: TransfiError): boolean =>
  error.code === TRANSFI_ERROR_CODE.PROFILE_DATA_INCOMPLETE &&
  (error.details.missing?.length ?? 0) > 0 &&
  (error.details.missing ?? []).every(field =>
    (FILLABLE_PROFILE_FIELDS as readonly string[]).includes(field),
  );
