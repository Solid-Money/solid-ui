import React from 'react';

import { WalletTopUpRegionUnavailable } from '@/components/WalletTopUp/WalletTopUpRegionUnavailable';
import { DEPOSIT_MODAL } from '@/constants/modals';
import { useWalletTopUpStore } from '@/store/useWalletTopUpStore';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

/**
 * "No Apple Pay top-ups in your region yet": the top-up row's screen for a user
 * whose country Wirex does not serve. It is the shared region screen, given the
 * country the backend named, the wallet the row offered and where to go next.
 */

jest.mock('@/components/RegionUnavailable', () => ({
  RegionGlowHero: 'RegionGlowHero',
  RegionUnavailableView: 'RegionUnavailableView',
}));
jest.mock('@/components/WalletTopUp/WalletTopUpIcon', () => 'WalletTopUpIcon');
jest.mock('@/components/WalletTopUp/WalletTopUpNavigation', () => ({
  useWalletTopUpNavigation: () => mockNavigate,
}));

const mockNavigate = jest.fn();

let root: any;
const render = (onBack: () => void) => {
  act(() => {
    root = create(<WalletTopUpRegionUnavailable onBack={onBack} />);
  });
};
const view = () => root.root.findByType('RegionUnavailableView').props;

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
  useWalletTopUpStore.getState().reset();
});

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
});

it('shows the shared region screen for the wallet top-up, naming the wallet and the country', () => {
  useWalletTopUpStore.getState().start('google_pay', 'card_fund', 'IL');
  const onBack = jest.fn();
  render(onBack);

  expect(view()).toMatchObject({
    product: 'wallet_topup',
    title: 'No Google Pay top-ups in your region yet',
    geo: { countryCode: 'IL', countryName: 'Israel', detectionSource: 'kyc' },
    source: 'wallet_topup_card_fund',
    topOffset: 7,
  });
  // No country picker: the country is the one Wirex verified, not the user's pick.
  expect(view().onChangeCountry).toBeUndefined();
  // The wallet's mark on the USD screen's glow and disc.
  const hero = view().hero;
  expect(hero.type).toBe('RegionGlowHero');
  expect(hero.props.children.type).toBe('WalletTopUpIcon');
  expect(hero.props.children.props).toEqual({ method: 'google_pay', size: 97 });

  act(() => view().onBack());
  expect(onBack).toHaveBeenCalledTimes(1);
  act(() => view().onContinue());
  expect(mockNavigate).toHaveBeenCalledWith(DEPOSIT_MODAL.CLOSE);
});

it('holds still while the store is reset under it, as closing does', () => {
  useWalletTopUpStore.getState().start('google_pay', 'deposit', 'IL');
  const onBack = jest.fn();
  render(onBack);
  const geo = view().geo;

  act(() => useWalletTopUpStore.getState().reset());
  act(() => root.update(<WalletTopUpRegionUnavailable onBack={onBack} />));

  // The same geo object: the screen logs the lead once per geo it is given.
  expect(view().geo).toBe(geo);
  expect(view().title).toBe('No Google Pay top-ups in your region yet');
  expect(onBack).not.toHaveBeenCalled();
});

it('goes back to the row, once, when reached without a country', () => {
  useWalletTopUpStore.getState().start('apple_pay', 'deposit');
  const onBack = jest.fn();
  render(onBack);

  expect(root.root.findAllByType('RegionUnavailableView')).toHaveLength(0);
  expect(onBack).toHaveBeenCalledTimes(1);

  act(() => root.update(<WalletTopUpRegionUnavailable onBack={() => onBack()} />));
  expect(onBack).toHaveBeenCalledTimes(1);
});

it('leaves the country name out for a code the list does not know, and still shows', () => {
  useWalletTopUpStore.getState().start('apple_pay', 'deposit', 'ZZ');
  render(jest.fn());
  // The lead is recorded by code; the name is only a convenience.
  expect(view().geo).toEqual({
    countryCode: 'ZZ',
    countryName: undefined,
    detectionSource: 'kyc',
  });
});
