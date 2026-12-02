import { Fragment, type ReactNode, useState } from 'react';
import { TextInput, View } from 'react-native';
import { Href, router } from 'expo-router';
import { Search } from 'lucide-react-native';

import HeaderHelpButton from '@/components/Navbar/HeaderHelpButton';
import PageLayout from '@/components/PageLayout';
import SavingsHelpModal from '@/components/Savings/NewSavings/SavingsHelpModal';
import { Text } from '@/components/ui/text';
import { getStockVault } from '@/constants/stockVaults';
import { useStockPrices } from '@/hooks/useStockPrices';
import { formatTokenAmount } from '@/lib/portfolio';
import { VaultType } from '@/lib/types';

import EarnStockRow, { StockChange, StockRowNote } from './EarnStockRow';
import { isStockHeld, matchesStock, sortStockProducts, StockProductRow } from './EarnStocksSection';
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
 * The Stocks page, from "See all" under Earn's Stocks (Figma 30362:14316). The stock
 * tokens held in the wallet (AAPLc) and the stock yields held (soAAPL) are listed apart,
 * then every stock with its rate and price.
 */
export default function StocksScreen() {
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [query, setQuery] = useState('');
  const { products, stockTokens, isLoading } = useStockProducts();
  const { data: quotes } = useStockPrices();
  const open = (type: VaultType) => router.push(openYieldProduct(type) as Href);

  const visible = products.filter(product => {
    const stock = getStockVault(product.type);
    return stock !== undefined && matchesStock(stock, query);
  });

  const tokenRows = stockTokens
    .filter(({ stock }) => matchesStock(stock, query))
    .map(held => {
      const { stock } = held;
      const quote = quotes?.[stock.type];
      const valueUsd = stockTokenValueUsd(held, quote?.priceUsd);
      return (
        <EarnStockRow
          key={stock.type}
          stock={stock}
          // A bare stock token earns nothing until it goes into its yield.
          onPress={() => open(stock.type)}
          sub={
            <StockRowNote>{`${formatTokenAmount(stockTokenAmount(held))} ${stock.stockToken.symbol}`}</StockRowNote>
          }
          value={valueUsd === undefined ? '—' : formatYieldUsd(valueUsd)}
          valueSub={
            quote?.changePercent !== undefined ? (
              <StockChange percent={quote.changePercent} />
            ) : undefined
          }
        />
      );
    });

  const renderProduct = (product: (typeof products)[number], asQuote: boolean) => {
    const stock = getStockVault(product.type)!;
    return (
      <StockProductRow
        key={product.type}
        product={product}
        stock={stock}
        quote={quotes?.[stock.type]}
        isLoading={!asQuote && isLoading}
        asQuote={asQuote}
        onPress={() => open(product.type)}
      />
    );
  };
  const yieldRows = isLoading
    ? []
    : sortStockProducts(visible.filter(isStockHeld)).map(product => renderProduct(product, false));
  const marketRows = visible.map(product => renderProduct(product, true));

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

        <Section title="Your stocks">{tokenRows}</Section>
        <Section title="Your stock yields">{yieldRows}</Section>
        {marketRows.length > 0 ? (
          <Section title="Most popular">{marketRows}</Section>
        ) : (
          // Only when nothing at all is listed: a held token can match with no stock offered.
          !isLoading &&
          tokenRows.length === 0 &&
          yieldRows.length === 0 && (
            <Text className="text-center text-[15px] text-white/50">
              {query.trim() ? `No stocks match “${query.trim()}”.` : 'No stocks to show yet.'}
            </Text>
          )
        )}

        <Text className="px-4 text-center text-[13px] leading-[18px] text-white/40">
          APY is after fees and changes with the market. It is not guaranteed. Stock prices can go
          up or down.
        </Text>
      </View>
    </PageLayout>
  );
}
