import { View } from 'react-native';
import { Image } from 'expo-image';

import { Text } from '@/components/ui/text';
import { stockLogo } from '@/constants/stockLogos';

/**
 * A stock's mark (the stock vaults, their shares and the stock tokens): its company
 * logo in a circle, or its ticker on the 10% white circle the USD and EUR Yield
 * glyphs sit on for a stock with no logo.
 */
const StockTickerIcon = ({
  ticker,
  size = 24,
  width = size,
}: {
  ticker: string;
  size?: number;
  /** YieldIcon's canvas is a touch wider than it is tall. */
  width?: number;
}) => {
  const logo = stockLogo(ticker);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className="items-center justify-center overflow-hidden rounded-full"
      style={{ width, height: size, backgroundColor: 'rgba(255,255,255,0.1)' }}
    >
      {logo ? (
        <Image
          source={logo}
          alt={`${ticker} logo`}
          contentFit="cover"
          style={{ width: size, height: size, borderRadius: size / 2 }}
        />
      ) : (
        <Text
          numberOfLines={1}
          style={{
            color: '#ffffff',
            fontWeight: '700',
            // Five letters (GOOGL) still fit inside the circle.
            fontSize: size * (ticker.length > 4 ? 0.22 : 0.26),
            letterSpacing: -0.2,
          }}
        >
          {ticker}
        </Text>
      )}
    </View>
  );
};

export default StockTickerIcon;
