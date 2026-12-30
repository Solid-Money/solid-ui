import React from 'react';

import SignupCreating from '@/app/signup/creating';
import { emailSignUp } from '@/lib/api';
import { signupStart, useSignupFlowStore } from '@/store/useSignupFlowStore';
import { useUserStore } from '@/store/useUserStore';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

/** Where sign-up ends, on the real stores: they are what moves the page. */
const mockRouter = { push: jest.fn(), replace: jest.fn() };
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, router: {} }));
jest.mock('react-native-css-interop/jsx-runtime', () => jest.requireActual('react/jsx-runtime'));
jest.mock('react-native', () => ({
  Platform: { OS: 'web' },
  View: 'View',
  ActivityIndicator: 'ActivityIndicator',
}));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { createAnimatedComponent: (component: unknown) => component },
  Easing: {},
  useAnimatedProps: () => ({}),
  useSharedValue: (value: unknown) => ({ value }),
  withRepeat: jest.fn(),
  withTiming: jest.fn(),
}));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'SafeAreaView' }));
jest.mock('react-native-svg', () => ({ __esModule: true, default: 'Svg', Path: 'Path' }));
jest.mock('@sentry/react-native', () => ({ captureException: jest.fn() }));
jest.mock('@/assets/images/info-error', () => 'InfoError');
jest.mock('@/components/AiApi/AiApiPrimitives', () => ({ AI_API_BRAND: '#fff' }));
jest.mock('@/components/AiApi/keyFirst/AiKeyAccountLayout', () => ({
  __esModule: true,
  default: 'AiKeyAccountLayout',
  AiKeyBadge: 'AiKeyBadge',
  AiKeyTitle: 'AiKeyTitle',
  useIsAiKeySignup: () => true,
}));
jest.mock('@/components/ui/button', () => ({ Button: 'Button' }));
jest.mock('@/components/ui/text', () => ({ Text: 'Text' }));
jest.mock('@/constants/errors', () => ({ EMAIL_DOMAIN_NOT_ALLOWED_MESSAGE: '' }));
jest.mock('@/hooks/useUser', () => ({ __esModule: true, default: () => ({}) }));
jest.mock('@/lib/analytics', () => ({ track: jest.fn(), trackIdentity: jest.fn() }));
jest.mock('@/lib/api', () => ({ emailSignUp: jest.fn(), initSignupOtp: jest.fn() }));
jest.mock('@/lib/attribution', () => ({ getAttributionChannel: () => 'direct' }));
jest.mock('@/lib/config', () => ({ USER: { storageKey: 'user' } }));
jest.mock('@/lib/gtm', () => ({ pushSignUp: jest.fn() }));
jest.mock('@/lib/mmvkStorage', () => ({
  __esModule: true,
  default: () => ({ getItem: () => null, setItem: () => undefined, removeItem: () => undefined }),
}));
jest.mock('@/lib/reviewerAccess', () => ({ isSharedReviewAccessEmail: () => false }));
jest.mock('@/lib/types', () => ({ Status: { IDLE: 'idle' } }));
jest.mock('@/lib/utils/signupAccountCreation', () => ({}));
jest.mock('@/lib/utils/userFacingError', () => ({}));
jest.mock('@/lib/errors/sanitize', () => ({}));
jest.mock('@/store/useAttributionStore', () => {
  const state = {
    _hasHydrated: true,
    getAttributionForEvent: () => ({}),
    clearReferralAttribution: () => undefined,
  };
  const useAttributionStore: any = (select: any) => select(state);
  useAttributionStore.getState = () => state;
  return { useAttributionStore };
});
jest.mock('@/store/useReferralStore', () => ({
  useReferralStore: { getState: () => ({ clearReferralCode: () => undefined }) },
}));

const ACCOUNT = '/ai-api-3/account';
let tree: any;
const open = async () => {
  await act(async () => {
    tree = create(<SignupCreating />);
  });
  await act(async () => void (await new Promise(done => setTimeout(done, 20))));
};

beforeEach(() => {
  jest.clearAllMocks();
  useSignupFlowStore.getState().reset();
  useSignupFlowStore.setState({
    email: 'maya@example.com',
    username: 'maya',
    verificationToken: 'token',
    challenge: 'challenge',
    attestation: {},
  });
  useUserStore.setState({ users: [], redirectFrom: null, _hasHydrated: true });
  (emailSignUp as jest.Mock).mockResolvedValue({ _id: 'maya', safeAddress: '0x1' });
});
afterEach(async () => {
  await act(async () => tree?.unmount());
});

it('ends where sign-up began, through the rebuild that a new passkey causes', async () => {
  useUserStore.setState({ redirectFrom: ACCOUNT });
  await open();
  expect(emailSignUp).toHaveBeenCalledTimes(1);
  expect(useUserStore.getState().users).toHaveLength(1);
  expect(mockRouter.replace).toHaveBeenLastCalledWith(ACCOUNT);
  await act(async () => tree.unmount());
  mockRouter.replace.mockClear();
  await open();
  expect(emailSignUp).toHaveBeenCalledTimes(1);
  expect(mockRouter.replace.mock.calls).toEqual([[ACCOUNT]]);
});

it('goes Home when sign-up began nowhere in particular', async () => {
  await open();
  expect(new Set(mockRouter.replace.mock.calls.flat())).toEqual(new Set(['/']));
});

it('sends someone who already has an account on, without making another', async () => {
  useUserStore.setState({
    users: [{ userId: 'maya', selected: true }] as any,
    redirectFrom: ACCOUNT,
  });
  await open();
  expect(emailSignUp).not.toHaveBeenCalled();
  expect(mockRouter.replace.mock.calls).toEqual([[ACCOUNT]]);
});

it('begins again where it began, once a reload has lost the verified email', async () => {
  useSignupFlowStore.setState({ verificationToken: '' });
  expect(signupStart()).toBe('/signup/email');
  useSignupFlowStore.getState().setFromAiKey(true);
  await open();
  expect(mockRouter.replace.mock.calls).toEqual([[ACCOUNT]]);
  // A sign-up from anywhere else starts from nothing.
  useSignupFlowStore.getState().reset();
  expect(signupStart()).toBe('/signup/email');
});
