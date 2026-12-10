import { crc16CcittFalse, parseEmvcoQr, qrPayCurrencyFor } from '@/lib/qr/emvco';
import { detectQRType, isTypeAllowedForMode, parseMerchantPayment } from '@/lib/qr/patterns';
import { QRCodeType } from '@/lib/qr/types';

/** Banco Central do Brasil's own example of a static PIX code. */
const BCB_PIX_EXAMPLE =
  '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D';

const tlv = (tag: string, value: string) =>
  `${tag}${String(value.length).padStart(2, '0')}${value}`;

/** A merchant code from fields, with a correct tag 63. */
const buildCode = (fields: [string, string][]): string => {
  const body = fields.map(([tag, value]) => tlv(tag, value)).join('') + '6304';
  return body + crc16CcittFalse(body);
};

describe('crc16CcittFalse', () => {
  it('matches the standard check value', () => {
    expect(crc16CcittFalse('123456789')).toBe('29B1');
  });
});

describe('parseEmvcoQr', () => {
  it('reads the BCB PIX example and accepts its CRC', () => {
    const fields = parseEmvcoQr(BCB_PIX_EXAMPLE);
    expect(fields).toEqual(
      expect.objectContaining({
        currencyNumeric: '986',
        countryCode: 'BR',
        merchantName: 'Fulano de Tal',
        merchantCity: 'BRASILIA',
        crcValid: true,
      }),
    );
    expect(qrPayCurrencyFor(fields!)).toBe('BRL');
  });

  it('flags a code whose CRC does not match', () => {
    const tampered = BCB_PIX_EXAMPLE.replace('Fulano de Tal', 'Fulano de Tel');
    expect(parseEmvcoQr(tampered)?.crcValid).toBe(false);
  });

  it('refuses anything that is not a well-formed EMVCo payload', () => {
    expect(parseEmvcoQr('0x52908400098527886E0F7030069857D2E4169EE7')).toBeUndefined();
    expect(parseEmvcoQr('000201010')).toBeUndefined();
    // Tag 54 claims 99 characters the code doesn't have.
    expect(parseEmvcoQr('0002015499')).toBeUndefined();
  });

  it('falls back to the merchant country when tag 53 is missing', () => {
    const code = buildCode([
      ['00', '01'],
      ['01', '11'],
      ['26', '0011ID.CO.QRIS'],
      ['58', 'ID'],
      ['59', 'Warung Bu Sri'],
    ]);
    const fields = parseEmvcoQr(code)!;
    expect(fields.crcValid).toBe(true);
    expect(qrPayCurrencyFor(fields)).toBe('IDR');
  });

  it('knows no rail for other currencies', () => {
    const code = buildCode([
      ['00', '01'],
      ['53', '840'],
      ['58', 'US'],
    ]);
    expect(qrPayCurrencyFor(parseEmvcoQr(code)!)).toBeUndefined();
  });

  it('does not swap a named currency for the merchant country’s', () => {
    const code = buildCode([
      ['00', '01'],
      ['53', '840'],
      ['58', 'BR'],
    ]);
    expect(qrPayCurrencyFor(parseEmvcoQr(code)!)).toBeUndefined();
  });

  it('does not read an empty currency tag as no currency', () => {
    const code = buildCode([
      ['00', '01'],
      ['53', ''],
      ['58', 'BR'],
    ]);
    const fields = parseEmvcoQr(code)!;
    expect(fields.currencyNumeric).toBe('');
    expect(qrPayCurrencyFor(fields)).toBeUndefined();
  });

  it('falls back to the merchant country when the code names no currency', () => {
    const code = buildCode([
      ['00', '01'],
      ['58', 'BR'],
    ]);
    expect(qrPayCurrencyFor(parseEmvcoQr(code)!)).toBe('BRL');
  });
});

describe('merchant codes in the scanner', () => {
  it('detects EMVCo and sandbox codes as merchant payments', () => {
    expect(detectQRType(BCB_PIX_EXAMPLE)).toBe(QRCodeType.MERCHANT_PAYMENT);
    expect(detectQRType('sandbox_qr_abc123')).toBe(QRCodeType.MERCHANT_PAYMENT);
  });

  it('still reads wallet addresses as addresses', () => {
    expect(detectQRType('0x52908400098527886E0F7030069857D2E4169EE7')).toBe(
      QRCodeType.ETHEREUM_ADDRESS,
    );
  });

  it('lets only the merchant scanner accept merchant codes', () => {
    expect(isTypeAllowedForMode(QRCodeType.MERCHANT_PAYMENT, 'merchant')).toBe(true);
    expect(isTypeAllowedForMode(QRCodeType.MERCHANT_PAYMENT, 'send')).toBe(false);
    expect(isTypeAllowedForMode(QRCodeType.MERCHANT_PAYMENT, 'all')).toBe(false);
    expect(isTypeAllowedForMode(QRCodeType.ETHEREUM_ADDRESS, 'merchant')).toBe(false);
  });

  it('reads a static PIX code', () => {
    expect(parseMerchantPayment(BCB_PIX_EXAMPLE)).toEqual(
      expect.objectContaining({
        format: 'emvco',
        currency: 'BRL',
        rail: 'PIX',
        merchantName: 'Fulano de Tal',
        isDynamic: false,
      }),
    );
  });

  it('reads a dynamic VietQR code with its amount', () => {
    const code = buildCode([
      ['00', '01'],
      ['01', '12'],
      ['38', '0010A000000727'],
      ['53', '704'],
      ['54', '150000'],
      ['58', 'VN'],
      ['59', 'PHO HANOI'],
    ]);
    expect(parseMerchantPayment(code)).toEqual(
      expect.objectContaining({
        currency: 'VND',
        rail: 'VietQR',
        amount: '150000',
        isDynamic: true,
      }),
    );
  });

  it('reads a sandbox code with no currency of its own', () => {
    const parsed = parseMerchantPayment('  sandbox_qr_abc123 ');
    expect(parsed).toEqual(
      expect.objectContaining({ format: 'sandbox', raw: 'sandbox_qr_abc123' }),
    );
    expect(parsed.currency).toBeUndefined();
  });
});
