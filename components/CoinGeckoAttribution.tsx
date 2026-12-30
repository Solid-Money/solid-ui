import { Linking, Pressable } from 'react-native';

import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

/** Where CoinGecko asks the attribution to link. */
export const COINGECKO_ATTRIBUTION_URL = 'https://www.coingecko.com/en/api';

interface CoinGeckoAttributionProps {
  className?: string;
}

/**
 * "Data provided by CoinGecko", linked to CoinGecko's API page.
 *
 * CoinGecko's paid plans license their prices on condition that the product
 * shows this wherever it displays them. So a screen renders it, at its bottom,
 * only while a price or chart on it is CoinGecko's: a token whose price fell
 * back to CoinGecko (`hasCoinGeckoPrice`), or a stock's market data and chart.
 * Most token prices are Alchemy's and need none.
 */
export default function CoinGeckoAttribution({ className }: CoinGeckoAttributionProps) {
  return (
    <Pressable
      onPress={() => {
        // A failed open (no browser, a blocked URL) is not worth an unhandled rejection.
        Linking.openURL(COINGECKO_ATTRIBUTION_URL).catch(error =>
          console.warn('Could not open the CoinGecko attribution link:', error),
        );
      }}
      className={cn('self-center px-2 py-4 active:opacity-70', className)}
      accessibilityRole="link"
      accessibilityLabel="Price data provided by CoinGecko"
    >
      <Text className="text-xs text-white/40">Data provided by CoinGecko</Text>
    </Pressable>
  );
}
