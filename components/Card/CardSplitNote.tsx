import { View } from 'react-native';

import { Text } from '@/components/ui/text';
import { useCardSpendable } from '@/hooks/useCardSpendable';
import { useCardDisplayCurrency } from '@/hooks/useMainCurrency';
import { cardSplitNoticeText } from '@/lib/utils/cardSplitNotice';

/**
 * A line saying where the rest of a Wirex card balance is, when it is split across networks.
 *
 * Available to spend is the most one network can pay, since one card payment is paid from one
 * network. Without this, money on the other network read as missing (T-496). The backend decides
 * whether there is anything to say (`split_across_networks`, from the admin dashboard's split
 * notice settings); this only words it. Text only: moving money between networks is not offered
 * here.
 *
 * Reads the polled `/wirex/spendable` query the receipt already uses, so it adds no request where
 * that query is already mounted. Wirex cards only: the query is off for any other provider.
 */
export default function CardSplitNote({
  className,
  textClassName = 'text-[13px] text-white/60',
}: {
  className?: string;
  textClassName?: string;
}) {
  const { data } = useCardSpendable();
  const { formatUsdAmount } = useCardDisplayCurrency();
  const text = cardSplitNoticeText(data?.split_across_networks, formatUsdAmount);
  if (!text) return null;

  return (
    <View className={className}>
      <Text accessibilityRole="text" className={textClassName}>
        {text}
      </Text>
    </View>
  );
}
