import { Fragment, type ReactElement, useState } from 'react';
import { TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Search } from 'lucide-react-native';

import CoinGeckoAttribution from '@/components/CoinGeckoAttribution';
import HeaderHelpButton from '@/components/Navbar/HeaderHelpButton';
import PageLayout from '@/components/PageLayout';
import SavingsHelpModal from '@/components/Savings/NewSavings/SavingsHelpModal';
import { Text } from '@/components/ui/text';
import { stockPagePath } from '@/constants/path';
import { useStockPrices } from '@/hooks/useStockPrices';
import { sumKnownValues } from '@/lib/portfolio';

import EarnStockRow from './EarnStockRow';
import { listStocks, matchesStock, type StockListing } from './stockHoldings';
import { useStockProducts } from './useStockProducts';
import { formatYieldUsd } from './yieldProducts';

const Divider = () => <View className="h-px bg-[#2A2A2A]" />;

const Section = ({
  title,
  balance,
  children,
}: {
  title: string;
  balance?: string;
  children: ReactElement[];
}) =>
  children.length === 0 ? null : (
    <View className="gap-3">
      <View className="flex-row items-center justify-between gap-2">
        <Text className="text-[16px] leading-5 text-white/50">{title}</Text>
        {balance && <Text className="text-[16px] leading-5 text-white">{balance}</Text>}
      </View>
      <View className="overflow-hidden rounded-[20px] bg-[#1C1C1C]">
        {children.map((child, index) => (
          <Fragment key={child.key}>
            {index > 0 && <Divider />}
            {child}
          </Fragment>
        ))}
      </View>
    </View>
  );

/**
 * All stocks (Figma 32894:2009), from "See all" on Earn. "Your stocks" combines
 * wallet and yield holdings. The remaining rows show market quotes by yield availability.
 */
export default function StocksScreen() {
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [query, setQuery] = useState('');
  const { products, stockTokens, isLoading } = useStockProducts();
  const { data: quotes, hasCoinGeckoQuote } = useStockPrices();

  const { held, unheld } = listStocks(products, stockTokens, quotes);
  const matchesQuery = ({ stock }: StockListing) => matchesStock(stock, query);
  const row = (listing: StockListing) => (
    <EarnStockRow
      key={listing.stock.type}
      listing={listing}
      isLoading={isLoading && !listing.quote}
      onPress={() => router.push(stockPagePath(listing.stock.ticker))}
    />
  );
  // The header is the whole stock portfolio, even when search narrows the rows.
  const { total, complete } = sumKnownValues(held.map(item => item.position.valueUsd));
  const balance = formatYieldUsd(!isLoading && complete ? total : undefined);
  const yours = held.filter(matchesQuery).map(row);
  const rest = unheld.filter(matchesQuery);
  const earning = rest.filter(item => item.product).map(row);
  const noYield = rest.filter(item => !item.product).map(row);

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

        {yours.length > 0 || earning.length > 0 || noYield.length > 0 ? (
          <View className="gap-6">
            <Section title="Your stocks" balance={balance}>
              {yours}
            </Section>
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

        {hasCoinGeckoQuote ? <CoinGeckoAttribution className="-mt-4 py-0" /> : null}
      </View>
    </PageLayout>
  );
}
