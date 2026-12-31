/**
 * Reading the merchant QR codes Scan to Pay accepts (PIX, VietQR, QRIS, QR Ph).
 *
 * All four are EMVCo merchant-presented codes: a flat run of tag-length-value
 * fields, two digits of tag, two digits of length, then the value. Only the
 * top-level tags are read. The rail's own account templates (26–51) go to the
 * backend inside the code and are never interpreted here.
 *
 * This is the phone's first pass, the same one the backend makes
 * (transfi-qr-pay-emvco.util.ts): enough to route a merchant code into Scan to
 * Pay rather than reject it as a wrong address, and to say "not supported"
 * without a request when the currency is one no rail serves. The backend and
 * TransFi still decide whether a code is payable.
 *
 * EMV QRCPS Merchant-Presented Mode v1.1, §4–5.
 */

export interface EmvcoQrFields {
  /** Tag 01: `11` static (the payer enters the amount), `12` dynamic (fixed). */
  pointOfInitiation?: string;
  /** Tag 53: ISO 4217 numeric currency. */
  currencyNumeric?: string;
  /** Tag 54: the amount the merchant set, in major units ("12.50"). */
  amount?: string;
  /** Tag 58: ISO 3166-1 alpha-2 country of the merchant. */
  countryCode?: string;
  /** Tag 59. */
  merchantName?: string;
  /** Tag 60. */
  merchantCity?: string;
  /** Tag 63 matches a CRC-16/CCITT-FALSE over the code. */
  crcValid: boolean;
}

/** Every EMVCo code starts with tag 00 (payload format indicator) set to `01`. */
export const EMVCO_PAYLOAD_PREFIX = '000201';

/** The QR payout currencies TransFi supports, by ISO 4217 numeric code. */
export const QR_PAY_CURRENCY_BY_NUMERIC: Readonly<Record<string, string>> = {
  '986': 'BRL',
  '704': 'VND',
  '360': 'IDR',
  '608': 'PHP',
};

/** The same currencies by the merchant's country (tag 58), for codes without tag 53. */
export const QR_PAY_CURRENCY_BY_COUNTRY: Readonly<Record<string, string>> = {
  BR: 'BRL',
  VN: 'VND',
  ID: 'IDR',
  PH: 'PHP',
};

/** What each currency's QR rail is called. */
export const QR_PAY_RAIL_NAMES: Readonly<Record<string, string>> = {
  BRL: 'PIX',
  VND: 'VietQR',
  IDR: 'QRIS',
  PHP: 'QR Ph',
};

/** TransFi's sandbox codes (`POST /v3/simulation/qr-code`): not EMVCo, no currency of their own. */
export const SANDBOX_QR_PREFIX = 'sandbox_qr_';

/**
 * Parse an EMVCo merchant-presented code. Undefined for anything that is not
 * one: a URL, a wallet address, a sandbox code, or a code whose fields don't
 * add up to its length.
 */
export function parseEmvcoQr(raw: string): EmvcoQrFields | undefined {
  const code = raw.trim();
  if (!code.startsWith(EMVCO_PAYLOAD_PREFIX)) return undefined;

  const tags = new Map<string, string>();
  let crcOffset: number | undefined;
  let i = 0;
  while (i < code.length) {
    const tag = code.slice(i, i + 2);
    const lengthText = code.slice(i + 2, i + 4);
    if (!/^\d{2}$/.test(tag) || !/^\d{2}$/.test(lengthText)) return undefined;
    const length = Number(lengthText);
    const value = code.slice(i + 4, i + 4 + length);
    if (value.length !== length) return undefined;
    if (tag === '63') crcOffset = i;
    // The first occurrence wins, as on the backend.
    if (!tags.has(tag)) tags.set(tag, value);
    i += 4 + length;
  }

  const crc = tags.get('63');
  const crcValid =
    crcOffset !== undefined &&
    crc !== undefined &&
    crc.length === 4 &&
    crc16CcittFalse(code.slice(0, crcOffset + 4)) === crc.toUpperCase();

  return {
    pointOfInitiation: tags.get('01'),
    currencyNumeric: tags.get('53'),
    amount: tags.get('54'),
    countryCode: tags.get('58')?.toUpperCase(),
    merchantName: tags.get('59'),
    merchantCity: tags.get('60'),
    crcValid,
  };
}

/**
 * The payout currency a code belongs to: tag 53 when the code has one, else
 * the merchant's country. Undefined when that doesn't point at a QR rail, so a
 * code that names another currency (USD from a Brazilian merchant) is refused
 * rather than paid in the country's.
 */
export function qrPayCurrencyFor(fields: EmvcoQrFields): string | undefined {
  // Present but empty ("5300") names no currency we know: refused, not
  // replaced by the country's.
  if (fields.currencyNumeric !== undefined) {
    return QR_PAY_CURRENCY_BY_NUMERIC[fields.currencyNumeric];
  }
  return fields.countryCode ? QR_PAY_CURRENCY_BY_COUNTRY[fields.countryCode] : undefined;
}

/**
 * CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF), as EMVCo tag 63 carries it:
 * four uppercase hex digits over everything up to and including "6304". Over
 * the UTF-8 bytes, like the backend's, so a merchant name with accents checks
 * the same on both sides.
 */
export function crc16CcittFalse(input: string): string {
  let crc = 0xffff;
  for (const byte of utf8Bytes(input)) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** UTF-8 bytes without Buffer (not on React Native) or TextEncoder (not on every Hermes). */
function utf8Bytes(input: string): number[] {
  const bytes: number[] = [];
  for (const char of input) {
    const point = char.codePointAt(0) ?? 0;
    if (point < 0x80) bytes.push(point);
    else if (point < 0x800) bytes.push(0xc0 | (point >> 6), 0x80 | (point & 0x3f));
    else if (point < 0x10000) {
      bytes.push(0xe0 | (point >> 12), 0x80 | ((point >> 6) & 0x3f), 0x80 | (point & 0x3f));
    } else {
      bytes.push(
        0xf0 | (point >> 18),
        0x80 | ((point >> 12) & 0x3f),
        0x80 | ((point >> 6) & 0x3f),
        0x80 | (point & 0x3f),
      );
    }
  }
  return bytes;
}
