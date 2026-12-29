import React from 'react';

import AiApi2Page from '@/app/ai-api-2';
import AiKeyPage from '@/app/ai-key';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

/**
 * Which screen the standalone key page shows: the offer, the key a payment
 * bought, or the one an emailed link replaces. Mocks are `mock*` because
 * jest.mock factories are hoisted above every other binding.
 */
const mockShown: Record<string, any> = {};
let mockParams: Record<string, string> = {};
let mockAvailable = true;
let mockToken: string | null = null;
const mockForget = jest.fn();

jest.mock('expo-router', () => ({
  Redirect: () => null,
  router: { replace: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));
jest.mock('expo-router/head', () => ({ __esModule: true, default: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryKey }: { queryKey: string[] }) => ({
    data:
      queryKey[0] === 'ai-key-offer'
        ? { available: mockAvailable, inviteOnly: true, optionsUsd: [10, 25] }
        : {
            available: true,
            baseUrl: 'https://ai.test',
            models: [{ id: 'model' }],
            cashbackTiers: [{ tier: 'Core', rate: 0.1, monthlyCapUsd: 10 }],
          },
    isLoading: false,
    refetch: jest.fn(),
  }),
}));
jest.mock('@/components/AiApi/AiApiDesktop', () => ({
  __esModule: true,
  default: (props: unknown) => {
    mockShown.landing = props;
    return null;
  },
}));
jest.mock('@/components/AiApi/AiApiHeader', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/AiApi/AiApiIntro', () => ({
  __esModule: true,
  default: () => null,
  AiApiIntroFooter: () => null,
}));
jest.mock('@/components/AiApi/AiKeyResult', () => ({
  AiKeyClaimed: (props: unknown) => {
    mockShown.claimed = props;
    return null;
  },
  AiKeyReplaced: (props: unknown) => {
    mockShown.replaced = props;
    return null;
  },
}));
jest.mock('@/components/AiApi/AiKeySheets', () => ({
  AiKeyBuySheet: (props: unknown) => {
    mockShown.buy = props;
    return null;
  },
  AiKeyManageSheet: (props: unknown) => {
    mockShown.manage = props;
    return null;
  },
}));
jest.mock('@/components/ui/text', () => ({ Text: () => null }));
jest.mock('@/hooks/useDimension', () => ({ useDimension: () => ({ isDesktop: true }) }));
jest.mock('@/lib/aiApiCredits', () => ({ CAN_BUY_AI_API_CREDITS: true }));
jest.mock('@/lib/aiKeyLink', () => ({
  forgetAiKeyLinkToken: () => mockForget(),
  getAiKeyLinkToken: () => mockToken,
  subscribeAiKeyLinkToken: () => () => undefined,
}));
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
jest.mock('@/lib/gtm', () => ({ pushGetApiKeyClick: jest.fn() }));
jest.mock('@/lib/api/ai-api', () => ({
  aiApiBaseUrl: () => 'https://ai.test',
  aiApiSetupModel: () => 'model',
  fetchAiApiPricing: jest.fn(),
}));
jest.mock('@/lib/api/ai-key', () => ({ fetchAiKeyOffer: jest.fn() }));

const globals = globalThis as unknown as { window?: any };
const previousWindow = globals.window;
let root: any;

const open = async () => {
  globals.window = { location: { href: 'https://app.test/ai-api-2' } };
  await act(async () => {
    root = create(<AiApi2Page />);
  });
};

beforeEach(() => {
  jest.clearAllMocks();
  Object.keys(mockShown).forEach(key => delete mockShown[key]);
  mockParams = {};
  mockAvailable = true;
  mockToken = null;
});
afterEach(async () => {
  await act(async () => root.unmount());
  globals.window = previousWindow;
});

it('sells by card alone, with no cashback', async () => {
  await open();
  expect(mockShown.landing).toMatchObject({ standalone: true, pay: 'card' });
  expect(mockShown.landing.offer).toMatchObject({ cashbackRate: 0, cashbackMonthlyCapUsd: 0 });
  expect(mockShown.buy).toMatchObject({
    isOpen: false,
    inviteOnly: true,
    optionsUsd: [10, 25],
  });
  await act(async () => mockShown.landing.onCreate());
  expect(mockShown.buy.isOpen).toBe(true);
});

it('opens the key a payment bought, even once sales are closed', async () => {
  mockParams = { session_id: 'cs_live_1' };
  mockAvailable = false;
  await open();
  expect(mockShown.claimed).toMatchObject({ sessionId: 'cs_live_1', baseUrl: 'https://ai.test' });
  expect(mockShown.landing).toBeUndefined();
});

it('opens an emailed link, and leaves it for the offer once done', async () => {
  mockToken = 'a'.repeat(43);
  await open();
  expect(mockShown.replaced).toMatchObject({ token: mockToken });
  await act(async () => mockShown.replaced.onDone());
  expect(mockForget).toHaveBeenCalled();
});

it('offers nothing to buy while sales are closed, but still manages keys', async () => {
  mockAvailable = false;
  await open();
  expect(mockShown.landing).toBeUndefined();
  expect(mockShown.manage.optionsUsd).toEqual([]);
});

it('is still at its first address, where earlier payments and links return', () => {
  expect(AiKeyPage).toBe(AiApi2Page);
});
