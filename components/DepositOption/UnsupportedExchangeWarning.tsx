import { Pressable, View } from 'react-native';

import TooltipPopover from '@/components/Tooltip';
import { Text } from '@/components/ui/text';
import { openHelpLink } from '@/lib/help/links';

type UnsupportedExchangeWarningProps = {
  /**
   * Help center article behind "Learn more". There is none yet, so the link is
   * left out until one is passed.
   */
  learnMoreUrl?: string;
  className?: string;
};

/**
 * Gray line at the bottom of a crypto deposit address screen: transfers sent
 * from MEXC or KuCoin are not supported. What happens to the funds is behind the
 * question mark, shown on hover and on tap.
 *
 * Text is sized in px because the `text-sm` scale is larger on native.
 */
const UnsupportedExchangeWarning = ({
  learnMoreUrl,
  className,
}: UnsupportedExchangeWarningProps) => (
  <View
    testID="unsupported-exchange-warning"
    className={`w-full flex-row flex-wrap items-center justify-center gap-x-1.5 ${className ?? ''}`}
  >
    <Text className="min-w-0 shrink text-center text-[14px] leading-[18px] text-muted-foreground">
      Don’t deposit from MEXC or KuCoin
    </Text>
    <TooltipPopover
      text="These deposits are not supported. The funds can be frozen and won’t reach your Solid balance."
      analyticsContext="unsupported_exchange_warning"
      side="top"
    />
    {learnMoreUrl ? (
      <Pressable
        accessibilityRole="link"
        onPress={() => openHelpLink(learnMoreUrl)}
        hitSlop={8}
        className="web:hover:opacity-70"
      >
        <Text className="text-[14px] leading-[18px] text-muted-foreground underline">
          Learn more
        </Text>
      </Pressable>
    ) : null}
  </View>
);

export default UnsupportedExchangeWarning;
