import { parseUnits } from 'viem';

import {
  checkPaymentInstructions,
  formatCountdown,
  formatLocalAmount,
  formatQrPayRate,
  isAlreadyFunded,
  isQuotableLocalAmount,
  pickQrPayChain,
  QrPayInstructionsError,
  qrPayOutcome,
  quoteSecondsLeft,
  readQrPayConfig,
  sanitizeLocalAmountInput,
  toUsdcWei,
} from '@/lib/qrPay';

import type { QrPayPayment } from '@/lib/types';

const usdc = (amount: string) => parseUnits(amount, 6);

const BASE = 8453;
const FUSE = 122;
const BASE_USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';

const payment = (overrides: Partial<QrPayPayment> = {}): QrPayPayment => ({
  paymentId: '6750a1b2c3d4e5f6a7b8c9d0',
  phase: 'awaiting_funds',
  currency: 'BRL',
  localAmount: '50.00',
  usdcAmount: '9.123456',
  chainId: BASE,
  tokenAddress: BASE_USDC,
  collectAddress: '0x52908400098527886E0F7030069857D2E4169EE7',
  fundingDeadline: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
  createdAt: new Date().toISOString(),
  ...overrides,
});

const expected = {
  chainId: BASE,
  usdcAmount: '9.123456',
  tokenAddress: BASE_USDC.toLowerCase(),
  balanceWei: usdc('20'),
};

describe('pickQrPayChain', () => {
  it('takes the first chain, in the server’s order, that covers the amount', () => {
    const chains = [
      { chainId: BASE, balanceWei: usdc('5') },
      { chainId: FUSE, balanceWei: usdc('12') },
    ];
    expect(pickQrPayChain(chains, usdc('10'))).toEqual({ status: 'covered', chainId: FUSE });
    expect(pickQrPayChain(chains, usdc('4'))).toEqual({ status: 'covered', chainId: BASE });
  });

  it('never splits a payment: short when no single chain covers it', () => {
    const chains = [
      { chainId: BASE, balanceWei: usdc('6') },
      { chainId: FUSE, balanceWei: usdc('6') },
    ];
    expect(pickQrPayChain(chains, usdc('10'))).toEqual({
      status: 'short',
      shortfallWei: usdc('4'),
      totalWei: usdc('12'),
    });
  });

  it('waits for a balance still loading before passing over its chain', () => {
    expect(
      pickQrPayChain([{ chainId: BASE }, { chainId: FUSE, balanceWei: usdc('50') }], usdc('10')),
    ).toEqual({ status: 'loading' });
  });
});

describe('checkPaymentInstructions', () => {
  it('returns the amount to send when everything matches', () => {
    expect(checkPaymentInstructions(payment(), expected)).toBe(usdc('9.123456'));
  });

  it.each([
    ['another chain', { chainId: FUSE }],
    ['another token', { tokenAddress: '0x0000000000000000000000000000000000000001' }],
    ['a malformed address', { collectAddress: '0x1234' }],
    ['a different amount', { usdcAmount: '9.123457' }],
    ['a passed deadline', { fundingDeadline: new Date(Date.now() - 1000).toISOString() }],
    ['no deadline', { fundingDeadline: '' }],
    ['an unreadable deadline', { fundingDeadline: 'soon' }],
  ])('refuses a payment with %s', (_, overrides) => {
    expect(() => checkPaymentInstructions(payment(overrides), expected)).toThrow(
      QrPayInstructionsError,
    );
  });

  it('refuses when the balance no longer covers it', () => {
    expect(() =>
      checkPaymentInstructions(payment(), { ...expected, balanceWei: usdc('9') }),
    ).toThrow('You no longer have enough USDC for this. Nothing was sent.');
  });
});

describe('toUsdcWei', () => {
  it('rounds up past six decimals, never down', () => {
    expect(toUsdcWei('1.0000001')).toBe(1_000_001n);
    expect(toUsdcWei('1.0000000')).toBe(1_000_000n);
    expect(toUsdcWei('abc')).toBeUndefined();
    expect(toUsdcWei(undefined)).toBeUndefined();
  });
});

describe('local amounts', () => {
  it('keeps whole units for IDR and VND', () => {
    expect(sanitizeLocalAmountInput('50.000', 'IDR')).toBe('50000');
    expect(sanitizeLocalAmountInput('0012', 'VND')).toBe('12');
  });

  it('takes a comma as the decimal separator and at most two decimals', () => {
    expect(sanitizeLocalAmountInput('12,505', 'BRL')).toBe('12.50');
    expect(sanitizeLocalAmountInput('.5', 'PHP')).toBe('0.5');
    expect(sanitizeLocalAmountInput('R$ 7', 'BRL')).toBe('7');
  });

  it('quotes only positive numbers', () => {
    expect(isQuotableLocalAmount('10')).toBe(true);
    expect(isQuotableLocalAmount('0')).toBe(false);
    expect(isQuotableLocalAmount('1.')).toBe(false);
    expect(isQuotableLocalAmount('')).toBe(false);
  });

  it('formats amounts as the merchant’s till does', () => {
    expect(formatLocalAmount('50000', 'IDR')).toMatch(/^Rp\s?50\.000$/);
    expect(formatLocalAmount('12.5', 'BRL')).toMatch(/^R\$\s?12,50$/);
  });

  it('shows the rate as local currency per USDC', () => {
    expect(formatQrPayRate({ localAmount: '50000', usdcAmount: '3.125' }, 'IDR')).toBe(
      '1 USDC ≈ 16,000 IDR',
    );
    expect(formatQrPayRate({ localAmount: '0', usdcAmount: '1' }, 'IDR')).toBe('Not available');
  });
});

describe('payment phases', () => {
  it('reads every unpaid phase as paying while USDC is out', () => {
    expect(qrPayOutcome('awaiting_funds', true)).toBe('paying');
    expect(qrPayOutcome('funded', true)).toBe('paying');
    expect(qrPayOutcome('paying', true)).toBe('paying');
    expect(qrPayOutcome('paid', true)).toBe('paid');
    expect(qrPayOutcome('refunding', true)).toBe('refunding');
  });

  it('treats an expired payment as paying only when USDC was sent for it', () => {
    expect(qrPayOutcome('expired', true)).toBe('paying');
    expect(qrPayOutcome('expired', false)).toBe('expired');
  });

  it('never funds a payment twice', () => {
    expect(isAlreadyFunded(payment())).toBe(false);
    expect(isAlreadyFunded(payment({ fundingTxHash: '0xabc' }))).toBe(true);
    expect(isAlreadyFunded(payment({ phase: 'funded' }))).toBe(true);
    expect(isAlreadyFunded(payment({ phase: 'expired' }))).toBe(false);
  });
});

describe('quote countdown', () => {
  it('counts whole seconds down to zero', () => {
    const now = Date.parse('2026-12-10T12:00:00Z');
    expect(quoteSecondsLeft('2026-12-10T12:00:42.300Z', now)).toBe(43);
    expect(quoteSecondsLeft('2026-12-10T11:59:00Z', now)).toBe(0);
    expect(quoteSecondsLeft(undefined, now)).toBe(0);
    expect(formatCountdown(42)).toBe('0:42');
    expect(formatCountdown(65)).toBe('1:05');
  });
});

describe('readQrPayConfig', () => {
  const config = {
    currencies: [{ currency: 'BRL', rail: 'PIX', country: 'Brazil' }],
    chains: [{ chainId: 8453, tokenSymbol: 'USDC' }],
    quoteTtlSeconds: 60,
  };

  it('takes a complete config', () => {
    expect(readQrPayConfig(config)).toEqual(config);
  });

  it.each([
    ['an empty body', {}],
    ['no currencies', { ...config, currencies: null }],
    ['no chains', { ...config, chains: undefined }],
    ['a currency without its rail', { ...config, currencies: [{ currency: 'BRL' }] }],
    ['a chain without its id', { ...config, chains: [{ tokenSymbol: 'USDC' }] }],
    ['no quote lifetime', { ...config, quoteTtlSeconds: '60' }],
    ['nothing at all', undefined],
  ])('refuses %s', (_, body) => {
    expect(readQrPayConfig(body)).toBeUndefined();
  });
});
