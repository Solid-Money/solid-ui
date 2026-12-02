import { Fragment } from 'react';
import { Pressable, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';

import { Text } from '@/components/ui/text';
import { getStockVault, type StockVault } from '@/constants/stockVaults';
import { type StockQuote } from '@/hooks/useStockPrices';
import { formatTokenAmount } from '@/lib/portfolio';
import { type StockVaultType, VaultType } from '@/lib/types';

import { ApyTag } from './EarnChips';
import EarnStockRow, { formatStockPrice, StockChange, StockRowNote } from './EarnStockRow';
import { type EarnProduct } from './EarnView';
import { formatYieldAmount } from './yieldProducts';

/** Stocks shown on the Earn tab before "See all" (Figma 30349:14358). */
export const EARN_STOCKS_PREVIEW_COUNT = 4;

/** Whether a stock product has shares in it: then it reads as a position, not a quote. */
export const isStockHeld = (product: EarnProduct) =>
  product.shareAmount > 0 || (product.valueUsd ?? 0) > 0;

/**
 * Positions first, largest first, then the rest in the order the vaults are listed.
 * The sort is stable, so equal values keep the catalog's order.
 */
export const sortStockProducts = (products: EarnProduct[]) =>
  [...products].sort((a, b) => {
    const heldA = isStockHeld(a);
    const heldB = isStockHeld(b);
    if (heldA !== heldB) return heldA ? -1 : 1;
    return heldA ? (b.valueUsd ?? 0) - (a.valueUsd ?? 0) : 0;
  });

/** Ticker, company, stock token or share, case-insensitive: "aapl", "apple", "soaapl". */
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

/**
 * One stock yield as a Stock row: what is held in it once funded (its value over the
 * stock tokens it redeems for), otherwise the stock's price and its day.
 */
export const StockProductRow = ({
  product,
  stock,
  quote,
  isLoading,
  onPress,
  asQuote = false,
}: {
  product: EarnProduct;
  stock: StockVault;
  quote: StockQuote | undefined;
  isLoading: boolean;
  onPress: () => void;
  /** Always the price and its day, held or not: the Stocks page's market list. */
  asQuote?: boolean;
}) => {
  const held = !asQuote && !isLoading && isStockHeld(product);
  const amount = product.underlyingAmount ?? product.shareAmount;
  const unit = product.underlyingAmount !== undefined ? stock.stockToken.symbol : stock.shareSymbol;
  return (
    <EarnStockRow
      stock={stock}
      isLoading={isLoading}
      onPress={onPress}
      sub={<ApyTag apy={product.apy} isLoading={product.isApyLoading} emptyLabel="0.0% APY" />}
      value={
        held
          ? formatYieldAmount(
              (product.valueUsd ?? 0) > 0 ? product.valueUsd : undefined,
              product.type,
            )
          : formatStockPrice(quote?.priceUsd)
      }
      valueSub={
        held ? (
          <StockRowNote>{`${formatTokenAmount(amount)} ${unit}`}</StockRowNote>
        ) : quote?.changePercent !== undefined ? (
          <StockChange percent={quote.changePercent} />
        ) : undefined
      }
    />
  );
};

const Divider = () => <View className="h-px bg-[#2A2A2A]" />;

/**
 * The Stocks section of the Earn tab (Figma 30349:14358): a few stocks, positions
 * first, then "See all" for the Stocks page.
 */
export default function EarnStocksSection({
  products,
  quotes,
  isLoading,
  onOpenProduct,
  onSeeAll,
}: {
  /** Stock yield products only. */
  products: EarnProduct[];
  quotes: Partial<Record<StockVaultType, StockQuote>> | undefined;
  isLoading: boolean;
  onOpenProduct: (type: VaultType) => void;
  onSeeAll: () => void;
}) {
  const shown = sortStockProducts(products).slice(0, EARN_STOCKS_PREVIEW_COUNT);
  if (shown.length === 0) return null;

  return (
    <View className="gap-3">
      <Text className="text-[16px] leading-5 text-white/50">Stocks</Text>
      <View className="overflow-hidden rounded-[20px] bg-[#1C1C1C]">
        {shown.map((product, index) => {
          const stock = getStockVault(product.type);
          if (!stock) return null;
          return (
            <Fragment key={product.type}>
              {index > 0 && <Divider />}
              <StockProductRow
                product={product}
                stock={stock}
                quote={quotes?.[stock.type]}
                isLoading={isLoading}
                onPress={() => onOpenProduct(product.type)}
              />
            </Fragment>
          );
        })}
        <Divider />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="See all stocks"
          onPress={onSeeAll}
          className="flex-row items-center justify-center gap-1 p-4 active:bg-white/5"
        >
          <Text className="text-[15px] font-semibold leading-5 text-white">See all</Text>
          <ChevronRight size={16} strokeWidth={2} color="#FFFFFF" />
        </Pressable>
      </View>
    </View>
  );
}
