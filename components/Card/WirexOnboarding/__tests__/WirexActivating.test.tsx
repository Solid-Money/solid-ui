import React from 'react';

import { WirexActivating } from '@/components/Card/WirexOnboarding/WirexActivating';
import { Button } from '@/components/ui/button';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { track } from '@/lib/analytics';

const { act, create } = jest.requireActual('react-test-renderer');

jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
jest.mock('@/lib/assets', () => ({ getAsset: () => 1 }));
jest.mock('@/components/PageLayout', () => {
  const { View } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: ({ children }: { children: unknown }) => <View>{children}</View>,
  };
});
jest.mock('@/components/Card/CardStatusPage', () => {
  const { View } = jest.requireActual('react-native');
  return { CardStatusPanel: ({ children }: { children: unknown }) => <View>{children}</View> };
});
jest.mock('@/components/Card/MainCurrency/icons', () => ({ TickIcon: 'TickIcon' }));
jest.mock('@/components/Card/WirexOnboarding/OnboardingStepper', () => ({
  OnboardingStepper: 'OnboardingStepper',
}));
jest.mock('@/components/ui/back-button', () => ({ BackButton: 'BackButton' }));
jest.mock('@/components/ui/button', () => ({ Button: 'Button' }));
jest.mock('@/components/ui/text', () => ({ Text: 'Text' }));

const items = [{ label: 'Creating your card…', state: 'active' as const }];

describe('WirexActivating', () => {
  // The tab bar is hidden on this screen and it has no back button, so the wait on the issuer
  // (which can last) needs its own way back to Home.
  it('offers Go to Home when the caller passes a way out', () => {
    const onGoHome = jest.fn();
    let root: ReturnType<typeof create>;
    act(() => {
      root = create(<WirexActivating items={items} onGoHome={onGoHome} />);
    });

    const button = root.root.findByType(Button);
    act(() => button.props.onPress());

    expect(onGoHome).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith(TRACKING_EVENTS.CARD_ONBOARDING_CTA_PRESSED, {
      step: 'activating',
      cta: 'go_home',
    });
    act(() => root.unmount());
  });

  it('has no exit while the activation itself is running', () => {
    let root: ReturnType<typeof create>;
    act(() => {
      root = create(<WirexActivating items={items} />);
    });

    expect(root.root.findAllByType(Button)).toHaveLength(0);
    act(() => root.unmount());
  });
});
