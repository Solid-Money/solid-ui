import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { CardStatusPanel } from '@/components/Card/CardStatusPage';
import { TickIcon } from '@/components/Card/MainCurrency/icons';
import {
  CardWaitingHero,
  WirexOnboardingLayout,
} from '@/components/Card/WirexOnboarding/WirexOnboardingLayout';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { track } from '@/lib/analytics';

export type ActivationItemState = 'done' | 'active' | 'pending';

export interface ActivationItem {
  label: string;
  /** Shown instead of the label once the item is done ("Card turned on"). */
  doneLabel?: string;
  state: ActivationItemState;
}

const ItemIcon = ({ state }: { state: ActivationItemState }) => {
  if (state === 'done') return <TickIcon />;
  if (state === 'active') {
    return (
      <View className="h-5 w-5 items-center justify-center">
        <ActivityIndicator size="small" color="#94F27F" />
      </View>
    );
  }
  return <View className="h-5 w-5 rounded-full border border-white/20" />;
};

/**
 * "Activating your card" (Figma 6 · Activating): what the Activate tap is doing, one line per
 * piece of it — the card approval, the euro approval when euro was picked, and the card itself —
 * so the wait after the passkey reads as progress rather than a frozen button.
 *
 * `onGoHome` adds a "Go to Home" button under the list. It is for the wait on the issuer alone
 * (the card is ordered, nothing is being signed), which can last: the tab bar is hidden on these
 * screens and there is no back button, so without it that wait has no way out. Leave it off while
 * the activation itself is running.
 */
export function WirexActivating({
  items,
  onGoHome,
}: {
  items: ActivationItem[];
  onGoHome?: () => void;
}) {
  useEffect(() => {
    track(TRACKING_EVENTS.CARD_ONBOARDING_STEP_VIEWED, { step: 'activating' });
  }, []);

  return (
    <WirexOnboardingLayout
      step={3}
      hideBack
      footer={
        onGoHome ? (
          <Button
            variant="secondary"
            className="h-[50px] w-full rounded-[30px] border-0"
            onPress={() => {
              track(TRACKING_EVENTS.CARD_ONBOARDING_CTA_PRESSED, {
                step: 'activating',
                cta: 'go_home',
              });
              onGoHome();
            }}
          >
            <Text className="text-base font-semibold text-white">Go to Home</Text>
          </Button>
        ) : undefined
      }
    >
      <CardStatusPanel title="Activating your card" image={<CardWaitingHero />}>
        <View className="mt-3 items-center">
          <View className="gap-3.5">
            {items.map(item => (
              <View key={item.label} className="flex-row items-center gap-2.5">
                <ItemIcon state={item.state} />
                <Text
                  className={`text-[15px] ${
                    item.state === 'done' ? 'text-white/90' : 'text-white/60'
                  }`}
                >
                  {item.state === 'done' ? (item.doneLabel ?? item.label) : item.label}
                </Text>
              </View>
            ))}
          </View>
        </View>
      </CardStatusPanel>
    </WirexOnboardingLayout>
  );
}

export default WirexActivating;
