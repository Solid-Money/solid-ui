import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import AiApi3Account from '@/app/ai-api-3/account';
import { setBrowserAiKey } from '@/lib/aiKeyBrowser';
import { emailExists, initSignupOtp, verifySignupOtp } from '@/lib/api';
import { saveAiKeyToAccount } from '@/lib/api/ai-api';
import { fetchAiKeyOverview } from '@/lib/api/ai-key';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

/** `/ai-api-3/account`: from a key to an account that has it. */
const mockRouter = { push: jest.fn(), replace: jest.fn() };
const mockLogin = jest.fn();
let mockUser: any;
let mockFlow: any;
let mockFocused = true;

jest.mock('expo-router', () => ({
  router: {
    push: (...a: any[]) => mockRouter.push(...a),
    replace: (...a: any[]) => mockRouter.replace(...a),
  },
  Redirect: 'Redirect',
  Link: 'Link',
  useIsFocused: () => mockFocused,
}));
jest.mock('expo-router/head', () => () => null);
jest.mock('@/lib/aiApiCredits', () => ({ CAN_BUY_AI_API_CREDITS: true }));
jest.mock('@/lib/types', () => ({ Status: { PENDING: 'pending', IDLE: 'idle' } }));
jest.mock('@/lib/utils', () => ({
  cn: (...classes: unknown[]) => classes.filter(Boolean).join(' '),
  withRefreshToken: (call: () => unknown) => call(),
}));
jest.mock('@/store/useUserStore', () => {
  const useUserStore: any = (select: any) => select(mockUser);
  useUserStore.getState = () => mockUser;
  return { useUserStore };
});
jest.mock('@/store/useSignupFlowStore', () => {
  const useSignupFlowStore: any = (select: any) => select(mockFlow);
  useSignupFlowStore.getState = () => mockFlow;
  return { useSignupFlowStore };
});
jest.mock('@/hooks/useUser', () => ({
  __esModule: true,
  default: () => ({ handleLogin: mockLogin }),
}));
jest.mock('@/hooks/usePrefetchBotProtection', () => ({ usePrefetchBotProtection: jest.fn() }));
jest.mock('@/lib/api', () => ({
  emailExists: jest.fn(),
  initSignupOtp: jest.fn(),
  verifySignupOtp: jest.fn(),
}));
jest.mock('@/lib/api/ai-api', () => ({ saveAiKeyToAccount: jest.fn() }));
jest.mock('@/lib/api/ai-key', () => ({
  fetchAiKeyOverview: jest.fn(),
  canRetryAiKey: () => false,
  aiKeyErrorMessage: async (error: Error) => error.message,
}));
jest.mock('@/lib/turnkeyOtp', () => ({
  prepareOtpCode: async (code: string) => ({ body: { otpCode: code } }),
}));
jest.mock('@/lib/errors', () => ({ getUserErrorMessage: (error: Error) => error.message }));
jest.mock('@/constants/errors', () => ({
  loginErrorMessage: () => 'Login was cancelled',
  isRateLimitedError: () => false,
  EMAIL_DOMAIN_NOT_ALLOWED_CODE: 'EMAIL_DOMAIN_NOT_ALLOWED',
  EMAIL_DOMAIN_NOT_ALLOWED_MESSAGE: 'Use another email',
}));
jest.mock('@/lib/reviewerAccess', () => ({ isSharedReviewAccessEmail: () => false }));
jest.mock('@/lib/utils/referral', () => ({ getReferralCodeForSignup: () => 'FRIEND' }));
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
jest.mock('@/assets/images/login_key_icon', () => 'LoginKeyIcon');
jest.mock('@/components/PasskeySupportGate', () => ({
  __esModule: true,
  default: ({ children }: any) => children,
}));
jest.mock('@/components/AiApi/keyFirst/AiKeyAccountLayout', () => ({
  __esModule: true,
  default: ({ step, children }: any) => [`[${step}]`, children],
  AiKeyTitle: ({ title, children }: any) => [title, children],
}));
jest.mock('@/components/AiApi/AiKeySheets', () => ({
  isEmail: (text: string) => text.includes('@'),
  Problem: 'Problem',
  Submit: 'Submit',
}));
jest.mock('@/components/ui/checkbox', () => ({ Checkbox: 'Checkbox' }));
jest.mock('@/components/ui/input', () => ({ __esModule: true, default: 'Input' }));
jest.mock('@/components/ui/otp-input', () => ({ OtpInput: 'OtpInput' }));
jest.mock('@/components/ui/text', () => ({ Text: 'Text' }));

const mocked = {
  exists: emailExists as jest.Mock,
  send: initSignupOtp as jest.Mock,
  verify: verifySignupOtp as jest.Mock,
  save: saveAiKeyToAccount as jest.Mock,
  overview: fetchAiKeyOverview as jest.Mock,
};
const ACCOUNT = '/ai-api-3/account';
const TOP_UP = '/ai-api-3/dashboard?topUp=1';
const globals = globalThis as any;
const previousWindow = globals.window;
let client: QueryClient;
let tree: any;

const settle = () => act(async () => void (await new Promise(done => setTimeout(done, 20))));
// A new element each time, as an equal one is not rendered again.
const app = () => (
  <QueryClientProvider client={client}>
    <AiApi3Account />
  </QueryClientProvider>
);
const open = async () => {
  await act(async () => {
    tree = create(app());
  });
  await settle();
};
const rerender = async () => {
  await act(async () => tree.update(app()));
  await settle();
};
const textOf = (node: any): string =>
  node.children.map((c: any) => (typeof c === 'string' ? c : textOf(c))).join('');
const page = () => textOf(tree.root);
const byType = (type: string) => tree.root.findAll((n: any) => n.type === type)[0];
const submit = async () => {
  await act(async () => byType('Submit').props.onPress());
  await settle();
};
const press = async (label: string) => {
  await act(async () =>
    tree.root
      .findAll((n: any) => typeof n.props.onPress === 'function' && textOf(n) === label)[0]
      .props.onPress(),
  );
  await settle();
};
const enterEmail = async () => {
  await act(async () => byType('Input').props.onChangeText(' maya@example.com '));
  await submit();
};

beforeEach(() => {
  jest.resetAllMocks();
  mockFocused = true;
  const storage: Record<string, string> = {};
  globals.window = {
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    localStorage: {
      setItem: (key: string, value: string) => void (storage[key] = value),
      getItem: (key: string) => storage[key] ?? null,
      removeItem: (key: string) => void delete storage[key],
    },
  };
  client = new QueryClient();
  mockUser = {
    _hasHydrated: true,
    users: [],
    loginInfo: { status: 'idle' },
    setRedirectFrom: jest.fn(),
  };
  mockFlow = {
    otpId: 'otp-1',
    email: 'maya@example.com',
    referralCode: 'FRIEND',
    marketingConsent: false,
    lastOtpSentAt: null,
  };
  for (const name of [
    'reset',
    'setReferralCode',
    'setEmail',
    'setMarketingConsent',
    'setFromAiKey',
    'setOtpId',
    'setLastOtpSentAt',
    'setVerificationToken',
    'setStep',
  ]) {
    mockFlow[name] = jest.fn();
  }
  setBrowserAiKey('sk_solid_ai_1');
  mocked.overview.mockResolvedValue({ saved: false, email: null });
  mocked.save.mockResolvedValue({ saved: true });
  mocked.send.mockResolvedValue({ otpId: 'otp-1' });
});
afterEach(async () => {
  await act(async () => tree?.unmount());
  client.clear();
  setBrowserAiKey(null);
  globals.window = previousWindow;
});

it('signs up with an emailed code, and comes back here after', async () => {
  mocked.exists.mockResolvedValue(false);
  mocked.verify.mockResolvedValue({ verificationToken: 'token' });
  await open();
  expect(page()).toContain('Create your account');
  await enterEmail();
  expect(mockFlow.reset).toHaveBeenCalled();
  expect(mockFlow.setReferralCode).toHaveBeenCalledWith('FRIEND');
  expect(mockFlow.setFromAiKey).toHaveBeenCalledWith(true);
  expect(page()).toContain('6-digit code we sent to maya@example.com');

  await act(async () => byType('OtpInput').props.onChange('482913'));
  await settle();
  expect(mocked.verify).toHaveBeenCalledTimes(1);
  expect(mockFlow.setVerificationToken).toHaveBeenCalledWith('token');
  expect(mockUser.setRedirectFrom).toHaveBeenCalledWith(ACCOUNT);
  expect(mockRouter.push).toHaveBeenCalledWith('/signup/passkey');
  expect(mocked.save).not.toHaveBeenCalled();
});

it('says when a code is wrong, and goes nowhere', async () => {
  mocked.exists.mockResolvedValue(false);
  mocked.verify.mockRejectedValue(new Error('Invalid verification code'));
  await open();
  await enterEmail();
  await act(async () => byType('OtpInput').props.onChange('000000'));
  await settle();
  expect(page()).toContain('Invalid verification code');
  expect(mockRouter.push).not.toHaveBeenCalled();
  expect(mockUser.setRedirectFrom).not.toHaveBeenCalled();
});

it('logs in an email that has an account, and forgets the way back if that fails', async () => {
  mocked.exists.mockResolvedValue(true);
  await open();
  await enterEmail();
  expect(page()).toContain('You already have an account');
  expect(mocked.send).not.toHaveBeenCalled();

  mockLogin.mockRejectedValueOnce(new Error('cancelled'));
  await submit();
  expect(page()).toContain('Login was cancelled');
  expect(mockUser.setRedirectFrom.mock.calls).toEqual([[ACCOUNT], [null]]);

  await press('Use another email');
  expect(page()).toContain('Create your account');
});

it('keeps the login step when login empties the cache and is then refused', async () => {
  mocked.exists.mockResolvedValue(true);
  await open();
  await enterEmail();
  mocked.overview.mockReturnValue(new Promise(() => {}));
  let refuse = (_: Error) => {};
  mockLogin.mockImplementationOnce(() => {
    client.clear();
    return new Promise((_, reject) => (refuse = reject));
  });
  await submit();
  await rerender();
  expect(page()).toContain('You already have an account');
  await act(async () => refuse(new Error('cancelled')));
  await settle();
  expect(page()).toContain('Login was cancelled');
});

it('leaves someone alone who went back while their code was checked', async () => {
  mocked.exists.mockResolvedValue(false);
  let verified = (_: unknown) => {};
  mocked.verify.mockReturnValue(new Promise(done => (verified = done)));
  await open();
  await enterEmail();
  await act(async () => byType('OtpInput').props.onChange('482913'));
  await settle();
  await act(async () => tree.unmount());
  verified({ verificationToken: 'token' });
  await settle();
  expect(mockUser.setRedirectFrom).not.toHaveBeenCalled();
  expect(mockFlow.setStep).not.toHaveBeenCalled();
  expect(mockRouter.push).not.toHaveBeenCalled();
});

it('holds the email still while it is looked up', async () => {
  let found = (_: boolean) => {};
  mocked.exists.mockReturnValue(new Promise(done => (found = done)));
  await open();
  expect(byType('Input').props.editable).toBe(true);
  await enterEmail();
  expect(byType('Input').props.editable).toBe(false);
  await act(async () => found(true));
  await settle();
  expect(page()).toContain('maya@example.com is registered with Solid');
});

it('finishes saving for someone who leaves meanwhile, without moving them', async () => {
  mockUser.users = [{ userId: 'maya', selected: true }];
  for (const leave of [
    () => act(async () => tree.unmount()),
    async () => {
      mockFocused = false;
      await rerender();
    },
  ]) {
    mockFocused = true;
    client.clear();
    mocked.save.mockClear();
    let saved = (_: unknown) => {};
    mocked.save.mockReturnValue(new Promise(done => (saved = done)));
    await open();
    expect(mocked.save).toHaveBeenCalledTimes(1);
    await leave();
    saved({ saved: true });
    await settle();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  }
});

it('saves the key of whoever is signed in, then opens the top-up', async () => {
  mockUser.users = [{ userId: 'maya', selected: true }];
  await open();
  expect(mocked.save).toHaveBeenCalledTimes(1);
  expect(mocked.save).toHaveBeenCalledWith('sk_solid_ai_1');
  // Read again once saved, or the dashboard would ask for an account again.
  expect(mocked.overview).toHaveBeenCalledTimes(2);
  expect(mockRouter.replace).toHaveBeenCalledWith(TOP_UP);
});

it('leaves the passkey and setup steps open on top of it alone', async () => {
  mockUser.users = [{ userId: 'maya', selected: true }];
  mockFocused = false;
  await open();
  expect(mocked.save).not.toHaveBeenCalled();
  expect(mockRouter.replace).not.toHaveBeenCalled();
});

it('waits for a login to finish before it saves', async () => {
  mockUser.users = [{ userId: 'maya', selected: true }];
  mockUser.loginInfo.status = 'pending';
  await open();
  expect(mocked.save).not.toHaveBeenCalled();
});

it('says why a key can’t be saved, and tries again when asked', async () => {
  mockUser.users = [{ userId: 'eve', selected: true }];
  mocked.save.mockRejectedValueOnce(new Error('already saved to another Solid account'));
  await open();
  expect(page()).toContain('already saved to another');
  expect(mockRouter.replace).not.toHaveBeenCalled();
  await submit();
  expect(mockRouter.replace).toHaveBeenCalledWith(TOP_UP);
});

it('goes straight to paying when the key has an account, or none can be asked for', async () => {
  for (const overview of [
    { saved: true, email: null },
    { email: null },
    // Paid for before an account was asked for.
    { saved: false, email: 'old@example.com' },
  ]) {
    client.clear();
    mocked.overview.mockResolvedValue(overview);
    await open();
    expect(byType('Redirect').props.href).toBe(TOP_UP);
    await act(async () => tree.unmount());
  }
  expect(mocked.save).not.toHaveBeenCalled();
});
