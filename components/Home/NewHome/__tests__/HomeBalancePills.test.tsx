import React from 'react';

import HomeBalancePills from '@/components/Home/NewHome/HomeBalancePills';
import { TabSummaryBadgeRow, TabSummaryHeadline } from '@/components/TabSummary';
import { Text } from '@/components/ui/text';
import { useCardCredit } from '@/hooks/useCardCredit';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

jest.mock('@/components/CardCredit/CardCreditSheet', () => () => null);
jest.mock('@/components/Referral/v4/ReferV4Primitives', () => ({ ReferIcon: () => null }));
jest.mock('@/components/ui/skeleton', () => () => null);
jest.mock('@/components/ui/text', () => ({ Text: 'Text' }));
jest.mock('@/hooks/useCardCredit', () => ({ useCardCredit: jest.fn() }));
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
jest.mock('@/lib/utils', () => ({ cn: jest.fn() }));

test.each([
  { dailyYield: 0.001, availableUsd: 0, expectedRows: 0 },
  { dailyYield: 0.05, availableUsd: 0, expectedRows: 1 },
  { dailyYield: 0.001, availableUsd: 10, expectedRows: 1 },
  { dailyYield: 0.05, availableUsd: 10, expectedRows: 1 },
])(
  'renders $expectedRows badge rows for yield $dailyYield and credit $availableUsd',
  ({ dailyYield, availableUsd, expectedRows }) => {
    jest.mocked(useCardCredit).mockReturnValue({
      data: { availableUsd, spendable: true },
    } as ReturnType<typeof useCardCredit>);

    let tree: ReturnType<typeof create>;
    act(() => {
      tree = create(
        <TabSummaryHeadline
          label={<Text>Balance</Text>}
          value={<Text>€53.63</Text>}
          badgeRow={<HomeBalancePills dailyYield={dailyYield} canHaveCardCredit />}
        />,
      );
    });

    expect(tree.root.findAllByType(TabSummaryBadgeRow)).toHaveLength(expectedRows);
    act(() => tree.unmount());
  },
);
