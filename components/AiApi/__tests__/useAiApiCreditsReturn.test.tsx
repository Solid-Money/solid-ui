import React from 'react';
import Toast from 'react-native-toast-message';
import { router } from 'expo-router';

import {
  CREDITS_CHECK_MS,
  CREDITS_LATE_MS,
  useAiApiCreditsReturn,
  useFinishAiApiCreditsReturn,
} from '@/components/AiApi/useAiApiCreditsReturn';
import { readPendingCreditsPurchase } from '@/lib/aiApiCredits';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

let mockParams: { credits?: string } = {};
jest.mock('expo-router', () => ({
  router: { setParams: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));
jest.mock('react-native-toast-message', () => ({ show: jest.fn() }));
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
jest.mock('@/lib/aiApiCredits', () => ({
  readPendingCreditsPurchase: jest.fn(),
  clearPendingCreditsPurchase: jest.fn(),
}));

const draft = { name: 'My laptop', limit: 50, isCustom: false, customText: '' };
const onLanded = jest.fn();
const onResumeKey = jest.fn();
let state: ReturnType<typeof useAiApiCreditsReturn>;
let tree: any;

type Seen =
  | number
  | { balanceUsd: number; purchasedUsd?: number; shortfallUsd?: number; billing?: object };

function Probe({ seen }: { seen?: Seen }) {
  const { billing, ...credits } =
    typeof seen === 'object' ? seen : { balanceUsd: seen, billing: undefined };
  const value = useAiApiCreditsReturn('user-1');
  React.useEffect(() => {
    state = value;
  });
  useFinishAiApiCreditsReturn({
    userId: 'user-1',
    overview:
      seen === undefined
        ? undefined
        : ({
            walletMinimumUsd: 1,
            billing: { paymentMethod: 'card', openChargeUsd: 0, credits, ...billing },
          } as any),
    onLanded,
    onResumeKey,
  });
  return null;
}
const show = (seen?: Seen) =>
  act(() => {
    if (tree) tree.update(<Probe seen={seen} />);
    else tree = create(<Probe seen={seen} />);
  });

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  tree = undefined;
});
afterEach(() => {
  act(() => tree.unmount());
  jest.useRealTimers();
});

it('waits for the balance to rise above the one from before paying', () => {
  mockParams = { credits: 'success' };
  jest
    .mocked(readPendingCreditsPurchase)
    .mockReturnValue({ userId: 'user-1', balanceUsd: 3, draft });
  show();
  expect(state).toBe('waiting');
  // Agents kept spending meanwhile: lower is not landed.
  show(2.5);
  expect(router.setParams).not.toHaveBeenCalled();

  show(12.5);
  expect(router.setParams).toHaveBeenCalledWith({ credits: undefined });
  expect(onLanded).toHaveBeenCalledTimes(1);
  expect(onResumeKey).toHaveBeenCalledWith(draft, 'success');
  show(12.6);
  expect(Toast.show).toHaveBeenCalledTimes(1);
});

it('sees credits that landed before the page was back', () => {
  mockParams = { credits: 'success' };
  jest.mocked(readPendingCreditsPurchase).mockReturnValue({ userId: 'user-1', balanceUsd: 0 });
  show(10);
  expect(onLanded).toHaveBeenCalledTimes(1);
  expect(onResumeKey).not.toHaveBeenCalled();
});

it('says it is late after a minute, and still notices the credits', () => {
  mockParams = { credits: 'success' };
  jest.mocked(readPendingCreditsPurchase).mockReturnValue({ userId: 'user-1', balanceUsd: 0 });
  show(0);
  act(() => jest.advanceTimersByTime(CREDITS_LATE_MS));
  expect(state).toBe('late');
  show(25);
  expect(onLanded).toHaveBeenCalledTimes(1);
});

describe('with the total ever bought', () => {
  const pending = { userId: 'user-1', balanceUsd: 3, purchasedUsd: 10 };
  beforeEach(() => {
    mockParams = { credits: 'success' };
    jest.mocked(readPendingCreditsPurchase).mockReturnValue(pending);
  });

  it('lands credits that were spent before the first read', () => {
    show({ balanceUsd: 3, purchasedUsd: 10 });
    expect(onLanded).not.toHaveBeenCalled();
    show({ balanceUsd: 1.5, purchasedUsd: 35 });
    expect(onLanded).toHaveBeenCalledTimes(1);
    expect(Toast.show).toHaveBeenCalledWith(
      expect.objectContaining({ text2: 'You have $1.50 of credits left.' }),
    );
    expect(router.setParams).toHaveBeenCalledWith({ credits: undefined });
  });

  it('knows a first purchase from a total of 0', () => {
    jest.mocked(readPendingCreditsPurchase).mockReturnValue({ ...pending, purchasedUsd: 0 });
    show({ balanceUsd: 0, purchasedUsd: 10 });
    expect(onLanded).toHaveBeenCalledTimes(1);
  });

  it('compares balances when either side has no total', () => {
    // An older backend.
    show({ balanceUsd: 2 });
    expect(onLanded).not.toHaveBeenCalled();
    show({ balanceUsd: 12 });
    expect(onLanded).toHaveBeenCalledTimes(1);
  });

  it('compares balances for a purchase saved without a total', () => {
    jest.mocked(readPendingCreditsPurchase).mockReturnValue({ userId: 'user-1', balanceUsd: 3 });
    show({ balanceUsd: 2, purchasedUsd: 35 });
    expect(onLanded).not.toHaveBeenCalled();
    show({ balanceUsd: 12, purchasedUsd: 35 });
    expect(onLanded).toHaveBeenCalledTimes(1);
  });

  it('says so when the credits are not enough to leave the Wallet', () => {
    show({
      balanceUsd: 13,
      purchasedUsd: 20,
      shortfallUsd: 6,
      billing: { paymentMethod: 'wallet' },
    });
    expect(Toast.show).toHaveBeenCalledWith(
      expect.objectContaining({
        text1: 'Credits added',
        text2:
          'You have $13.00, but still pay from your Wallet. Your agents need $6.00 more to run on credits.',
      }),
    );
  });
});

it('gives the form back after a cancelled payment, without waiting', () => {
  mockParams = { credits: 'cancelled' };
  jest
    .mocked(readPendingCreditsPurchase)
    .mockReturnValue({ userId: 'user-1', balanceUsd: 0, draft });
  show(0);
  expect(state).toBeNull();
  expect(Toast.show).toHaveBeenCalledWith(expect.objectContaining({ type: 'info' }));
  expect(onLanded).not.toHaveBeenCalled();
  expect(onResumeKey).toHaveBeenCalledWith(draft, 'cancelled');
});

describe('without the balance from before paying', () => {
  beforeEach(() => {
    mockParams = { credits: 'success' };
    jest.mocked(readPendingCreditsPurchase).mockReturnValue(null);
  });

  it('refreshes for a moment, then finishes without claiming a delay or a success', () => {
    // The credits landed before the first load, so no rise is ever seen.
    show(25);
    expect(state).toBe('checking');
    act(() => jest.advanceTimersByTime(CREDITS_CHECK_MS - 1));
    expect(router.setParams).not.toHaveBeenCalled();

    act(() => jest.advanceTimersByTime(1));
    expect(router.setParams).toHaveBeenCalledWith({ credits: undefined });
    mockParams = {};
    show(25);
    expect(state).toBeNull();
    act(() => jest.advanceTimersByTime(CREDITS_LATE_MS));
    expect(state).toBeNull();
    expect(Toast.show).not.toHaveBeenCalled();
  });

  it('still says the credits were added when they land meanwhile', () => {
    show(0);
    show(25);
    expect(Toast.show).toHaveBeenCalledWith(expect.objectContaining({ text1: 'Credits added' }));
    expect(onLanded).toHaveBeenCalledTimes(1);
  });
});
