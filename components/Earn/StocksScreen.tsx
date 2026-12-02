import { Fragment, type ReactNode, useState } from 'react';
import { TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Search } from 'lucide-react-native';

import HeaderHelpButton from '@/components/Navbar/HeaderHelpButton';
import PageLayout from '@/components/PageLayout';
import SavingsHelpModal from '@/components/Savings/NewSavings/SavingsHelpModal';
import { Text } from '@/components/ui/text';
import { stockPagePath } from '@/constants/path';
import { STOCK_VAULTS, type StockVault } from '@/constants/stockVaults';
import { useStockPrices } from '@/hooks/useStockPrices';

import { ApyTag } from './EarnChips';
import EarnStockRow, { formatStockPrice, StockChange } from './EarnStockRow';
import { matchesStock } from './EarnStocksSection';
import { useStockProducts } from './useStockProducts';

const Divider = () => <View className="h-px bg-[#2A2A2A]" />;

/** The grey tag a stock with no yield wears where the others show their APY (Figma 32605:19363). */
export const NoYieldTag = () => (
  <View className="rounded-[6px] bg-white/[0.08] px-[6px] py-[1px]">
    <Text className="text-[12px] font-medium leading-[16px] text-white/60">No yield</Text>
  </View>
);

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
 * All stocks (Figma 32605:19331), from "See all" under Earn's Stocks: every stock, not
 * only the ones that earn. Those earning yield first, the rest under "No yield" with a
 * grey tag. A row opens the stock's page, which holds its token and its yield together.
 */
export default function StocksScreen() {
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [query, setQuery] = useState('');
  const { products, stockTokens, isLoading } = useStockProducts();
  const { data: quotes } = useStockPrices();

  // Every stock the user is offered or holds, token or yield, in the catalog's order.
  const listed = new Set<StockVault['type']>([
    ...products.map(product => product.type as StockVault['type']),
    ...stockTokens.map(token => token.stock.type),
  ]);
  const stocks = STOCK_VAULTS.filter(stock => listed.has(stock.type) && matchesStock(stock, query));
  const productOf = (stock: StockVault) => products.find(product => product.type === stock.type);
  const apyOf = (stock: StockVault) => {
    const apy = productOf(stock)?.apy;
    return apy !== undefined && apy > 0 ? apy : undefined;
  };
  // A rate still loading is not "No yield": until every rate is in, the stocks are listed
  // together with a loading tag rather than filed under a heading they may not belong to.
  const ratesPending = products.some(product => product.isApyLoading);

  const row = (stock: StockVault) => {
    const quote = quotes?.[stock.type];
    const apy = apyOf(stock);
    return (
      <EarnStockRow
        key={stock.type}
        stock={stock}
        kind="token"
        isLoading={isLoading && !quote}
        onPress={() => router.push(stockPagePath(stock.ticker))}
        sub={
          productOf(stock)?.isApyLoading ? (
            <ApyTag apy={undefined} isLoading />
          ) : apy !== undefined ? (
            <ApyTag apy={apy} />
          ) : (
            <NoYieldTag />
          )
        }
        value={formatStockPrice(quote?.priceUsd)}
        valueSub={
          quote?.changePercent !== undefined ? (
            <StockChange percent={quote.changePercent} />
          ) : undefined
        }
      />
    );
  };

  const pending = ratesPending ? stocks.map(row) : [];
  const earning = ratesPending ? [] : stocks.filter(stock => apyOf(stock) !== undefined).map(row);
  const noYield = ratesPending ? [] : stocks.filter(stock => apyOf(stock) === undefined).map(row);

  return (
    <PageLayout
      mobileTitle={null}
      mobileHeaderLeftAction="back"
      mobileHeaderRightAction="help"
      onMobileHeaderHelpPress={() => setIsHelpOpen(true)}
      desktopHeaderRightAction={
        <HeaderHelpButton
          accessibilityLabel="How stocks work"
          onPress={() => setIsHelpOpen(true)}
        />
      }
      additionalContent={
        <SavingsHelpModal isOpen={isHelpOpen} onClose={() => setIsHelpOpen(false)} />
      }
    >
      <View className="mx-auto mt-5 w-full max-w-[419px] gap-6 px-4 pb-[140px] web:md:max-w-[40rem]">
        <View className="gap-[6px]">
          <Text className="text-[32px] font-semibold leading-[40px] text-white">Stocks</Text>
          <Text className="text-[15px] leading-5 text-white/50">
            Own stocks. The ones with an APY tag earn yield, paid in the same stock.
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

        {pending.length > 0 || earning.length > 0 || noYield.length > 0 ? (
          <View className="gap-6">
            <Section title="Stocks">{pending}</Section>
            <Section title="Earning yield">{earning}</Section>
            <Section title="No yield">{noYield}</Section>
          </View>
        ) : (
          !isLoading && (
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
