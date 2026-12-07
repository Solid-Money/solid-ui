import React from 'react';

import { BalanceAmount } from '@/components/BalanceHeadline';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ fontScale: mockFontScale }),
}));
jest.mock('@/components/CountUp', () => ({ __esModule: true, default: 'CountUp' }));
jest.mock('@/components/ui/text', () => ({ Text: 'Text' }));

it('fits the full currency amount as one value at larger text sizes', () => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  let tree: ReturnType<typeof create>;

  act(() => {
    tree = create(<BalanceAmount balance={11090.33} symbol="€" />);
  });
  try {
    expect(tree.root.findByType('CountUp').props).toMatchObject({ count: 11090.33, prefix: '€' });

    mockFontScale = 3.571;
    act(() => tree.update(<BalanceAmount balance={11090.33} symbol="€" />));
    expect(tree.root.findByType('Text').props).toMatchObject({
      children: '€11,090.33',
      adjustsFontSizeToFit: true,
    });

    act(() => tree.update(<BalanceAmount balance={0.5} symbol="€" />));
    expect(tree.root.findByType('Text').props.children).toBe('€0.50');
  } finally {
    mockFontScale = 1;
    act(() => tree.unmount());
  }
});
