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

function Probe({ balanceUsd }: { balanceUsd?: number }) {
  const value = useAiApiCreditsReturn('user-1');
  React.useEffect(() => {
    state = value;
  });
  useFinishAiApiCreditsReturn({
    userId: 'user-1',
    overview:
      balanceUsd === undefined ? undefined : ({ billing: { credits: { balanceUsd } } } as any),
    onLanded,
    onResumeKey,
  });
  return null;
}
const show = (balanceUsd?: number) =>
  act(() => {
    if (tree) tree.update(<Probe balanceUsd={balanceUsd} />);
    else tree = create(<Probe balanceUsd={balanceUsd} />);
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
