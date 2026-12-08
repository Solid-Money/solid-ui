import { type TextStyle, useWindowDimensions, View } from 'react-native';

import CountUp from '@/components/CountUp';
import { Text } from '@/components/ui/text';
import { LARGE_TEXT_SCALE } from '@/lib/dynamicType';

export const BALANCE_VALUE_STYLE: TextStyle = {
  fontSize: 45,
  fontWeight: '600',
  fontFamily: 'MonaSans_600SemiBold',
  color: '#ffffff',
};

interface BalanceAmountProps {
  balance: number;
  /** The currency symbol; `balance` must already be in that currency. */
  symbol?: string;
}

const BALANCE_FORMAT = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export const BalanceAmount = ({ balance, symbol = '$' }: BalanceAmountProps) => {
  const { fontScale } = useWindowDimensions();
  const amount = Number.isFinite(balance) && balance >= 0 ? balance : 0;

  // The rolling number lays out the currency symbol and each part separately.
  // Fit the complete amount as a single line when those parts can outgrow the screen.
  if (fontScale >= LARGE_TEXT_SCALE) {
    return (
      <Text
        key={fontScale}
        className="w-full text-center"
        style={BALANCE_VALUE_STYLE}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {`${symbol}${BALANCE_FORMAT.format(amount)}`}
      </Text>
    );
  }

  return (
    <CountUp
      prefix={symbol}
      count={amount}
      decimalPlaces={2}
      animateOnMount={false}
      classNames={{ wrapper: 'text-foreground' }}
      styles={{
        wholeText: BALANCE_VALUE_STYLE,
        decimalText: BALANCE_VALUE_STYLE,
        decimalSeparator: BALANCE_VALUE_STYLE,
      }}
    />
  );
};

export const BalanceHeadline = ({ label, ...amount }: BalanceAmountProps & { label: string }) => (
  <View className="w-full items-center gap-1 pt-2">
    <Text className="text-center text-base font-medium text-muted-foreground">{label}</Text>
    <BalanceAmount {...amount} />
  </View>
);
