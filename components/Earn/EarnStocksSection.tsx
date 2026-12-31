import { Fragment } from 'react';
import { Pressable, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';

import { useRequireStocks } from '@/components/Stocks/TurnOn/StocksTurnOnProvider';
import { Text } from '@/components/ui/text';
import { type StockQuote } from '@/hooks/useStockPrices';
import { type StockVaultType } from '@/lib/types';

import EarnStockRow from './EarnStockRow';
import { type EarnProduct } from './EarnView';
import { listStocks } from './stockHoldings';
import { type HeldStockToken } from './useStockProducts';

const EARN_STOCKS_PREVIEW_COUNT = 4;

const Divider = () => <View className="h-px bg-[#2A2A2A]" />;

/**
 * The Earn preview shows holdings when present, or offers stock yields to explore.
 *
 * A row asks for the Stocks consent first (see StocksTurnOnProvider) while the Safe is not on the
 * v3 core, held stocks included: a stock on the card is what the move is for.
 */
export default function EarnStocksSection({
  products,
  stockTokens,
  quotes,
  isLoading,
  onOpenProduct,
  onSeeAll,
}: {
  /** Stock yield products only. */
  products: EarnProduct[];
  stockTokens: HeldStockToken[];
  quotes: Partial<Record<StockVaultType, StockQuote>> | undefined;
  isLoading: boolean;
  onOpenProduct: (type: StockVaultType) => void;
  onSeeAll: () => void;
}) {
  const requireStocks = useRequireStocks();
  const { held, unheld } = listStocks(products, stockTokens, quotes);
  const shown = (held.length ? held : unheld.filter(item => item.product)).slice(
    0,
    EARN_STOCKS_PREVIEW_COUNT,
  );
  if (shown.length === 0) return null;

  return (
    <View className="gap-3">
      <Text className="text-[16px] leading-5 text-white/50">Stocks</Text>
      <View className="overflow-hidden rounded-[20px] bg-[#1C1C1C]">
        {shown.map((listing, index) => (
          <Fragment key={listing.stock.type}>
            {index > 0 && <Divider />}
            <EarnStockRow
              listing={listing}
              isLoading={isLoading}
              onPress={() =>
                requireStocks({
                  source: 'stock_yield_row',
                  continueLabel: `View ${listing.stock.displayName}`,
                  action: () => onOpenProduct(listing.stock.type),
                })
              }
            />
          </Fragment>
        ))}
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
