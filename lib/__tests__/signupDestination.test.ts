import { Platform } from 'react-native';

import { path } from '@/constants/path';

const state: { redirectFrom: string | null; setRedirectFrom: (to: string | null) => void } = {
  redirectFrom: null,
  setRedirectFrom: to => {
    state.redirectFrom = to;
  },
};

jest.mock('@/store/useUserStore', () => ({ useUserStore: { getState: () => state } }));

const load = (): typeof import('../signupDestination') => {
  let loaded!: typeof import('../signupDestination');
  jest.isolateModules(() => {
    // Has a `Platform` of its own in here.
    require('react-native').Platform.OS = Platform.OS;
    loaded = require('../signupDestination');
  });
  return loaded;
};

describe('where a finished sign-up goes', () => {
  const { OS } = Platform;

  beforeEach(() => {
    state.redirectFrom = null;
    Platform.OS = 'web';
  });
  afterAll(() => {
    Platform.OS = OS;
  });

  it('gives the remounted screen the page the sign-up was going to, not home', () => {
    const { finishSignup, signupDestination } = load();
    state.redirectFrom = '/ai-api-3/account';

    finishSignup();

    expect(state.redirectFrom).toBeNull();
    expect(signupDestination(1_000)).toBe('/ai-api-3/account');
    // Storing the account remounts the app, and the new screen asks again.
    expect(signupDestination(1_400)).toBe('/ai-api-3/account');
  });

  it('goes home on the web and to the notification step in the app', () => {
    const web = load();
    web.finishSignup();
    expect(web.signupDestination()).toBe(String(path.HOME));

    Platform.OS = 'ios';
    const app = load();
    app.finishSignup();
    expect(app.signupDestination()).toBe(String(path.NOTIFICATIONS));
  });

  it('does not replay the move for someone who comes back later', () => {
    Platform.OS = 'ios';
    const { finishSignup, signupDestination } = load();
    finishSignup();

    expect(signupDestination(1_000)).toBe(String(path.NOTIFICATIONS));
    expect(signupDestination(60_000)).toBe(String(path.HOME));
  });

  it('is over soon after, so that the next sign-up is not taken for this one', () => {
    const { finishSignup, isSignupGoingTo, signupDestination } = load();
    state.redirectFrom = '/ai-api-3/account';
    finishSignup();
    signupDestination(1_000);

    expect(isSignupGoingTo('/ai-api-3/account', 1_400)).toBe(true);
    expect(isSignupGoingTo(String(path.HOME), 1_400)).toBe(false);
    expect(isSignupGoingTo('/ai-api-3/account', 60_000)).toBe(false);
  });

  it('sends someone who already had an account where they were going, once', () => {
    const { signupDestination } = load();
    state.redirectFrom = '/ai';

    expect(signupDestination()).toBe('/ai');
    expect(signupDestination()).toBe(String(path.HOME));
  });
});
