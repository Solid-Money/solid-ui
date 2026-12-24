import React from 'react';

import EarnPointsSection from '@/components/Rewards/EarnPointsSection';
import { type FullRewardsConfig, type PointsProgramView } from '@/lib/types';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

jest.mock('@/components/ui/text', () => ({ Text: 'Text' }));
// The real module pulls in wagmi, which Jest can't parse; this mirrors it.
jest.mock('@/lib/utils', () => ({
  formatNumber: (value: number, max = 6, min = 2) =>
    new Intl.NumberFormat('en-us', {
      maximumFractionDigits: max,
      minimumFractionDigits: Math.min(value >= 1 ? min : 0, max),
    }).format(value),
}));
jest.mock('@/components/Rewards/RewardBenefit', () => ({
  __esModule: true,
  default: 'RewardBenefit',
}));
jest.mock('@/hooks/useDimension', () => ({ useDimension: () => ({ isScreenMedium: false }) }));
jest.mock('@/hooks/useRewards', () => ({
  useRewardsConfig: () => ({ data: mockConfig, isLoading: false }),
  usePointsProgram: () => ({ data: mockProgram, isLoading: false }),
}));

let mockConfig: FullRewardsConfig | undefined;
let mockProgram: PointsProgramView | undefined;
let root: ReturnType<typeof create>;

const seasonOneProgram = (
  legacy: PointsProgramView['legacy'],
  referral: Partial<PointsProgramView['referral']> = {},
): PointsProgramView =>
  ({
    live: false,
    legacy,
    referral: {
      recurringEnabled: true,
      recurringShare: 0.1,
      boostEnabled: false,
      boostShare: 0,
      boostWindowDays: 0,
      ...referral,
    },
  }) as PointsProgramView;

const titles = (): string[] => {
  act(() => {
    root = create(<EarnPointsSection />);
  });
  return root.root
    .findAllByType('RewardBenefit')
    .map((node: { props: { title: string } }) => node.props.title);
};

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  mockConfig = undefined;
  mockProgram = undefined;
});
afterEach(() => act(() => root?.unmount()));

it('lists only the Season 1 methods that pay when the program answers and the config does not', () => {
  mockProgram = seasonOneProgram(
    { holdingPerUsdPerHour: 0, cardSpendPerUsd: 2, cardBalancePerUsdPerHour: 0, swapPerUsd: 0 },
    { recurringEnabled: false },
  );

  expect(titles()).toEqual(['Spend']);
});

it("names the program's referral share when the config is missing", () => {
  mockProgram = seasonOneProgram({
    holdingPerUsdPerHour: 1,
    cardSpendPerUsd: 0,
    cardBalancePerUsdPerHour: 0,
    swapPerUsd: 0,
  });

  expect(titles()).toEqual(['Save', 'Invite friends']);
  const invite = root.root
    .findAllByType('RewardBenefit')
    .find((node: { props: { title: string } }) => node.props.title === 'Invite friends');
  expect(invite.props.description).toBe('Earn 10% of their daily points');
});

it('falls back to generic rows only when neither source has answered', () => {
  expect(titles()).toEqual(['Save', 'Spend', 'Card balance', 'Invite friends', 'Swap']);
});
