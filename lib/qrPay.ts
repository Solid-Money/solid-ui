/**
 * Scan to Pay helpers with no React in them: money formatting in the
 * merchant's currency, which coin on which chain pays, and the checks made on
 * a payment's instructions before anything is signed.
 */

import { isAddress, parseUnits } from 'viem';

import { USDC_STARGATE, USDT_STARGATE } from '@/constants/addresses';
import { UserCopyError } from '@/lib/errors/UserCopyError';
import { QR_PAY_RAIL_NAMES } from '@/lib/qr/emvco';

import type { QrPayConfig, QrPayPayment, QrPayPhase, QrPayQuote } from '@/lib/types';

/**
 * Every coin Scan to Pay sends has 6 decimals: USDC, and USDT on Base and
 * Fuse. Amounts are dollars, paid 1:1 in either.
 */
export const USDC_DECIMALS = 6;

const BASE_CHAIN_ID = 8453;
const FUSE_CHAIN_ID = 122;

/**
 * The coins this app will send for Scan to Pay, per chain, by symbol. The
 * server's config says which of them are open and in what order; an address
 * the server gives that isn't the one here is never sent to.
 */
const QR_PAY_KNOWN_COINS: Readonly<Record<number, Readonly<Record<string, `0x${string}`>>>> = {
  [BASE_CHAIN_ID]: {
    USDC: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
    // Bridged Tether USD: Base has no USDT Tether issues itself.
    USDT: '0xfde4C96c8593536E31F229EA8f37b2ADa2699bb2',
  },
  [FUSE_CHAIN_ID]: {
    USDC: USDC_STARGATE,
    USDT: USDT_STARGATE,
  },
};

/** A coin a payment can be sent in, on one chain. */
export interface QrPayCoin {
  chainId: number;
  symbol: string;
  tokenAddress: `0x${string}`;
}

/**
 * The coins a config chain takes that this app knows, in the server's order:
 * its `tokens`, or just `tokenSymbol` from a server that lists one. A coin
 * whose address differs from ours is left out.
 */
export const qrPayCoins = (chain: QrPayConfig['chains'][number]): QrPayCoin[] => {
  const known = QR_PAY_KNOWN_COINS[chain.chainId] ?? {};
  const offered = chain.tokens?.length
    ? chain.tokens
    : [{ symbol: chain.tokenSymbol, address: undefined }];
  const coins: QrPayCoin[] = [];
  for (const { symbol, address } of offered) {
    // Own keys only: a symbol such as "constructor" is unknown, not inherited.
    const ours = Object.prototype.hasOwnProperty.call(known, symbol) ? known[symbol] : undefined;
    if (!ours || coins.some(coin => coin.symbol === symbol)) continue;
    if (address !== undefined && address.toLowerCase() !== ours.toLowerCase()) continue;
    coins.push({ chainId: chain.chainId, symbol, tokenAddress: ours });
  }
  return coins;
};

/** "USDC", "USDC and USDT": the coins named once each, in order. */
export const joinCoins = (symbols: string[], conjunction: 'and' | 'or' = 'and'): string => {
  const unique = symbols.filter((symbol, index) => symbols.indexOf(symbol) === index);
  if (unique.length <= 1) return unique[0] ?? 'USDC';
  return `${unique.slice(0, -1).join(', ')} ${conjunction} ${unique[unique.length - 1]}`;
};

/**
 * Phases nothing further happens to (the backend's TERMINAL_QR_PAY_PHASES).
 * Expired is not one: a transfer that lands late still funds the payment.
 */
export const TERMINAL_QR_PAY_PHASES: readonly QrPayPhase[] = ['paid', 'refunded'];

export const isTerminalQrPayPhase = (phase: QrPayPhase | undefined): boolean =>
  phase !== undefined && TERMINAL_QR_PAY_PHASES.includes(phase);

/**
 * Whether the payment has stopped moving, so polling it can stop: paid,
 * refunded, or expired with no transfer reported. An expired payment the
 * backend holds a transfer for is still paid out, or given back, once the
 * transfer confirms.
 */
export const isQrPaymentSettled = (
  payment: Pick<QrPayPayment, 'phase' | 'fundingTxHash'> | undefined,
): boolean =>
  payment !== undefined &&
  (isTerminalQrPayPhase(payment.phase) || (payment.phase === 'expired' && !payment.fundingTxHash));

/** How a payment's phase reads on the status screen. */
export type QrPayOutcome = 'paying' | 'paid' | 'refunding' | 'refunded' | 'expired';

/**
 * awaiting_funds, funded and paying are all "Paying…" to the user: the coins
 * have left, and the merchant isn't paid yet. An expired payment we sent coins
 * for is still "Paying…": the backend accepts a late transfer and pays it out
 * or gives it back.
 */
export const qrPayOutcome = (phase: QrPayPhase, sentFunding: boolean): QrPayOutcome => {
  switch (phase) {
    case 'paid':
    case 'refunding':
    case 'refunded':
      return phase;
    case 'expired':
      return sentFunding ? 'paying' : 'expired';
    default:
      return 'paying';
  }
};

/** Currencies with no minor unit in practice: amounts are typed and shown whole. */
const WHOLE_UNIT_CURRENCIES = new Set(['IDR', 'VND']);

/** The locale a currency's merchants and cashiers read amounts in. */
const CURRENCY_LOCALES: Readonly<Record<string, string>> = {
  BRL: 'pt-BR',
  IDR: 'id-ID',
  VND: 'vi-VN',
  PHP: 'en-PH',
};

/** How many decimals a local amount may carry. */
export const localAmountDecimals = (currency: string): number =>
  WHOLE_UNIT_CURRENCIES.has(currency.toUpperCase()) ? 0 : 2;

/**
 * A local amount as the merchant's till shows it: "Rp 50.000", "R$ 12,50".
 * Falls back to "50000 IDR" where the runtime has no data for the locale.
 */
export const formatLocalAmount = (
  amount: string | number | undefined,
  currency: string,
): string => {
  const value = typeof amount === 'string' ? Number(amount) : amount;
  if (value == null || !Number.isFinite(value)) return `— ${currency}`;
  const code = currency.toUpperCase();
  const decimals = localAmountDecimals(code);
  try {
    return new Intl.NumberFormat(CURRENCY_LOCALES[code] ?? undefined, {
      style: 'currency',
      currency: code,
      minimumFractionDigits: decimals === 0 ? 0 : Number.isInteger(value) ? 0 : 2,
      maximumFractionDigits: decimals,
    })
      .format(value)
      .replace(/ /g, ' ');
  } catch {
    return `${value} ${code}`;
  }
};

/** A coin amount to the cent, as the review shows it: "3.12 USDC", "3.12 USDT". */
export const formatCoin = (amount: string | number | undefined, symbol = 'USDC'): string => {
  const value = typeof amount === 'string' ? Number(amount) : amount;
  if (value == null || !Number.isFinite(value)) return `— ${symbol}`;
  return `${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: USDC_DECIMALS,
  }).format(value)} ${symbol}`;
};

/**
 * "1 USDC ≈ 16,025 IDR", from the quote's own amounts: what the merchant gets
 * for what the user sends, so fees are in it. TransFi's `exchangeRate` is not
 * used: its direction isn't stated, and the amounts are not ambiguous.
 */
export const formatQrPayRate = (
  quote: Pick<QrPayQuote, 'localAmount' | 'usdcAmount'>,
  currency: string,
  symbol = 'USDC',
): string => {
  const usdc = Number(quote.usdcAmount);
  const local = Number(quote.localAmount);
  if (!(usdc > 0) || !(local > 0)) return 'Not available';
  const rate = local / usdc;
  const digits = rate >= 100 ? 0 : rate >= 1 ? 2 : 4;
  return `1 ${symbol} ≈ ${new Intl.NumberFormat('en-US', { maximumFractionDigits: digits }).format(rate)} ${currency}`;
};

/** The rail's name for a currency, "PIX" for BRL; the currency itself when unknown. */
export const railFor = (currency: string, rail?: string): string =>
  rail || QR_PAY_RAIL_NAMES[currency.toUpperCase()] || currency;

/**
 * Clean what was typed into a local amount: digits and, where the currency
 * has cents, one decimal separator (a comma counts, as tills write it) and at
 * most two decimals.
 */
export const sanitizeLocalAmountInput = (text: string, currency: string): string => {
  const decimals = localAmountDecimals(currency);
  if (decimals === 0) return text.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  const normalized = text.replace(/,/g, '.').replace(/[^0-9.]/g, '');
  const [whole, ...rest] = normalized.split('.');
  const wholeClean = whole.replace(/^0+(?=\d)/, '');
  if (!rest.length) return wholeClean;
  return `${wholeClean || '0'}.${rest.join('').slice(0, decimals)}`;
};

/** A typed local amount worth quoting: a positive number, not "0." or "". */
export const isQuotableLocalAmount = (amount: string): boolean =>
  /^\d+(\.\d+)?$/.test(amount) && Number(amount) > 0;

/** A dollar amount in USDC or USDT token units, or undefined if it isn't one. */
export const toUsdcWei = (amount: string | undefined): bigint | undefined => {
  if (!amount || !/^\d+(\.\d+)?$/.test(amount.trim())) return undefined;
  const [whole, fraction = ''] = amount.trim().split('.');
  // Past the coins' precision is rounded up: sending a fraction less is an underpayment.
  const truncated = parseUnits(
    `${whole}.${fraction.slice(0, USDC_DECIMALS) || '0'}`,
    USDC_DECIMALS,
  );
  return /[1-9]/.test(fraction.slice(USDC_DECIMALS)) ? truncated + 1n : truncated;
};

/** The user's balance of one coin on one chain a payment can leave from. */
export interface QrPaySource extends QrPayCoin {
  /** In token units; undefined while it is loading. */
  balanceWei?: bigint;
}

export type SourcePick =
  | { status: 'loading' }
  | { status: 'covered'; source: QrPaySource }
  /**
   * No single coin on one chain holds enough. `closest` is the one that lacks
   * least (the first with the largest balance; none when nothing is held),
   * `shortfallWei` what it lacks, and `totalWei` the user's balance across all
   * of them.
   */
  | { status: 'short'; closest?: QrPaySource; shortfallWei: bigint; totalWei: bigint };

/**
 * The coin and chain the payment leaves from: the first, in the server's order
 * of chains and each chain's order of coins (USDC before USDT), whose balance
 * covers the whole amount. A payment is never split across coins or chains,
 * or bridged — nobody waits minutes at a till — so when none covers it alone
 * the user is told how much more they need.
 */
export const pickQrPaySource = (sources: QrPaySource[], amountWei: bigint): SourcePick => {
  if (!sources.length) return { status: 'short', shortfallWei: amountWei, totalWei: 0n };
  for (const source of sources) {
    if (source.balanceWei === undefined) return { status: 'loading' };
    if (source.balanceWei >= amountWei) return { status: 'covered', source };
  }
  let closest: QrPaySource | undefined;
  for (const source of sources) {
    if ((source.balanceWei ?? 0n) > (closest?.balanceWei ?? 0n)) closest = source;
  }
  const totalWei = sources.reduce((sum, source) => sum + (source.balanceWei ?? 0n), 0n);
  return {
    status: 'short',
    closest,
    shortfallWei: amountWei - (closest?.balanceWei ?? 0n),
    totalWei,
  };
};

/** The coins the user holds any of, in order; every coin on offer when none. */
export const heldCoins = (sources: QrPaySource[]): string[] => {
  const held = sources.filter(source => (source.balanceWei ?? 0n) > 0n);
  return (held.length ? held : sources).map(source => source.symbol);
};

/** Raised by {@link checkPaymentInstructions}: why nothing will be sent. Its message is user copy. */
export class QrPayInstructionsError extends UserCopyError {}

/** Whether the payment has already been paid for, so it must not be sent again. */
export const isAlreadyFunded = (payment: QrPayPayment): boolean =>
  Boolean(payment.fundingTxHash) ||
  (payment.phase !== 'awaiting_funds' && payment.phase !== 'expired');

/**
 * Everything checked before the user is asked to sign: the payment is the one
 * confirmed (same chain, same amount as the quote on screen), the token is the
 * coin picked on that chain, the address is a real one, the deadline hasn't
 * passed, and the balance covers it. Returns the amount to send, in token
 * units.
 *
 * The address and amount are only ever the ones in this response: never
 * typed, pasted or kept from an earlier payment.
 */
export const checkPaymentInstructions = (
  payment: QrPayPayment,
  expected: {
    chainId: number;
    usdcAmount: string;
    tokenAddress: string;
    /** The coin picked, "USDC" or "USDT". */
    tokenSymbol: string;
    balanceWei?: bigint;
    now?: number;
  },
): bigint => {
  const coin = expected.tokenSymbol;
  if (payment.chainId !== expected.chainId) {
    throw new QrPayInstructionsError(
      'This payment was set up for a different network. Nothing was sent.',
    );
  }
  if (
    payment.tokenAddress.toLowerCase() !== expected.tokenAddress.toLowerCase() ||
    (payment.tokenSymbol ?? 'USDC') !== coin
  ) {
    throw new QrPayInstructionsError(
      `This payment asked for a token other than ${coin}. Nothing was sent.`,
    );
  }
  if (!isAddress(payment.collectAddress)) {
    throw new QrPayInstructionsError(
      `We couldn’t verify where to send your ${coin}. Nothing was sent.`,
    );
  }
  const amountWei = toUsdcWei(payment.usdcAmount);
  const quotedWei = toUsdcWei(expected.usdcAmount);
  if (amountWei === undefined || quotedWei === undefined || amountWei !== quotedWei) {
    throw new QrPayInstructionsError(
      'The amount changed since you reviewed it. Nothing was sent — check the price and try again.',
    );
  }
  // A missing or unreadable deadline is refused too: nothing is sent against
  // a time limit we can't check.
  const deadline = Date.parse(payment.fundingDeadline);
  if (!Number.isFinite(deadline) || deadline <= (expected.now ?? Date.now())) {
    throw new QrPayInstructionsError('This payment timed out. Nothing was sent — try again.');
  }
  if (expected.balanceWei !== undefined && amountWei > expected.balanceWei) {
    throw new QrPayInstructionsError(
      `You no longer have enough ${coin} for this. Nothing was sent.`,
    );
  }
  return amountWei;
};

/** Seconds left on a quote, never below zero. */
export const quoteSecondsLeft = (expiresAt: string | undefined, now = Date.now()): number => {
  const end = expiresAt ? Date.parse(expiresAt) : NaN;
  if (!Number.isFinite(end)) return 0;
  return Math.max(0, Math.ceil((end - now) / 1000));
};

/** "0:42". */
export const formatCountdown = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** "10 Dec 2026 · 14:32:07", to the second, for the cashier. */
export const formatReceiptTime = (iso: string | undefined): string => {
  const date = iso ? new Date(iso) : undefined;
  if (!date || Number.isNaN(date.getTime())) return '';
  const day = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
  const time = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
  return `${day} · ${time}`;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * `GET /qr-pay/config`, checked before anything reads it: undefined unless
 * both lists are there and every entry has what the screens use. A config
 * that fails this is treated as one that never loaded.
 */
export const readQrPayConfig = (body: unknown): QrPayConfig | undefined => {
  if (!isRecord(body) || !Array.isArray(body.currencies) || !Array.isArray(body.chains)) {
    return undefined;
  }
  const currenciesOk = body.currencies.every(
    entry =>
      isRecord(entry) &&
      typeof entry.currency === 'string' &&
      typeof entry.rail === 'string' &&
      (entry.country === undefined || typeof entry.country === 'string'),
  );
  const chainsOk = body.chains.every(
    entry =>
      isRecord(entry) &&
      typeof entry.chainId === 'number' &&
      Number.isInteger(entry.chainId) &&
      typeof entry.tokenSymbol === 'string' &&
      (entry.tokens === undefined ||
        (Array.isArray(entry.tokens) &&
          entry.tokens.every(
            token =>
              isRecord(token) &&
              typeof token.symbol === 'string' &&
              typeof token.address === 'string' &&
              typeof token.decimals === 'number',
          ))),
  );
  if (!currenciesOk || !chainsOk || typeof body.quoteTtlSeconds !== 'number') return undefined;
  return body as unknown as QrPayConfig;
};
