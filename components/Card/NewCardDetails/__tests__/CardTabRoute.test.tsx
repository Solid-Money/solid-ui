import React from 'react';
import { Redirect } from 'expo-router';

import Card from '@/app/(protected)/(tabs)/card';
import { path } from '@/constants/path';

const { act, create } = jest.requireActual('react-test-renderer');
const mockAccess = { hasFeature: false, ready: true };
let mockLegacyEntry: string | undefined;

jest.mock('expo-router', () => ({
  Redirect: 'Redirect',
  router: { push: jest.fn() },
  useLocalSearchParams: () => ({ legacyEntry: mockLegacyEntry }),
}));
jest.mock('@/components/Card/NewCardDetails/CardTabScreen', () => 'CardTabScreen');
jest.mock('@/components/Card/NewCardDetails/NewCardArt', () => 'NewCardArt');
jest.mock('@/components/PageLayout', () => 'PageLayout');
jest.mock('@/components/ui/text', () => ({ Text: 'Text' }));
jest.mock('@/hooks/useCardStatus', () => ({
  useCardStatus: () => ({ data: { status: 'ACTIVE' }, isLoading: false }),
}));
jest.mock('@/hooks/useFeatureAccess', () => ({ useUiRefreshAccess: () => mockAccess }));
jest.mock('@/store/useUserStore', () => ({
  useUserStore: (select: (state: unknown) => string) =>
    select({ users: [{ selected: true, userId: 'test' }] }),
}));
jest.mock('@/lib/utils', () => ({
  canReplaceClosedCard: () => false,
  getActiveCardRoute: () => ({ pathname: '/', params: { screen: 'card-info' } }),
  hasCard: () => true,
  hasCardStatusWithRainApplication: () => false,
  hasPendingCard: () => false,
}));
jest.mock('@/lib/utils/kyc/verificationProgress', () => ({ isKycAwaitingDecision: () => false }));
jest.mock('@/lib/utils/rainSunset', () => ({
  routesToClosedCard: () => false,
  routesToNewCard: () => false,
}));

let root: any;

const render = () => {
  act(() => {
    root = create(<Card />);
  });
};

beforeEach(() => {
  mockAccess.hasFeature = false;
  mockAccess.ready = true;
  mockLegacyEntry = undefined;
});

afterEach(() => act(() => root?.unmount()));

it('keeps the existing card route for accounts outside the pilot', () => {
  render();
  expect(root.root.findByType(Redirect).props.href).toEqual(path.CARD_INFO);
  expect(root.root.findAllByType('CardTabScreen')).toHaveLength(0);
});

it('waits for access when a signed-in user opens the Card route directly', () => {
  mockAccess.ready = false;
  render();
  expect(root.root.findByType('PageLayout').props.isLoading).toBe(true);
  expect(root.root.findAllByType('CardTabScreen')).toHaveLength(0);
});

it('renders the new tab when the server grants access', () => {
  mockAccess.hasFeature = true;
  render();
  expect(root.root.findAllByType('CardTabScreen')).toHaveLength(1);
});

it('continues to resolve old onboarding links for pilot users', () => {
  mockAccess.hasFeature = true;
  mockLegacyEntry = '1';
  render();
  expect(root.root.findByType(Redirect).props.href).toEqual(path.CARD_INFO);
});
