import React from 'react';
import { View } from 'react-native';

import NewCardArt from '@/components/Card/NewCardDetails/NewCardArt';
import { RewardsTier } from '@/lib/types';

const { act, create } = jest.requireActual('react-test-renderer');

jest.mock('expo-image', () => ({ Image: 'CardImage' }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'GlassRim' }));
jest.mock('@/components/ui/text', () => ({ Text: 'Text' }));
jest.mock('@/lib/assets', () => ({ getAsset: (path: string) => path }));

it.each([RewardsTier.CORE, RewardsTier.PRIME, RewardsTier.ULTRA])(
  'uses the %s artwork on both faces',
  tier => {
    let root: ReturnType<typeof create>;
    act(() => {
      root = create(<NewCardArt tier={tier} last4="6483" measuredWidth={430.5} />);
    });
    const images = root.root.findAllByType('CardImage');
    expect(images[0].props.source).toBe(`images/visa-platinum/${tier}.webp`);
    expect(images[1].props).toMatchObject({ source: images[0].props.source, blurRadius: 5 });

    act(() => {
      root.update(<NewCardArt tier={tier} overlay={<View testID="revealed-details" />} />);
    });
    expect(root.root.findByType('CardImage').props.source).toBe(
      `images/visa-platinum/${tier}-back.webp`,
    );
    expect(root.root.findAllByProps({ testID: 'revealed-details' }).length).toBeGreaterThan(0);
    act(() => root.unmount());
  },
);
