import React from 'react';
import { TextInput } from 'react-native';

import SwapAmountCard from '@/components/Swap/flow/SwapAmountCard';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ fontScale: 1.353 }),
}));
jest.mock('@/components/Send/CrossChain/shared', () => ({ MaxPill: 'MaxPill' }));
jest.mock('@/components/Swap/SwapAssetLogo', () => ({
  __esModule: true,
  default: 'SwapAssetLogo',
}));
jest.mock('@/components/ui/text', () => ({ Text: 'Text' }));
jest.mock('@/lib/swapAssets', () => ({ assetDisplayName: jest.fn() }));
jest.mock('@/lib/utils', () => ({
  cn: (...classes: unknown[]) => classes.filter(Boolean).join(' '),
}));

it('gives larger text room while preserving amount edits and quote precision', () => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  const onChangeText = jest.fn();
  const onPickAsset = jest.fn();
  let tree: ReturnType<typeof create>;
  act(() => {
    tree = create(
      <>
        <SwapAmountCard
          label="You pay"
          value="1000.00"
          asset={undefined}
          onChangeText={onChangeText}
          onPickAsset={onPickAsset}
        />
        <SwapAmountCard
          label="You get"
          value="0.347862"
          asset={undefined}
          onPickAsset={onPickAsset}
        />
      </>,
    );
  });

  try {
    const input = tree.root.findByType(TextInput);
    expect(input.props).toMatchObject({ value: '1,000.00', multiline: true, scrollEnabled: false });
    act(() => {
      input.props.onSelectionChange({ nativeEvent: { selection: { start: 0, end: 8 } } });
      input.props.onChangeText('250');
    });
    expect(onChangeText).toHaveBeenCalledWith('250', true);

    const quote = tree.root
      .findAllByType('Text')
      .find((node: { props: { children: string } }) => node.props.children === '0.347862');
    expect(quote?.props.adjustsFontSizeToFit).toBe(true);
  } finally {
    act(() => tree.unmount());
  }
});
