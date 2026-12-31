import React from 'react';
import { Platform } from 'react-native';
import { ExpoRoot, router, Tabs, useNavigationContainerRef, usePathname } from 'expo-router';

import EarnLayout from '@/app/(protected)/(tabs)/earn/_layout';
import BtcYield from '@/app/(protected)/(tabs)/earn/btc-yield';
import { earnYieldProductPath, openYieldProduct } from '@/components/Earn/yieldProducts';
import SavingsScreenNew from '@/components/Savings/NewSavings/SavingsScreenNew';
import { VaultType } from '@/lib/types';

const { act, create } = jest.requireActual('react-test-renderer');
jest.mock('@/components/Savings/NewSavings/SavingsScreenNew', () => () => null);
jest.mock('@/lib/wagmi', () => ({}));

const NavigationProbe = (_props: {
  navigation: ReturnType<typeof useNavigationContainerRef>;
  pathname: string;
}) => null;

function TabLayout() {
  return (
    <>
      <NavigationProbe navigation={useNavigationContainerRef()} pathname={usePathname()} />
      <Tabs backBehavior="history">
        <Tabs.Screen name="earn" />
        <Tabs.Screen name="savings" options={{ href: null }} />
      </Tabs>
    </>
  );
}

const EmptyPage = () => null;
const routes: Record<string, React.ComponentType> = {
  './_layout.tsx': TabLayout,
  './earn/_layout.tsx': EarnLayout,
  './earn/index.tsx': EmptyPage,
  './earn/btc-yield.tsx': BtcYield,
  './earn/stocks/index.tsx': EmptyPage,
  './earn/stocks/[ticker].tsx': EmptyPage,
  './savings.tsx': EmptyPage,
};
const context = Object.assign((key: string) => ({ default: routes[key] }), {
  keys: () => Object.keys(routes),
  resolve: (key: string) => key,
  id: 'btc-yield-test-routes',
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it('pushes BTC Yield above Earn on the iOS stack and pops back to Earn', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  jest.useFakeTimers();
  let renderer: ReturnType<typeof create>;

  await act(async () => {
    renderer = create(<ExpoRoot context={context} location={new URL('solid:///earn')} />);
  });

  try {
    const currentNavigation = () => renderer.root.findByType(NavigationProbe).props;
    expect(currentNavigation().pathname).toBe('/earn');
    await act(async () => router.push(earnYieldProductPath(VaultType.BTC)));

    const { navigation, pathname } = currentNavigation();
    expect(pathname).toBe('/earn/btc-yield');
    const rootState = navigation.getRootState();
    expect(rootState.routes[rootState.index].state).toMatchObject({
      type: 'tab',
      index: 0,
      routes: [
        {
          name: 'earn',
          state: { type: 'stack', index: 1, routes: [{ name: 'index' }, { name: 'btc-yield' }] },
        },
        { name: 'savings' },
      ],
    });
    expect(renderer.root.findByType(SavingsScreenNew).props.vault).toBe(VaultType.BTC);

    await act(async () => router.back());
    expect(currentNavigation().pathname).toBe('/earn');
  } finally {
    await act(async () => renderer.unmount());
  }
});

it.each(['android', 'web'] as const)('keeps the Savings link for BTC Yield on %s', platform => {
  jest.replaceProperty(Platform, 'OS', platform);
  expect(earnYieldProductPath(VaultType.BTC)).toEqual({
    pathname: '/savings',
    params: { vault: VaultType.BTC },
  });
});

it('preserves the existing BTC link for entry points outside Earn on iOS', () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  expect(openYieldProduct(VaultType.BTC)).toEqual({
    pathname: '/savings',
    params: { vault: VaultType.BTC },
  });
});
