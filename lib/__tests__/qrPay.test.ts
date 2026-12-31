import { parseUnits } from 'viem';

import { USDC_STARGATE, USDT_STARGATE } from '@/constants/addresses';
import {
  checkPaymentInstructions,
  formatCoin,
  formatCountdown,
  formatLocalAmount,
  formatQrPayRate,
  heldCoins,
  isAlreadyFunded,
  isQrPaymentSettled,
  isQuotableLocalAmount,
  joinCoins,
  pickQrPaySource,
  qrPayCoins,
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
const BASE_USDT = '0xfde4C96c8593536E31F229EA8f37b2ADa2699bb2';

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
  tokenSymbol: 'USDC',
  balanceWei: usdc('20'),
};

const source = (chainId: number, symbol: string, balance?: string) => ({
  chainId,
  symbol,
  tokenAddress: (symbol === 'USDC' ? BASE_USDC : BASE_USDT) as `0x${string}`,
  balanceWei: balance === undefined ? undefined : usdc(balance),
});

describe('qrPayCoins', () => {
  const tokens = (chainId: number) =>
    chainId === BASE
      ? [
          { symbol: 'USDC', address: BASE_USDC.toLowerCase(), decimals: 6 },
          { symbol: 'USDT', address: BASE_USDT, decimals: 6 },
        ]
      : [
          { symbol: 'USDC', address: USDC_STARGATE, decimals: 6 },
          { symbol: 'USDT', address: USDT_STARGATE, decimals: 6 },
        ];

  it('takes the coins a chain lists, in its order, at the addresses this app knows', () => {
    expect(qrPayCoins({ chainId: BASE, tokenSymbol: 'USDC', tokens: tokens(BASE) })).toEqual([
      { chainId: BASE, symbol: 'USDC', tokenAddress: BASE_USDC },
      { chainId: BASE, symbol: 'USDT', tokenAddress: BASE_USDT },
    ]);
    expect(qrPayCoins({ chainId: FUSE, tokenSymbol: 'USDC', tokens: tokens(FUSE) })).toEqual([
      { chainId: FUSE, symbol: 'USDC', tokenAddress: USDC_STARGATE },
      { chainId: FUSE, symbol: 'USDT', tokenAddress: USDT_STARGATE },
    ]);
  });

  it('takes only USDC from a server that lists no coins', () => {
    expect(qrPayCoins({ chainId: BASE, tokenSymbol: 'USDC' })).toEqual([
      { chainId: BASE, symbol: 'USDC', tokenAddress: BASE_USDC },
    ]);
  });

  it('leaves out a coin it doesn’t know, or one listed at another address', () => {
    expect(
      qrPayCoins({
        chainId: BASE,
        tokenSymbol: 'USDC',
        tokens: [
          { symbol: 'DAI', address: '0x50c5725949A6F0c72E6C4a641F24049A917DB0Cb', decimals: 18 },
          { symbol: 'USDT', address: '0x0000000000000000000000000000000000000001', decimals: 6 },
          { symbol: 'USDC', address: BASE_USDC, decimals: 6 },
        ],
      }),
    ).toEqual([{ chainId: BASE, symbol: 'USDC', tokenAddress: BASE_USDC }]);
    expect(qrPayCoins({ chainId: 1, tokenSymbol: 'USDC' })).toEqual([]);
  });

  it('takes no name an object inherits for a coin', () => {
    const inherited = ['constructor', 'toString', '__proto__', 'hasOwnProperty'];
    expect(
      qrPayCoins({
        chainId: BASE,
        tokenSymbol: 'USDC',
        tokens: [
          ...inherited.map(symbol => ({ symbol, address: BASE_USDC, decimals: 6 })),
          { symbol: 'USDC', address: BASE_USDC, decimals: 6 },
        ],
      }),
    ).toEqual([{ chainId: BASE, symbol: 'USDC', tokenAddress: BASE_USDC }]);
    for (const symbol of inherited) {
      expect(qrPayCoins({ chainId: BASE, tokenSymbol: symbol })).toEqual([]);
    }
  });
});

describe('pickQrPaySource', () => {
  it('takes the first coin on the first chain, in the server’s order, that covers the amount', () => {
    const sources = [
      source(BASE, 'USDC', '5'),
      source(BASE, 'USDT', '8'),
      source(FUSE, 'USDC', '12'),
      source(FUSE, 'USDT', '30'),
    ];
    expect(pickQrPaySource(sources, usdc('4'))).toEqual({ status: 'covered', source: sources[0] });
    expect(pickQrPaySource(sources, usdc('7'))).toEqual({ status: 'covered', source: sources[1] });
    expect(pickQrPaySource(sources, usdc('10'))).toEqual({ status: 'covered', source: sources[2] });
    expect(pickQrPaySource(sources, usdc('20'))).toEqual({ status: 'covered', source: sources[3] });
  });

  it('never splits a payment: short when no single coin on one chain covers it', () => {
    const sources = [
      source(BASE, 'USDC', '6'),
      source(BASE, 'USDT', '3'),
      source(FUSE, 'USDC', '6'),
    ];
    // USDC on Base and on Fuse lack the same; Base comes first.
    expect(pickQrPaySource(sources, usdc('10'))).toEqual({
      status: 'short',
      closest: sources[0],
      shortfallWei: usdc('4'),
      totalWei: usdc('15'),
    });
  });

  it('says which coin on which chain lacks least', () => {
    const sources = [
      source(BASE, 'USDC', '6'),
      source(BASE, 'USDT', '3'),
      source(FUSE, 'USDT', '8'),
    ];
    expect(pickQrPaySource(sources, usdc('10'))).toEqual({
      status: 'short',
      closest: sources[2],
      shortfallWei: usdc('2'),
      totalWei: usdc('17'),
    });
  });

  it('names no coin when nothing is held: any one of them will do', () => {
    const sources = [source(BASE, 'USDC', '0'), source(BASE, 'USDT', '0')];
    const pick = pickQrPaySource(sources, usdc('10'));
    expect(pick).toEqual({ status: 'short', shortfallWei: usdc('10'), totalWei: 0n });
    expect(pick.status === 'short' && pick.closest).toBeUndefined();
  });

  it('waits for a balance still loading before passing over its coin', () => {
    expect(pickQrPaySource([source(BASE, 'USDC'), source(BASE, 'USDT', '50')], usdc('10'))).toEqual(
      { status: 'loading' },
    );
  });
});

describe('coin names', () => {
  it('names the coins the user holds, or every coin on offer when none', () => {
    expect(heldCoins([source(BASE, 'USDC', '0'), source(BASE, 'USDT', '2')])).toEqual(['USDT']);
    expect(heldCoins([source(BASE, 'USDC', '0'), source(BASE, 'USDT', '0')])).toEqual([
      'USDC',
      'USDT',
    ]);
  });

  it('joins them once each', () => {
    expect(joinCoins(['USDC', 'USDC'])).toBe('USDC');
    expect(joinCoins(['USDC', 'USDT', 'USDC'])).toBe('USDC and USDT');
    expect(joinCoins(['USDC', 'USDT'], 'or')).toBe('USDC or USDT');
    expect(joinCoins([])).toBe('USDC');
  });

  it('formats an amount in the coin it is sent in', () => {
    expect(formatCoin('3.12', 'USDT')).toBe('3.12 USDT');
    expect(formatCoin('3.5')).toBe('3.50 USDC');
    expect(formatCoin(undefined, 'USDT')).toBe('— USDT');
  });
});

describe('checkPaymentInstructions', () => {
  it('returns the amount to send when everything matches', () => {
    expect(checkPaymentInstructions(payment(), expected)).toBe(usdc('9.123456'));
  });

  it('takes a USDT payment when USDT was picked', () => {
    expect(
      checkPaymentInstructions(payment({ tokenSymbol: 'USDT', tokenAddress: BASE_USDT }), {
        ...expected,
        tokenAddress: BASE_USDT,
        tokenSymbol: 'USDT',
      }),
    ).toBe(usdc('9.123456'));
  });

  it('refuses a payment in another coin than the one picked', () => {
    expect(() =>
      checkPaymentInstructions(payment({ tokenSymbol: 'USDC', tokenAddress: BASE_USDC }), {
        ...expected,
        tokenAddress: BASE_USDT,
        tokenSymbol: 'USDT',
      }),
    ).toThrow('This payment asked for a token other than USDT. Nothing was sent.');
    // Same address, but the server says it's another coin.
    expect(() => checkPaymentInstructions(payment({ tokenSymbol: 'USDT' }), expected)).toThrow(
      'This payment asked for a token other than USDC. Nothing was sent.',
    );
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
    expect(() =>
      checkPaymentInstructions(payment({ tokenSymbol: 'USDT', tokenAddress: BASE_USDT }), {
        ...expected,
        tokenAddress: BASE_USDT,
        tokenSymbol: 'USDT',
        balanceWei: usdc('9'),
      }),
    ).toThrow('You no longer have enough USDT for this. Nothing was sent.');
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
    expect(formatQrPayRate({ localAmount: '50000', usdcAmount: '3.125' }, 'IDR', 'USDT')).toMatch(
      /^1 USDT ≈ /,
    );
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

  it('keeps polling an expired payment the backend holds a transfer for', () => {
    expect(isQrPaymentSettled(payment({ phase: 'expired' }))).toBe(true);
    expect(isQrPaymentSettled(payment({ phase: 'expired', fundingTxHash: '0xabc' }))).toBe(false);
    expect(isQrPaymentSettled(payment({ phase: 'paid', fundingTxHash: '0xabc' }))).toBe(true);
    expect(isQrPaymentSettled(payment({ phase: 'refunded', fundingTxHash: '0xabc' }))).toBe(true);
    expect(isQrPaymentSettled(payment({ phase: 'refunding', fundingTxHash: '0xabc' }))).toBe(false);
    expect(isQrPaymentSettled(undefined)).toBe(false);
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

  it('takes the coins a chain lists', () => {
    const withTokens = {
      ...config,
      chains: [
        {
          chainId: 8453,
          tokenSymbol: 'USDC',
          tokens: [
            { symbol: 'USDC', address: BASE_USDC, decimals: 6 },
            { symbol: 'USDT', address: BASE_USDT, decimals: 6 },
          ],
        },
      ],
    };
    expect(readQrPayConfig(withTokens)).toEqual(withTokens);
  });

  it.each([
    ['an empty body', {}],
    ['no currencies', { ...config, currencies: null }],
    ['no chains', { ...config, chains: undefined }],
    ['a currency without its rail', { ...config, currencies: [{ currency: 'BRL' }] }],
    ['a chain without its id', { ...config, chains: [{ tokenSymbol: 'USDC' }] }],
    [
      'a coin without its address',
      { ...config, chains: [{ chainId: 8453, tokenSymbol: 'USDC', tokens: [{ symbol: 'USDT' }] }] },
    ],
    [
      'coins that are not a list',
      { ...config, chains: [{ chainId: 8453, tokenSymbol: 'USDC', tokens: {} }] },
    ],
    ['no quote lifetime', { ...config, quoteTtlSeconds: '60' }],
    ['nothing at all', undefined],
  ])('refuses %s', (_, body) => {
    expect(readQrPayConfig(body)).toBeUndefined();
  });
});
