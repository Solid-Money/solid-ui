import { formatUnits } from 'viem';

import { type StockVault } from '@/constants/stockVaults';
import { isStockVaultRow, type StockVaultTransactions } from '@/graphql/queries/stockVaults';
import { type ActivityEvent, TransactionStatus, TransactionType } from '@/lib/types';
import { deduplicateTransactions } from '@/lib/utils/deduplicateTransactions';

/** Coins whose amount is dollars, for working out what a stock cost. */
const DOLLAR_COINS = new Set(['USDC', 'USDCE', 'USDC.E', 'USDBC', 'USDT', 'USDT0', 'USD₮0']);

/** When an activity happened, in ms: its `timestamp` is in seconds, or a date string on older rows. */
export const activityTimeMs = (event: ActivityEvent): number => {
  const raw = event.timestamp;
  const seconds = Number(raw);
  if (Number.isFinite(seconds) && seconds > 0) return seconds * 1000;
  const parsed = Date.parse(String(raw));
  return Number.isNaN(parsed) ? 0 : parsed;
};

const toNumber = (value: unknown): number => {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

/**
 * The stock tokens the user has been paid in yield, in stock units: what the vault
 * position redeems for now, plus what was withdrawn (or is being), less what was
 * deposited. Undefined without the vault's history (no stocks subgraph in the build).
 * Never negative: a rate below one share per token reads as nothing earned yet.
 */
export const stockYieldEarned = (
  stock: StockVault,
  earningNow: number,
  transactions: StockVaultTransactions | undefined,
): number | undefined => {
  if (!transactions) return undefined;
  const decimals = stock.stockToken.decimals;
  const units = (raw: string | number | null | undefined) => {
    try {
      return Number(formatUnits(BigInt(raw ?? 0), decimals));
    } catch {
      return 0;
    }
  };
  const deposited = transactions.deposits
    .filter(row => isStockVaultRow(row, stock.vault))
    .reduce((sum, row) => sum + units(row.depositAmount), 0);
  const withdrawn = transactions.withdraws
    .filter(row => isStockVaultRow(row, stock.vault) && row.requestStatus !== 'CANCELLED')
    .reduce((sum, row) => sum + units(row.amountOfAssets), 0);
  if (deposited === 0) return undefined;
  return Math.max(earningNow + withdrawn - deposited, 0);
};

const hasLifiSettlement = (metadata: ActivityEvent['metadata']) =>
  metadata?.lifiStatus === 'DONE' && metadata.lifiSubstatus === 'COMPLETED';

/** A completed swap into or out of the stock token, read from the activity feed. */
const isStockSwap = (event: ActivityEvent, symbol: string, side: 'in' | 'out') =>
  event.type === TransactionType.SWAP &&
  event.status === TransactionStatus.SUCCESS &&
  (side === 'in'
    ? event.metadata?.outputToken
    : (event.metadata?.inputToken ??
      (hasLifiSettlement(event.metadata) ? event.symbol : undefined))) === symbol;

const stockSwapInputAmount = ({ metadata, amount }: ActivityEvent) =>
  toNumber(metadata?.inputAmount ?? (hasLifiSettlement(metadata) ? amount : undefined));

const stockSwapPaidUsd = (event: ActivityEvent): number | undefined => {
  // Older LI.FI settlement updates dropped the input metadata but kept the original debit.
  const { metadata, symbol } = event;
  const inputToken = metadata?.inputToken ?? (hasLifiSettlement(metadata) ? symbol : '');
  if (!DOLLAR_COINS.has(String(inputToken).toUpperCase())) return undefined;

  const spent = stockSwapInputAmount(event);
  return spent > 0 ? spent : undefined;
};

export type StockCostBasis = {
  /** Moving average dollars paid per stock token with a recorded purchase price. */
  averagePrice: number;
  /** Stock tokens with a recorded purchase price still tracked after disposals. */
  units: number;
  buys: number;
};

/**
 * Track the open cost basis using buys paid in dollars. Charge sales and sends against
 * these units first so transfers in cannot revive the basis of a closed position.
 * Moving tokens between the wallet and the yield does not close the position.
 */
export const stockCostBasis = (
  stock: StockVault,
  events: ActivityEvent[],
): StockCostBasis | undefined => {
  let paid = 0;
  let units = 0;
  let buys = 0;
  const token = stock.stockToken.symbol;
  // The activity feed can include both swap tracking and wallet transfers for one trade.
  const history = deduplicateTransactions(
    events.filter(
      event =>
        !event.deleted &&
        event.status === TransactionStatus.SUCCESS &&
        (isStockSwap(event, token, 'in') ||
          isStockSwap(event, token, 'out') ||
          (event.type === TransactionType.SEND &&
            (event.symbol === token || event.symbol === stock.shareSymbol))),
    ),
  ).sort((a, b) => activityTimeMs(a) - activityTimeMs(b));

  for (const event of history) {
    if (isStockSwap(event, token, 'in')) {
      const spent = stockSwapPaidUsd(event);
      const got = toNumber(event.metadata?.outputAmount);
      if (spent === undefined || got <= 0) continue;
      paid += spent;
      units += got;
      buys += 1;
    } else {
      // Share sends have no recorded conversion to stock units. Drop the earlier basis
      // when a disposal cannot be quantified.
      const disposed = isStockSwap(event, token, 'out')
        ? stockSwapInputAmount(event)
        : event.symbol === token
          ? toNumber(event.amount)
          : 0;
      const remaining = units - Math.abs(disposed);
      if (disposed === 0 || remaining < 10 ** -stock.stockToken.decimals / 2) {
        paid = 0;
        units = 0;
        buys = 0;
      } else {
        paid *= remaining / units;
        units = remaining;
      }
    }
  }
  return units > 0 ? { averagePrice: paid / units, units, buys } : undefined;
};

/** Unrealized return on the part of today's position with a recorded purchase price. */
export const stockUnrealizedReturn = (
  costBasis: StockCostBasis | undefined,
  units: number,
  priceUsd: number | undefined,
) => {
  if (!costBasis || !(units > 0) || !priceUsd || priceUsd <= 0 || !Number.isFinite(priceUsd)) {
    return undefined;
  }
  const { averagePrice } = costBasis;
  return {
    gainUsd: Math.min(costBasis.units, units) * (priceUsd - averagePrice),
    gainPercent: ((priceUsd - averagePrice) / averagePrice) * 100,
  };
};

export type StockActivityKind = 'bought' | 'sold' | 'received' | 'sent' | 'earning' | 'withdrew';

export type StockActivityRow = {
  event: ActivityEvent;
  kind: StockActivityKind;
  /** Stock tokens in (positive) or out (negative). */
  units: number;
  /** Dollars paid for a buy in a dollar coin; undefined otherwise. */
  paidUsd?: number;
};

/**
 * The activity rows about this stock, newest first: buys and sells of its token, its
 * transfers in and out, and deposits to and withdrawals from its yield.
 */
export const stockActivityRows = (
  stock: StockVault,
  events: ActivityEvent[],
): StockActivityRow[] => {
  const token = stock.stockToken.symbol;
  const share = stock.shareSymbol;
  const rows: StockActivityRow[] = [];
  for (const event of events) {
    if (event.deleted || event.status === TransactionStatus.FAILED) continue;
    if (isStockSwap(event, token, 'in')) {
      rows.push({
        event,
        kind: 'bought',
        units: toNumber(event.metadata?.outputAmount),
        paidUsd: stockSwapPaidUsd(event),
      });
    } else if (isStockSwap(event, token, 'out')) {
      rows.push({ event, kind: 'sold', units: -stockSwapInputAmount(event) });
    } else if (event.symbol === token && event.type === TransactionType.RECEIVE) {
      rows.push({ event, kind: 'received', units: toNumber(event.amount) });
    } else if (event.symbol === token && event.type === TransactionType.SEND) {
      rows.push({ event, kind: 'sent', units: -toNumber(event.amount) });
    } else if (
      event.type === TransactionType.DEPOSIT &&
      (event.symbol === token || event.symbol === share)
    ) {
      rows.push({ event, kind: 'earning', units: toNumber(event.amount) });
    } else if (event.type === TransactionType.WITHDRAW && event.symbol === share) {
      rows.push({ event, kind: 'withdrew', units: toNumber(event.amount) });
    }
  }
  return rows.sort((a, b) => activityTimeMs(b.event) - activityTimeMs(a.event));
};
