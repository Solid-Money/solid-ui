import React from 'react';

import { path, wirexCountrySelectionPath } from '@/constants/path';
import { useActivateCard } from '@/hooks/useActivateCard';
import { resolveCardCountry } from '@/lib/cardCountryGate';
import { CardProvider, CardStatusResponse, KycStatus } from '@/lib/types';

const { act, create } = jest.requireActual('react-test-renderer');

const mockRouter = { replace: jest.fn() };
let mockFocused: boolean;
let mockStatus: CardStatusResponse | null | undefined;
let mockConfirmed: boolean;
let mockIssuer: CardProvider | null;

jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({ countryConfirmed: mockConfirmed ? 'true' : undefined }),
  // The tabs keep the same component mounted when the user leaves and returns.
  useFocusEffect(effect: React.EffectCallback) {
    const { useEffect } = jest.requireActual('react');
    const focused = mockFocused;
    useEffect(() => {
      if (focused) return effect();
    }, [effect, focused]);
  },
}));

jest.mock('@/hooks/useCardStatus', () => ({
  useCardStatus: () => ({ data: mockStatus, isLoading: mockStatus === undefined }),
}));
jest.mock('@/hooks/useCardSteps', () => ({ useCardSteps: () => ({}) }));
jest.mock('@/hooks/useProspectiveCardIssuer', () => ({
  useProspectiveCardIssuer: () => ({ issuer: mockIssuer, isLoading: false }),
}));
jest.mock('@/store/useCountryStore', () => ({ useCountryStore: () => 'ip' }));
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
jest.mock('@/lib/utils', () => jest.requireActual('@/lib/utils/cardStatusRouting'));
jest.mock('@/lib/cardCountryGate', () => ({ resolveCardCountry: jest.fn() }));

const check = jest.mocked(resolveCardCountry);
let root: any;
let state: ReturnType<typeof useActivateCard>;

function Probe() {
  const current = useActivateCard();
  React.useEffect(() => {
    state = current;
  });
  return null;
}

async function render(focused = true) {
  mockFocused = focused;
  await act(async () => {
    if (root) root.update(<Probe />);
    else root = create(<Probe />);
  });
}

beforeEach(() => {
  mockStatus = null;
  mockIssuer = null;
  mockConfirmed = false;
  mockRouter.replace.mockClear();
  check.mockReset().mockResolvedValue('needs_selection');
});

afterEach(() => {
  act(() => root.unmount());
  root = undefined;
});

it('redirects again when activation is reopened after the region notice', async () => {
  await render();
  expect(mockRouter.replace).toHaveBeenCalledWith(path.CARD_COUNTRY_SELECTION);
  await render(false);
  await render();
  await render(); // a status poll while still focused
  expect(check).toHaveBeenCalledTimes(2);
  expect(mockRouter.replace).toHaveBeenCalledTimes(2);
});

it('ignores a late redirect from the previous visit after a supported return', async () => {
  let finish!: (result: 'needs_selection') => void;
  const pending = new Promise<'needs_selection'>(resolve => {
    finish = resolve;
  });
  check.mockReturnValueOnce(pending).mockResolvedValueOnce('supported');
  await render();
  await render(false);
  await render();
  expect(state.isCheckingCountry).toBe(false);
  await act(async () => finish('needs_selection'));
  expect(mockRouter.replace).not.toHaveBeenCalled();
});

it('accepts a confirmed country on return without asking again', async () => {
  await render();
  await render(false);
  mockConfirmed = true;
  await render();
  expect(check).toHaveBeenCalledTimes(1);
  expect(state.isCheckingCountry).toBe(false);
});

it('waits for card status and shows a saved Wirex refusal before checking location', async () => {
  mockStatus = undefined;
  await render();
  mockStatus = {
    provider: CardProvider.WIREX,
    kycStatus: KycStatus.APPROVED,
    activationFailure: { code: 'COUNTRY_NOT_SUPPORTED', terminal: true, reason: 'Unavailable' },
  };
  await render();
  expect(check).not.toHaveBeenCalled();
  expect(mockRouter.replace).not.toHaveBeenCalled();
  expect(state.isCheckingCountry).toBe(false);
  expect(state.wirexStep).toBe('activation-failed');
  expect(state.activationFailure).toEqual(mockStatus.activationFailure);
});

it('keeps the Wirex stepper when a new applicant returns to choose a country', async () => {
  mockIssuer = CardProvider.WIREX;
  await render();
  await render(false);
  await render();
  expect(mockRouter.replace.mock.calls).toEqual([
    [wirexCountrySelectionPath()],
    [wirexCountrySelectionPath()],
  ]);
});

it('keeps the country check for retryable failures, including an old terminal flag', async () => {
  mockStatus = {
    provider: CardProvider.WIREX,
    kycStatus: KycStatus.APPROVED,
    activationFailure: { code: 'TEMPORARY_FAILURE', terminal: true, reason: 'Try again' },
  };
  await render();
  expect(check).toHaveBeenCalledTimes(1);
  expect(mockRouter.replace).toHaveBeenCalledWith(path.CARD_COUNTRY_SELECTION);
});

it('waits until activation regains focus to route an approval received in another tab', async () => {
  mockStatus = { provider: CardProvider.WIREX, kycStatus: KycStatus.UNDER_REVIEW };
  await render();
  expect(state.wirexStep).toBe('checking');
  await render(false);
  mockStatus = { ...mockStatus, kycStatus: KycStatus.APPROVED };
  await render(false);
  expect(mockRouter.replace).not.toHaveBeenCalled();
  await render();
  expect(mockRouter.replace).toHaveBeenCalledWith(path.CARD_READY);
  expect(check).not.toHaveBeenCalled();
});
