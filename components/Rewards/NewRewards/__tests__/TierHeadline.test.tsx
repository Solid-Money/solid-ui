import React from 'react';

import { BalanceAmount } from '@/components/BalanceHeadline';
import TierHeadline from '@/components/Rewards/NewRewards/TierHeadline';
import { RewardsTier, type TierTrial } from '@/lib/types';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

jest.mock('expo-image', () => ({ Image: 'Image' }));
jest.mock('@/components/BalanceHeadline', () => ({
  BALANCE_VALUE_STYLE: {},
  BalanceAmount: jest.fn(() => null),
}));
jest.mock('@/components/ui/dialog', () => ({ Dialog: 'Dialog', DialogContent: 'DialogContent' }));
jest.mock('@/components/ui/skeleton', () => 'Skeleton');
jest.mock('@/lib/assets', () => ({ getAsset: jest.fn() }));
jest.mock('@/lib/utils', () => ({ cn: jest.fn(), formatNumber: String }));

it('shows total rewards and keeps active trial details accessible', () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const trial: TierTrial = {
    id: 'prime-trial',
    tier: RewardsTier.PRIME,
    source: 'promotion',
    status: 'active',
    durationDays: 7,
    expiresAt: '2026-12-15T10:00:00Z',
    hoursRemaining: 48,
  };
  let renderer: ReturnType<typeof create>;

  act(() => {
    renderer = create(
      <TierHeadline
        tier={RewardsTier.PRIME}
        points={100}
        trial={trial}
        onPressTier={jest.fn()}
        claim={{ totalUsd: 56.32, onPress: jest.fn() }}
      />,
    );
  });

  try {
    expect(renderer!.root.findByType(BalanceAmount).props).toMatchObject({
      balance: 56.32,
      fitToWidth: true,
    });
    expect(
      renderer!.root.findAllByProps({ accessibilityLabel: 'Total rewards, $56.32' }).length,
    ).toBeGreaterThan(0);
    expect(
      renderer!.root.findAllByProps({
        accessibilityLabel: 'Prime trial, 2d 0h left. Tap for details.',
      }).length,
    ).toBeGreaterThan(0);
  } finally {
    act(() => renderer!.unmount());
  }
});
