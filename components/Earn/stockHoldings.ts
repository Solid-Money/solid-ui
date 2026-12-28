import { formatUnits, parseUnits } from 'viem';

import { stockCostBasis, stockUnrealizedReturn } from '@/components/Stocks/StockPage/stockPosition';
import { STOCK_VAULTS, type StockVault } from '@/constants/stockVaults';
import { type StockQuote } from '@/hooks/useStockPrices';
import { sumKnownValues } from '@/lib/portfolio';
import { type ActivityEvent, type StockVaultType } from '@/lib/types';

import { type EarnProduct } from './EarnView';
import { type HeldStockToken } from './useStockProducts';

/** Dollars are valued in fixed point at this many decimals, and become a number once, at the end. */
const USD_DECIMALS = 8;

type StockPosition = {
  units: number;
  walletUnits: number;
  valueUsd: number | undefined;
};

/** An amount read as a number (the yield's redemption, a price) in raw units; 0n when unreadable. */
const toRaw = (amount: number, decimals: number): bigint => {
  if (!Number.isFinite(amount) || amount <= 0) return 0n;
  try {
    return parseUnits(amount.toFixed(decimals), decimals);
  } catch {
    return 0n;
  }
};

/**
 * What the user holds of a stock, wallet and yield together, in stock units and dollars:
 * undefined for none. Amounts and dollars are added in fixed point (the token's decimals,
 * and USD_DECIMALS); only the results become numbers, for display. Yield shares whose
 * redemption isn't read yet count one stock token each, the least a share redeems for
 * (the rate starts at one and only grows).
 */
export const stockPosition = (
  stock: StockVault,
  token: HeldStockToken | undefined,
  product: EarnProduct | undefined,
  priceUsd: number | undefined,
): StockPosition | undefined => {
  const decimals = token?.decimals ?? stock.stockToken.decimals;
  const walletRaw = token && token.balance > 0n ? token.balance : 0n;
  const yieldHeld =
    product !== undefined && (product.shareAmount > 0 || (product.valueUsd ?? 0) > 0);
  if (walletRaw === 0n && !yieldHeld) return undefined;
  const yieldRaw = yieldHeld
    ? toRaw(product.underlyingAmount ?? product.shareAmount, decimals)
    : 0n;
  const priceRaw =
    priceUsd !== undefined && Number.isFinite(priceUsd) && priceUsd > 0
      ? toRaw(priceUsd, USD_DECIMALS)
      : 0n;
  // Units times price, in USD_DECIMALS: undefined without a price.
  const at = (raw: bigint) =>
    priceRaw > 0n ? (raw * priceRaw) / 10n ** BigInt(decimals) : undefined;
  const walletValue = walletRaw > 0n ? at(walletRaw) : 0n;
  // The yield's own valuation first; else what it redeems for, at the stock's price. Held
  // shares valued at 0 are a value not read (the portfolio sums only what it knows), never $0.
  const ownValue = yieldHeld ? product.valueUsd : undefined;
  const yieldValue = !yieldHeld
    ? 0n
    : ownValue !== undefined && ownValue > 0
      ? toRaw(ownValue, USD_DECIMALS)
      : at(yieldRaw);
  return {
    units: Number(formatUnits(walletRaw + yieldRaw, decimals)),
    walletUnits: Number(formatUnits(walletRaw, decimals)),
    valueUsd:
      walletValue === undefined || yieldValue === undefined
        ? undefined
        : Number(formatUnits(walletValue + yieldValue, USD_DECIMALS)),
  };
};

export type StockListing = {
  stock: StockVault;
  product: EarnProduct | undefined;
  quote: StockQuote | undefined;
  position: StockPosition | undefined;
  unrealizedReturn?: ReturnType<typeof stockUnrealizedReturn>;
};

/** Each stock appears once. Held stocks sort by position value and quotes stay in catalog order. */
export const listStocks = (
  products: EarnProduct[],
  stockTokens: HeldStockToken[],
  quotes: Partial<Record<StockVaultType, StockQuote>> | undefined,
  activities: ActivityEvent[],
) => {
  const held: (StockListing & { position: StockPosition })[] = [];
  const unheld: StockListing[] = [];
  for (const stock of STOCK_VAULTS) {
    const product = products.find(item => item.type === stock.type);
    const token = stockTokens.find(item => item.stock.type === stock.type);
    if (!product && !token) continue;

    const quote = quotes?.[stock.type];
    const position = stockPosition(stock, token, product, quote?.priceUsd);
    if (position) {
      const unrealizedReturn = stockUnrealizedReturn(
        stockCostBasis(stock, activities),
        position.units,
        quote?.priceUsd,
      );
      held.push({ stock, product, quote, position, unrealizedReturn });
    } else {
      unheld.push({ stock, product, quote, position });
    }
  }
  held.sort((a, b) => (b.position.valueUsd ?? -1) - (a.position.valueUsd ?? -1));
  const { total, complete } = sumKnownValues(held.map(item => item.position.valueUsd));
  return { held, unheld, heldValueUsd: complete ? total : undefined };
};

/** Ticker, company, stock token or share, case-insensitive. */
export const matchesStock = (stock: StockVault, query: string) => {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return [
    stock.ticker,
    stock.displayName,
    stock.stockToken.name,
    stock.stockToken.symbol,
    stock.shareSymbol,
  ].some(field => field.toLowerCase().includes(needle));
};
