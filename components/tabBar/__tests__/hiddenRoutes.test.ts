import { isTabBarHidden } from '@/components/tabBar/hiddenRoutes';

describe('isTabBarHidden', () => {
  it('keeps the bar on ordinary screens', () => {
    expect(isTabBarHidden('index', undefined)).toBe(false);
    expect(isTabBarHidden('card', 'index')).toBe(false);
    expect(isTabBarHidden('card', 'details')).toBe(false);
    expect(isTabBarHidden(undefined, undefined)).toBe(false);
  });

  it('hides the bar on the tabs that own the whole screen', () => {
    expect(isTabBarHidden('settings', undefined)).toBe(true);
    expect(isTabBarHidden('sumsub-kyc', undefined)).toBe(true);
  });

  // These screens pin their next step to the bottom edge, where the bar would sit on top of it.
  // With the bar there, "Continue verification" could not be tapped on Android.
  it.each([
    ['card', 'activate'],
    ['card', 'pending'],
    ['card', 'closed'],
    ['card-onboard', 'country_selection'],
  ])('hides the bar on the card onboarding screen %s/%s', (tabRoute, nestedRoute) => {
    expect(isTabBarHidden(tabRoute, nestedRoute)).toBe(true);
  });

  it('still hides the bar on the screens that already pinned a footer', () => {
    expect(isTabBarHidden('card', 'ready')).toBe(true);
    expect(isTabBarHidden('card', 'closing-withdraw')).toBe(true);
    expect(isTabBarHidden('card', 'new-card')).toBe(true);
  });

  // Card assets and the cashback asset screens bring their own header, list or closing button.
  it.each([
    ['card', 'assets'],
    ['card', 'cashback-asset'],
    ['rewards', 'cashback-asset'],
    ['rewards', 'cashback-rewards'],
    ['rewards', 'cashback-rewards-history'],
  ])('hides the bar on %s/%s', (tabRoute, nestedRoute) => {
    expect(isTabBarHidden(tabRoute, nestedRoute)).toBe(true);
  });
});
