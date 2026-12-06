import EarnTierBalanceCard from '@/components/Earn/EarnTierBalanceCard';
import {
  CardProvider,
  RewardsTier,
  type TierBalanceRouteDto,
  type TierBalanceTrackDto,
  type TierBenefits,
} from '@/lib/types';

import type { ReactNode } from 'react';

const { act, create } = jest.requireActual('react-test-renderer');
const mockDeposit = jest.fn();
const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (...args: unknown[]) => mockPush(...args) } }));
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
jest.mock('@/lib/utils', () => ({
  cn: (...values: unknown[]) => values.filter(Boolean).join(' '),
}));
jest.mock('@/hooks/useTierBalance', () => ({
  useTierBalance: () => ({ balance: mockBalance, relevant: mockRelevant }),
  useAddToEarn: () => mockDeposit,
}));
jest.mock('@/hooks/useRewards', () => ({ useTierBenefits: () => ({ data: mockBenefits }) }));
jest.mock('@/hooks/useCardProvider', () => ({
  useCardProvider: () => ({ provider: mockProvider }),
}));
jest.mock('@/hooks/useCardStatus', () => ({ useCardStatus: () => ({ isSuccess: true }) }));
jest.mock('@/components/ui/text', () => ({ Text: 'Text' }));
jest.mock('@/components/ui/button', () => ({ Button: 'Button' }));
jest.mock('@/components/Card/NewCardDetails/SpendMode/CardBottomSheet', () => ({
  __esModule: true,
  default: ({
    isOpen,
    children,
  }: {
    isOpen: boolean;
    children: (args: { topPadding: number }) => ReactNode;
  }) => (isOpen ? children({ topPadding: 18 }) : null),
}));

const track = (
  tier: RewardsTier.PRIME | RewardsTier.ULTRA,
  thresholdUsd: number,
): TierBalanceTrackDto => ({
  tier,
  thresholdUsd,
  shortfallUsd: thresholdUsd - 5.17,
  status: 'none',
  progressPct: (5.17 / thresholdUsd) * 100,
  daysHeld: 0,
  qualifiesOn: null,
  unlockedAt: null,
  graceEndsAt: null,
  reentryAt: null,
});
const prime = track(RewardsTier.PRIME, 7500);
const ultra = track(RewardsTier.ULTRA, 35000);
const balance = {
  enabled: true,
  currentUsd: 5.17,
  lookbackDays: 30,
  prime,
  ultra,
} as TierBalanceRouteDto;

const benefits = (
  tier: RewardsTier.PRIME | RewardsTier.ULTRA,
  cardCashback: string,
  fxRate: number,
) =>
  ({
    tier,
    cardCashback: { title: cardCashback },
    subscriptionDiscountRate: 10,
    fees: { cardFx: { baseRate: 0.015, rate: fxRate, value: fxRate ? '0.75%' : '0%' } },
  }) as TierBenefits;

let mockBenefits: TierBenefits[];
let mockBalance: TierBalanceRouteDto | null;
let mockRelevant: TierBalanceTrackDto | null;
let mockProvider: CardProvider;
let root: any;

const render = () =>
  act(() => {
    root = create(<EarnTierBalanceCard />);
  });
const text = () =>
  root.root
    .findAllByType('Text')
    .map((node: any) =>
      node.children.filter((child: unknown) => typeof child === 'string').join(''),
    )
    .join(' | ');
const openOffer = () =>
  act(() =>
    root.root
      .findAll((node: any) => node.props.accessibilityState?.expanded === false)[0]
      .props.onPress(),
  );
const pressButton = (label: string) =>
  act(() =>
    root.root
      .findAllByType('Button')
      .find((button: any) => button.findByType('Text').children.includes(label))
      .props.onPress(),
  );

beforeEach(() => {
  jest.useFakeTimers();
  mockBalance = balance;
  mockRelevant = prime;
  mockProvider = CardProvider.WIREX;
  mockBenefits = [benefits(RewardsTier.PRIME, '4%', 0.0075), benefits(RewardsTier.ULTRA, '5%', 0)];
});
afterEach(() => {
  act(() => root?.unmount());
  jest.useRealTimers();
  jest.clearAllMocks();
});

it('opens the linked Prime drawer from the banner and hands off to the existing deposit flow', () => {
  render();
  expect(text()).toContain('Hold $7,500 to unlock Prime | 4% cashback · half the FX fee');
  expect(text()).not.toContain('Deposit to Earn');

  openOffer();
  expect(text()).toContain('$7,494.83 to go, then hold for 30 days');
  expect(text()).toContain('Card FX fee | Half covered');
  pressButton('Deposit to Earn');

  expect(text()).not.toContain('Deposit to Earn');
  expect(mockDeposit).not.toHaveBeenCalled();
  act(() => jest.advanceTimersByTime(250));
  expect(mockDeposit).toHaveBeenCalledWith(prime);
});

it('keeps the actual Ultra offer and omits Wirex FX pricing for Rain cardholders', () => {
  mockRelevant = ultra;
  mockProvider = CardProvider.RAIN;
  render();
  expect(text()).toBe('Hold $35,000 to unlock Ultra | 5% cashback');
  openOffer();
  expect(text()).not.toContain('Card FX fee');
  act(() => root.root.findAllByProps({ accessibilityRole: 'link' })[0].props.onPress());
  expect(mockPush).toHaveBeenCalledWith({
    pathname: '/rewards/benefits',
    params: { tier: 'ultra' },
  });
});

it('shows days held and preserves the ability to close without funding', () => {
  mockRelevant = { ...prime, status: 'building', daysHeld: 12, shortfallUsd: 0 };
  render();
  openOffer();
  expect(text()).toContain('Days held | Goal 30 days | 12');
  expect(text()).not.toContain('Deposit to Earn');
  pressButton('Close');
  expect(text()).not.toContain('Days held');
  expect(mockDeposit).not.toHaveBeenCalled();
});

it('hides the offer without an eligible tier balance track', () => {
  mockRelevant = null;
  mockBalance = null;
  render();
  expect(root.toJSON()).toBeNull();
});
