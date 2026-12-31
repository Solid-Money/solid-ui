import { useState } from 'react';
import { type TextStyle, useWindowDimensions, View } from 'react-native';

import CountUp from '@/components/CountUp';
import { Text } from '@/components/ui/text';

const BALANCE_FONT_SIZE = 45;

export const BALANCE_VALUE_STYLE: TextStyle = {
  fontSize: BALANCE_FONT_SIZE,
  fontWeight: '600',
  fontFamily: 'MonaSans_600SemiBold',
  color: '#ffffff',
};

interface BalanceAmountProps {
  balance: number;
  /** The currency symbol; `balance` must already be in that currency. */
  symbol?: string;
  fitToWidth?: boolean;
}

export const BalanceAmount = ({ balance, symbol = '$', fitToWidth }: BalanceAmountProps) => {
  const [width, setWidth] = useState(0);
  const { fontScale } = useWindowDimensions();
  let fontSize = BALANCE_FONT_SIZE;

  if (fitToWidth && width > 0) {
    const formatted = balance.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    // Allow for the widest Mona Sans digit and currency glyphs, including rounding on native.
    const widthInEm = formatted.length * 0.68 + symbol.length * 0.92;
    fontSize = Math.min(fontSize, Math.floor(width / (widthInEm * Math.max(fontScale, 1))));
  }

  const textStyle =
    fontSize === BALANCE_FONT_SIZE ? BALANCE_VALUE_STYLE : { ...BALANCE_VALUE_STYLE, fontSize };
  const amount = (
    <CountUp
      prefix={symbol}
      count={balance ?? 0}
      decimalPlaces={2}
      animateOnMount={false}
      classNames={{ wrapper: 'text-foreground' }}
      styles={{
        wholeText: textStyle,
        decimalText: textStyle,
        decimalSeparator: textStyle,
      }}
    />
  );

  if (!fitToWidth) return amount;

  return (
    <View
      className="w-full items-center overflow-hidden"
      onLayout={event => setWidth(event.nativeEvent.layout.width)}
    >
      {amount}
    </View>
  );
};

export const BalanceHeadline = ({ label, ...amount }: BalanceAmountProps & { label: string }) => (
  <View className="items-center gap-1 pt-2">
    <Text className="text-base font-medium text-muted-foreground">{label}</Text>
    <BalanceAmount {...amount} />
  </View>
);
