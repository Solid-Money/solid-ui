import React from 'react';

import AiPage from '@/app/ai';
import { track } from '@/lib/analytics';
import { pushGetApiKeyClick } from '@/lib/gtm';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

/**
 * Every "Get your API key" button on the public AI page (three on desktop, plus
 * the "Get API key" in its header and the mobile footer) calls the page's
 * create handler, so that is where the Google Ads click conversion is pushed.
 * Logging in is not a key request and pushes nothing.
 *
 * Mocks are named `mock*` because jest.mock factories are hoisted above every
 * other binding and may only close over identifiers with that prefix.
 */
const mockDesktopProps: { onCreate?: () => void; onLogin?: () => void } = {};
const mockPricing = {
  available: true,
  models: [{ id: 'model' }],
  cashbackTiers: [{ tier: 'Core', rate: 0.1, monthlyCapUsd: 10 }],
  cashbackSettlementDays: 30,
};
const mockUserState = { _hasHydrated: true, users: [], setRedirectFrom: jest.fn() };

jest.mock('expo-router', () => ({
  Redirect: () => null,
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => false },
}));
jest.mock('expo-router/head', () => ({ __esModule: true, default: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@tanstack/react-query', () => ({
  useQuery: () => ({ data: mockPricing, isLoading: false, isFetching: false, refetch: jest.fn() }),
}));
jest.mock('@/components/AiApi/AiApiDesktop', () => ({
  __esModule: true,
  default: (props: typeof mockDesktopProps) => {
    Object.assign(mockDesktopProps, props);
    return null;
  },
}));
jest.mock('@/components/AiApi/AiApiHeader', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/AiApi/AiApiIntro', () => ({
  __esModule: true,
  default: () => null,
  AiApiIntroFooter: () => null,
}));
jest.mock('@/components/ui/text', () => ({ Text: () => null }));
jest.mock('@/hooks/useDimension', () => ({ useDimension: () => ({ isDesktop: true }) }));
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
jest.mock('@/lib/gtm', () => ({ pushGetApiKeyClick: jest.fn() }));
jest.mock('@/lib/api/ai-api', () => ({ fetchAiApiPricing: jest.fn() }));
jest.mock('@/store/useUserStore', () => {
  const useUserStore = (selector: (state: typeof mockUserState) => unknown) =>
    selector(mockUserState);
  useUserStore.getState = () => mockUserState;
  return { useUserStore };
});

let root: any;

beforeEach(async () => {
  jest.clearAllMocks();
  await act(async () => {
    root = create(<AiPage />);
  });
});

afterEach(async () => {
  await act(async () => root.unmount());
});

it('pushes the Google Ads click conversion when a Get your API key button is pressed', async () => {
  await act(async () => mockDesktopProps.onCreate!());

  expect(pushGetApiKeyClick).toHaveBeenCalledTimes(1);
  expect(track).toHaveBeenCalledWith(
    'ai_api_get_key_pressed',
    expect.objectContaining({ source: 'public' }),
  );
});

it('follows the price sitelink once the catalog appears, without recording a key click', async () => {
  const globals = globalThis as unknown as { window?: unknown; document?: unknown };
  const previous = { window: globals.window, document: globals.document };
  const scrollIntoView = jest.fn();
  const getElementById = jest.fn(() => ({ scrollIntoView }));
  try {
    globals.window = { location: { hash: '#ai-models' } };
    globals.document = { getElementById };
    mockPricing.available = false;
    await act(async () => root.update(<AiPage />));
    expect(scrollIntoView).not.toHaveBeenCalled();
    mockPricing.available = true;
    await act(async () => root.update(<AiPage />));
    await act(async () => root.update(<AiPage />));
    expect(getElementById).toHaveBeenCalledWith('ai-models');
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(pushGetApiKeyClick).not.toHaveBeenCalled();
  } finally {
    mockPricing.available = true;
    Object.assign(globals, previous);
  }
});

it('pushes nothing when the visitor only logs in', async () => {
  await act(async () => mockDesktopProps.onLogin!());

  expect(pushGetApiKeyClick).not.toHaveBeenCalled();
});
