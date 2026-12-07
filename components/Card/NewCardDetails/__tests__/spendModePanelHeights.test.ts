import { createElement } from 'react';
import { StyleSheet } from 'react-native';

import {
  SpendModeBalancePanel,
  SpendModeCreditPanel,
} from '@/components/Card/NewCardDetails/SpendMode/SpendModePanels';

import type { SpendableAssetRow } from '@/components/Card/NewCardDetails/SpendMode/useSpendableAssetRows';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ fontScale: mockFontScale }),
}));
jest.mock('@/components/ui/text', () => ({ Text: 'Text' }));
jest.mock('@/lib/assets', () => ({ getAsset: jest.fn() }));

const rows: SpendableAssetRow[] = Array.from({ length: 6 }, (_, index) => ({
  key: String(index),
  icon: 'sousd',
  name: 'soUSD',
  subtitle: 'USD Yield on Base',
  detail: '120.60 soUSD',
  value: '$131.74',
  amount: 120.6,
  usd: 131.74,
  isDollar: true,
}));

let tree: ReturnType<typeof create>;

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  mockFontScale = 1;
});

afterEach(() => {
  act(() => tree.unmount());
});

describe('balance panel', () => {
  it('keeps Edit order reachable with an empty order and lets it wrap below the title', () => {
    const onEditOrder = jest.fn();
    act(() => {
      tree = create(createElement(SpendModeBalancePanel, { balance: '$0', rows: [], onEditOrder }));
    });

    const editOrder = tree.root.findAllByProps({ accessibilityLabel: 'Edit spend order' })[0];
    expect(StyleSheet.flatten(editOrder.props.style).position).toBeUndefined();
    expect(StyleSheet.flatten(editOrder.parent.props.style)).toMatchObject({ flexWrap: 'wrap' });
    act(() => editOrder.props.onPress());
    expect(onEditOrder).toHaveBeenCalledTimes(1);
  });

  it('uses the sheet scroll for long lists when text is enlarged', () => {
    act(() => {
      tree = create(createElement(SpendModeBalancePanel, { balance: '$790.44', rows }));
    });
    expect(tree.root.findAllByProps({ nestedScrollEnabled: true }).length).toBeGreaterThan(0);

    mockFontScale = 1.35;
    act(() => {
      tree.update(createElement(SpendModeBalancePanel, { balance: '$790.44', rows }));
    });
    expect(tree.root.findAllByProps({ nestedScrollEnabled: true })).toHaveLength(0);
    expect(
      tree.root
        .findAllByType('Text')
        .filter((node: { children: string[] }) => node.children.includes('120.60 soUSD')),
    ).toHaveLength(rows.length);
  });
});

describe('credit panel', () => {
  it('lets the borrowed summary grow and keeps the footer in the same button', () => {
    const onViewDetails = jest.fn();
    act(() => {
      tree = create(
        createElement(SpendModeCreditPanel, {
          borrowed: '$400',
          creditLimit: '$1,000',
          borrowApy: '4.00%',
          borrowedProgress: 0.4,
          risk: 'none',
          hasDebt: true,
          onViewDetails,
        }),
      );
    });

    expect(
      tree.root.findAllByType('Text').map((node: { children: string[] }) => node.children.join('')),
    ).toEqual(['Borrowed', 'Healthy', '$400 / $1,000', 'at 4.00% APY', 'View Credit details']);
    const detailsButton = tree.root.findAllByProps({
      accessibilityLabel: 'Borrowed $400 of $1,000 at 4.00% APY. Healthy. View Credit details',
    })[0];
    expect(detailsButton.props.accessibilityRole).toBe('button');
    expect(StyleSheet.flatten(detailsButton.props.style).height).toBeUndefined();
    act(() => detailsButton.props.onPress());
    expect(onViewDetails).toHaveBeenCalledTimes(1);
  });
});
