import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { openHelpLink } from '@/lib/help/links';
import { CircleAlert } from '@/lib/icons/CircleAlert';

type MexcDepositWarningProps = {
  /**
   * Help center article behind "Learn more". There is none yet, so the link is
   * left out until one is passed.
   */
  learnMoreUrl?: string;
  className?: string;
};

/**
 * Red warning card above a crypto deposit address: transfers sent from MEXC are
 * not supported, can be frozen, and never reach the user's Solid balance.
 */
const MexcDepositWarning = ({ learnMoreUrl, className }: MexcDepositWarningProps) => (
  <View
    testID="mexc-deposit-warning"
    // Not `cn`: `@/lib/utils` loads wagmi, which the rhino.fi address screen
    // otherwise never imports.
    className={`w-full flex-row gap-x-3 rounded-2xl border border-destructive/30 bg-destructive/10 p-4 ${className ?? ''}`}
  >
    <CircleAlert size={20} className="mt-0.5 text-destructive" />
    <View className="min-w-0 flex-1 items-start gap-y-1">
      <Text className="text-base font-semibold text-white">Don’t deposit from MEXC</Text>
      <Text className="text-sm text-muted-foreground">
        Deposits sent from MEXC are not supported. The funds can be frozen and won’t reach your
        Solid balance.
      </Text>
      {learnMoreUrl ? (
        <Pressable
          accessibilityRole="link"
          onPress={() => openHelpLink(learnMoreUrl)}
          hitSlop={8}
          className="mt-1 web:hover:opacity-70"
        >
          <Text className="text-sm font-medium text-destructive underline">Learn more</Text>
        </Pressable>
      ) : null}
    </View>
  </View>
);

export default MexcDepositWarning;
