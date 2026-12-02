import { Fragment, type ReactNode, useState } from 'react';
import { TextInput, View } from 'react-native';
import { Href, router } from 'expo-router';
import { Search } from 'lucide-react-native';

import HeaderHelpButton from '@/components/Navbar/HeaderHelpButton';
import PageLayout from '@/components/PageLayout';
import SavingsHelpModal from '@/components/Savings/NewSavings/SavingsHelpModal';
import { Text } from '@/components/ui/text';
import { getStockVault } from '@/constants/stockVaults';
import { useNewSwapFlow } from '@/hooks/swap/useNewSwapFlow';
import { useStockPrices } from '@/hooks/useStockPrices';
import { openBuyStock } from '@/lib/buyStock';
import { formatTokenAmount } from '@/lib/portfolio';
import { VaultType } from '@/lib/types';

import EarnStockRow, { formatStockPrice, StockChange, StockRowNote } from './EarnStockRow';
import { matchesStock, sortStockProducts, StockProductRow } from './EarnStocksSection';
import { stockTokenAmount, stockTokenValueUsd, useStockProducts } from './useStockProducts';
import { formatYieldUsd, openYieldProduct } from './yieldProducts';

const Divider = () => <View className="h-px bg-[#2A2A2A]" />;

const Section = ({ title, children }: { title: string; children: ReactNode[] }) =>
  children.length === 0 ? null : (
    <View className="gap-3">
      <Text className="text-[16px] leading-5 text-white/50">{title}</Text>
      <View className="overflow-hidden rounded-[20px] bg-[#1C1C1C]">
        {children.map((child, index) => (
          <Fragment key={index}>
            {index > 0 && <Divider />}
            {child}
          </Fragment>
        ))}
      </View>
    </View>
  );

/**
 * The Stocks page, from "See all" under Earn's Stocks (Figma 30362:14316). Two lists,
 * apart: the stock tokens themselves (Apple, AAPLc), bought with a swap, and the stock
 * yields that earn on them (AAPL Yield, soAAPL). What the user holds comes first in each.
 */
export default function StocksScreen() {
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [query, setQuery] = useState('');
  const { products, stockTokens, isLoading } = useStockProducts();
  const { data: quotes } = useStockPrices();
  // A stock token is bought on the swap flow whose picker offers stocks; without it, the
  // row opens the stock's yield, where its deposit is.
  const canBuyStock = useNewSwapFlow();
  const open = (type: VaultType) => router.push(openYieldProduct(type) as Href);

  const tokenRows = stockTokens
    .filter(({ stock }) => matchesStock(stock, query))
    .map(token => ({
      token,
      valueUsd: stockTokenValueUsd(token, quotes?.[token.stock.type]?.priceUsd),
    }))
    // Held first, largest first; the stable sort keeps the catalog order otherwise.
    .sort((a, b) => {
      const heldA = a.token.balance > 0n;
      const heldB = b.token.balance > 0n;
      if (heldA !== heldB) return heldA ? -1 : 1;
      return heldA ? (b.valueUsd ?? 0) - (a.valueUsd ?? 0) : 0;
    })
    .map(({ token, valueUsd }) => {
      const { stock } = token;
      const quote = quotes?.[stock.type];
      const held = token.balance > 0n;
      return (
        <EarnStockRow
          key={stock.type}
          stock={stock}
          kind="token"
          isLoading={isLoading}
          onPress={() => (canBuyStock ? openBuyStock(stock) : open(stock.type))}
          sub={
            <StockRowNote>
              {held
                ? `${formatTokenAmount(stockTokenAmount(token))} ${stock.stockToken.symbol}`
                : stock.stockToken.symbol}
            </StockRowNote>
          }
          value={
            held
              ? valueUsd === undefined
                ? '—'
                : formatYieldUsd(valueUsd)
              : formatStockPrice(quote?.priceUsd)
          }
          valueSub={
            quote?.changePercent !== undefined ? (
              <StockChange percent={quote.changePercent} />
            ) : undefined
          }
        />
      );
    });

  const yieldRows = sortStockProducts(
    products.filter(product => {
      const stock = getStockVault(product.type);
      return stock !== undefined && matchesStock(stock, query);
    }),
  ).map(product => {
    const stock = getStockVault(product.type)!;
    return (
      <StockProductRow
        key={product.type}
        product={product}
        stock={stock}
        quote={quotes?.[stock.type]}
        isLoading={isLoading}
        onPress={() => open(product.type)}
      />
    );
  });

  return (
    <PageLayout
      mobileTitle={null}
      mobileHeaderLeftAction="back"
      mobileHeaderRightAction="help"
      onMobileHeaderHelpPress={() => setIsHelpOpen(true)}
      desktopHeaderRightAction={
        <HeaderHelpButton accessibilityLabel="How Earn works" onPress={() => setIsHelpOpen(true)} />
      }
      additionalContent={
        <SavingsHelpModal isOpen={isHelpOpen} onClose={() => setIsHelpOpen(false)} />
      }
    >
      <View className="mx-auto mt-5 w-full max-w-[419px] gap-6 px-4 pb-[140px] web:md:max-w-[40rem]">
        <View className="gap-[6px]">
          <Text className="text-[32px] font-semibold leading-[40px] text-white">Stocks</Text>
          <Text className="text-[15px] leading-5 text-white/50">
            Own stocks and earn yield on them.
          </Text>
        </View>

        <View className="h-12 flex-row items-center gap-[10px] rounded-[15px] bg-[#1C1C1C] pl-4 pr-[14px]">
          <Search size={20} strokeWidth={1.6} color="rgba(255,255,255,0.4)" />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search stocks"
            placeholderTextColor="rgba(255,255,255,0.4)"
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel="Search stocks"
            className="h-full flex-1 text-[16px] text-white web:outline-none"
          />
        </View>

        <Section title="Stocks">{tokenRows}</Section>
        <Section title="Stock yields">{yieldRows}</Section>
        {tokenRows.length === 0 && yieldRows.length === 0 && !isLoading && (
          <Text className="text-center text-[15px] text-white/50">
            {query.trim() ? `No stocks match “${query.trim()}”.` : 'No stocks to show yet.'}
          </Text>
        )}

        <Text className="px-4 text-center text-[13px] leading-[18px] text-white/40">
          APY is after fees and changes with the market. It is not guaranteed. Stock prices can go
          up or down.
        </Text>
      </View>
    </PageLayout>
  );
}
