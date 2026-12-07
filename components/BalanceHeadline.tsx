import { type TextStyle, View } from 'react-native';

import CountUp from '@/components/CountUp';
import { Text } from '@/components/ui/text';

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

export const BalanceAmount = ({ balance, symbol = '$' }: BalanceAmountProps) => (
  <CountUp
    prefix={symbol}
    count={balance ?? 0}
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

export const BalanceHeadline = ({ label, ...amount }: BalanceAmountProps & { label: string }) => (
  <View className="items-center gap-1 pt-2">
    <Text className="text-base font-medium text-muted-foreground">{label}</Text>
    <BalanceAmount {...amount} />
  </View>
);
