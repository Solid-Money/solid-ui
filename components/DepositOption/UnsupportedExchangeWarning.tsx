import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { openHelpLink } from '@/lib/help/links';
import { CircleAlert } from '@/lib/icons/CircleAlert';

type UnsupportedExchangeWarningProps = {
  /**
   * Help center article behind "Learn more". There is none yet, so the link is
   * left out until one is passed.
   */
  learnMoreUrl?: string;
  className?: string;
};

/**
 * Red warning card above a crypto deposit address: transfers sent from MEXC or
 * KuCoin are not supported, can be frozen, and never reach the user's Solid
 * balance.
 *
 * Text is sized in px because the `text-sm` scale is larger on native, where it
 * made this card crowd the QR code below it.
 */
const UnsupportedExchangeWarning = ({
  learnMoreUrl,
  className,
}: UnsupportedExchangeWarningProps) => (
  <View
    testID="unsupported-exchange-warning"
    className={`w-full flex-row gap-x-2 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2.5 ${className ?? ''}`}
  >
    <CircleAlert size={16} className="mt-px text-destructive" />
    <View className="min-w-0 flex-1 items-start gap-y-0.5">
      <Text className="text-[14px] font-semibold leading-[18px] text-white">
        Don’t deposit from MEXC or KuCoin
      </Text>
      <Text className="text-[12px] leading-4 text-muted-foreground">
        These deposits are not supported. The funds can be frozen and won’t reach your Solid
        balance.
      </Text>
      {learnMoreUrl ? (
        <Pressable
          accessibilityRole="link"
          onPress={() => openHelpLink(learnMoreUrl)}
          hitSlop={8}
          className="web:hover:opacity-70"
        >
          <Text className="text-[12px] font-medium leading-4 text-destructive underline">
            Learn more
          </Text>
        </Pressable>
      ) : null}
    </View>
  </View>
);

export default UnsupportedExchangeWarning;
