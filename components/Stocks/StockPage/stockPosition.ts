import { formatUnits } from 'viem';

import { type StockVault } from '@/constants/stockVaults';
import { isStockVaultRow, type StockVaultTransactions } from '@/graphql/queries/stockVaults';
import { type ActivityEvent, TransactionStatus, TransactionType } from '@/lib/types';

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

/** A completed swap into or out of the stock token, read from the activity feed. */
const isStockSwap = (event: ActivityEvent, symbol: string, side: 'in' | 'out') =>
  event.type === TransactionType.SWAP &&
  event.status === TransactionStatus.SUCCESS &&
  event.metadata?.[side === 'in' ? 'outputToken' : 'inputToken'] === symbol;

const stockSwapPaidUsd = ({ metadata, symbol, amount }: ActivityEvent): number | undefined => {
  // Older LI.FI settlement updates dropped the input metadata but kept the original debit.
  const settledLifi = metadata?.lifiStatus === 'DONE' && metadata.lifiSubstatus === 'COMPLETED';
  const inputToken = metadata?.inputToken ?? (settledLifi ? symbol : '');
  if (!DOLLAR_COINS.has(String(inputToken).toUpperCase())) return undefined;

  const spent = toNumber(metadata?.inputAmount ?? (settledLifi ? amount : undefined));
  return spent > 0 ? spent : undefined;
};

export type StockCostBasis = {
  /** Dollars paid per stock token, across the buys paid in dollars. */
  averagePrice: number;
  /** Stock tokens those buys brought in. */
  units: number;
  buys: number;
};

/**
 * What the stock cost: the average price of every buy paid in a dollar coin (USDC,
 * USDT). Undefined when there is none: a stock received, or bought with something
 * else, has no price the app can be sure of.
 */
export const stockCostBasis = (
  stock: StockVault,
  events: ActivityEvent[],
): StockCostBasis | undefined => {
  let paid = 0;
  let units = 0;
  let buys = 0;
  for (const event of events) {
    if (!isStockSwap(event, stock.stockToken.symbol, 'in')) continue;
    const spent = stockSwapPaidUsd(event);
    const got = toNumber(event.metadata?.outputAmount);
    if (spent === undefined || got <= 0) continue;
    paid += spent;
    units += got;
    buys += 1;
  }
  return units > 0 ? { averagePrice: paid / units, units, buys } : undefined;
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
      rows.push({ event, kind: 'sold', units: -toNumber(event.metadata?.inputAmount) });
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
