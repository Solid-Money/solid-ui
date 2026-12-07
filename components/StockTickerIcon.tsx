import { type StyleProp, type TextStyle, View } from 'react-native';
import { Image } from 'expo-image';

import { Text } from '@/components/ui/text';
import { stockLogo } from '@/constants/stockLogos';

/**
 * A stock's mark: its ticker on the 10% white circle the USD and EUR Yield glyphs sit on
 * (Figma), for the stock yields and their shares (AAPL Yield, soAAPL). With `logo`, the
 * company's logo instead, for the stock token itself (AAPLc), so the token and its yield
 * never look alike. A ticker with no bundled logo keeps the ticker either way.
 */
const StockTickerIcon = ({
  ticker,
  size = 24,
  width = size,
  logo: showLogo = false,
  labelStyle,
}: {
  ticker: string;
  /** The company logo, for the stock token (AAPLc). The yields keep the ticker. */
  logo?: boolean;
  size?: number;
  /** YieldIcon's canvas is a touch wider than it is tall. */
  width?: number;
  labelStyle?: StyleProp<TextStyle>;
}) => {
  const logo = showLogo ? stockLogo(ticker) : undefined;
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
          style={[
            {
              color: '#ffffff',
              fontWeight: '700',
              // Five letters (GOOGL) still fit inside the circle.
              fontSize: size * (ticker.length > 4 ? 0.22 : 0.26),
              letterSpacing: -0.2,
            },
            labelStyle,
          ]}
        >
          {ticker}
        </Text>
      )}
    </View>
  );
};

export default StockTickerIcon;
