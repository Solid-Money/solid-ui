import React from 'react';
import { Platform } from 'react-native';
import Toast from 'react-native-toast-message';

import { DEPOSIT_MODAL } from '@/constants/modals';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { resetWalletDeviceCheckReports, useWalletTopUpEntry } from '@/hooks/useCanWalletTopUp';
import { track } from '@/lib/analytics';
import { useWalletTopUpStore } from '@/store/useWalletTopUpStore';

import type { DepositModal } from '@/lib/types';
import type { WalletDeviceAvailability, WalletDeviceCheck } from '@/lib/walletTopUp';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

/**
 * The top-up row both entry points show: hidden unless the backend and the
 * device both said yes, and a tap that starts the same flow from either.
 */

jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
jest.mock('react-native-toast-message', () => ({ __esModule: true, default: { show: jest.fn() } }));
jest.mock('@/hooks/useWalletTopUpAvailability', () => ({
  useWalletTopUpAvailability: () => ({
    availability: mockBackend.isAvailable ? {} : undefined,
    isAvailable: mockBackend.isAvailable,
    blockedCountry: mockBackend.blockedCountry,
    isLoading: false,
  }),
}));
jest.mock('@/hooks/useWalletDeviceAvailability', () => ({
  useWalletDeviceAvailability: () => ({
    device: mockDevice.current,
    deviceCheck: mockDevice.stage ?? (mockDevice.current ? 'answered' : mockDevice.check),
    recheck: mockRecheck,
  }),
}));

const mockBackend = { isAvailable: true, blockedCountry: null as string | null };
const mockDevice: {
  current: WalletDeviceAvailability | null;
  check: WalletDeviceCheck;
  /** Set to report a stage whatever `current` holds (a remembered answer standing in). */
  stage: WalletDeviceCheck | null;
} = {
  current: null,
  check: 'checking',
  stage: null,
};
const mockRecheck = jest.fn(async () => {});
const mockTrack = track as jest.MockedFunction<typeof track>;
const originalPlatform = Platform.OS;

const device = (overrides: Partial<WalletDeviceAvailability>): WalletDeviceAvailability => ({
  applePay: false,
  googlePay: false,
  googlePayHandoff: false,
  googlePayNeedsCard: false,
  ...overrides,
});

type Entry = ReturnType<typeof useWalletTopUpEntry>;

const renderEntry = (open: (step: DepositModal) => void, isShown = true) => {
  // Collected rather than assigned: the react-compiler rule treats reassigning
  // an outer binding from a component as a render side-effect.
  const seen: Entry[] = [];
  const Probe = () => {
    seen.push(useWalletTopUpEntry('card_fund', open, isShown));
    return null;
  };
  let root: any;
  act(() => {
    root = create(<Probe />);
  });
  return {
    entry: () => seen[seen.length - 1],
    rerender: () => act(() => root.update(<Probe />)),
    unmount: () => act(() => root.unmount()),
  };
};

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
  mockBackend.isAvailable = true;
  mockBackend.blockedCountry = null;
  mockDevice.current = null;
  mockDevice.check = 'checking';
  mockDevice.stage = null;
  resetWalletDeviceCheckReports();
  useWalletTopUpStore.getState().reset();
  Platform.OS = 'ios';
});

afterEach(() => {
  Platform.OS = originalPlatform;
});

it('stays hidden until the device has answered', () => {
  const { entry, unmount } = renderEntry(jest.fn());
  expect(entry().visible).toBe(false);
  expect(mockTrack).not.toHaveBeenCalled();
  unmount();
});

it('stays hidden when the backend does not offer it, whatever the device can do', () => {
  mockBackend.isAvailable = false;
  mockDevice.current = device({ applePay: true });
  const { entry, unmount } = renderEntry(jest.fn());
  expect(entry().visible).toBe(false);
  unmount();
});

it('offers Apple Pay on an iPhone that can pay, and reports the row as seen', () => {
  mockDevice.current = device({ applePay: true });
  const { entry, unmount } = renderEntry(jest.fn());
  expect(entry()).toMatchObject({ visible: true, method: 'apple_pay', needsCard: false });
  expect(mockTrack).toHaveBeenCalledWith(TRACKING_EVENTS.WALLET_TOPUP_ROW_VIEWED, {
    source: 'card_fund',
    payment_method: 'apple_pay',
    needs_card: false,
    region_blocked: false,
  });
  unmount();
});

it('does not report a row its host is not showing yet', () => {
  mockDevice.current = device({ applePay: true });
  const { unmount } = renderEntry(jest.fn(), false);
  expect(mockTrack).not.toHaveBeenCalled();
  unmount();
});

it('starts the flow on a tap: the deposit method, the wallet, then the first step', () => {
  Platform.OS = 'android';
  mockDevice.current = device({ googlePay: true });
  const open = jest.fn();
  const { entry, unmount } = renderEntry(open);
  act(() => entry().onPress());

  expect(mockTrack).toHaveBeenCalledWith(TRACKING_EVENTS.DEPOSIT_METHOD_SELECTED, {
    deposit_method: 'wallet_topup',
    provider: 'wirex',
    payment_method: 'google_pay',
    source: 'card_fund',
  });
  expect(useWalletTopUpStore.getState()).toMatchObject({
    method: 'google_pay',
    source: 'card_fund',
  });
  expect(open).toHaveBeenCalledTimes(1);
  expect(open).toHaveBeenCalledWith(DEPOSIT_MODAL.OPEN_WALLET_TOPUP_AMOUNT);
  unmount();
});

it('asks for a card in Google Wallet first, instead of opening a checkout it cannot pay', () => {
  Platform.OS = 'web';
  mockDevice.current = device({ googlePayNeedsCard: true });
  const open = jest.fn();
  const { entry, unmount } = renderEntry(open);
  expect(entry()).toMatchObject({ visible: true, method: 'google_pay', needsCard: true });

  act(() => entry().onPress());
  expect(open).not.toHaveBeenCalled();
  expect(Toast.show).toHaveBeenCalledWith(
    expect.objectContaining({ type: 'info', text1: 'Add a card to Google Wallet first' }),
  );
  expect(mockRecheck).toHaveBeenCalled();
  unmount();
});

describe('a country Wirex does not serve', () => {
  beforeEach(() => {
    mockBackend.isAvailable = false;
    mockBackend.blockedCountry = 'IL';
  });

  afterEach(() => {
    delete (globalThis as any).ApplePaySession;
  });

  it.each([
    ['ios', false, 'apple_pay'],
    ['android', false, 'google_pay'],
    ['web', false, 'google_pay'],
    ['web', true, 'apple_pay'],
  ] as const)(
    'shows the row on %s (ApplePaySession: %s) with %s, without waiting for the device',
    (os, applePaySession, method) => {
      Platform.OS = os;
      if (applePaySession) (globalThis as any).ApplePaySession = function ApplePaySession() {};
      const { entry, unmount } = renderEntry(jest.fn());
      expect(entry()).toMatchObject({
        visible: true,
        method,
        needsCard: false,
        blockedCountry: 'IL',
        isOffered: false,
      });
      unmount();
    },
  );

  it('ignores an Apple Pay browser API outside the web', () => {
    Platform.OS = 'android';
    (globalThis as any).ApplePaySession = function ApplePaySession() {};
    const { entry, unmount } = renderEntry(jest.fn());
    expect(entry().method).toBe('google_pay');
    unmount();
  });

  it('reports the row as seen, marked as region-blocked', () => {
    const { unmount } = renderEntry(jest.fn());
    expect(mockTrack).toHaveBeenCalledWith(TRACKING_EVENTS.WALLET_TOPUP_ROW_VIEWED, {
      source: 'card_fund',
      payment_method: 'apple_pay',
      needs_card: false,
      region_blocked: true,
    });
    unmount();
  });

  it('opens the region step on a tap, with the country, and selects no deposit method', () => {
    Platform.OS = 'android';
    const open = jest.fn();
    const { entry, unmount } = renderEntry(open);
    act(() => entry().onPress());

    expect(open).toHaveBeenCalledWith(DEPOSIT_MODAL.OPEN_WALLET_TOPUP_REGION);
    expect(open).not.toHaveBeenCalledWith(DEPOSIT_MODAL.OPEN_WALLET_TOPUP_AMOUNT);
    expect(useWalletTopUpStore.getState()).toMatchObject({
      method: 'google_pay',
      source: 'card_fund',
      regionCountry: 'IL',
    });
    expect(mockTrack).not.toHaveBeenCalledWith(
      TRACKING_EVENTS.DEPOSIT_METHOD_SELECTED,
      expect.anything(),
    );
    expect(Toast.show).not.toHaveBeenCalled();
    unmount();
  });

  it('reports no device check: the device is never asked', () => {
    const { unmount } = renderEntry(jest.fn());
    expect(mockTrack).not.toHaveBeenCalledWith(
      TRACKING_EVENTS.WALLET_TOPUP_DEVICE_CHECKED,
      expect.anything(),
    );
    unmount();
  });

  it('clears the country a top-up opened normally', () => {
    useWalletTopUpStore.getState().start('apple_pay', 'deposit', 'IL');
    mockBackend.isAvailable = true;
    mockBackend.blockedCountry = null;
    mockDevice.current = device({ applePay: true });
    const { entry, unmount } = renderEntry(jest.fn());
    act(() => entry().onPress());
    expect(useWalletTopUpStore.getState().regionCountry).toBeNull();
    unmount();
  });
});

describe('the device check', () => {
  const checked = () =>
    mockTrack.mock.calls.filter(([event]) => event === TRACKING_EVENTS.WALLET_TOPUP_DEVICE_CHECKED);
  const noAnswer = () =>
    mockTrack.mock.calls.filter(
      ([event]) => event === TRACKING_EVENTS.WALLET_TOPUP_DEVICE_CHECK_NO_ANSWER,
    );

  afterEach(() => {
    jest.useRealTimers();
  });

  it("reports an iPhone's Apple Pay answer with the row it showed", () => {
    mockDevice.current = device({ applePay: true });
    const { unmount } = renderEntry(jest.fn());
    expect(checked()).toEqual([
      [
        TRACKING_EVENTS.WALLET_TOPUP_DEVICE_CHECKED,
        {
          platform: 'ios',
          apple_pay: true,
          google_pay: false,
          row_shown: true,
          payment_method: 'apple_pay',
        },
      ],
    ]);
    unmount();
  });

  it('reports an Android phone Google Pay said no to, though no row shows', () => {
    // The one record of why the row is missing: nothing on screen says.
    Platform.OS = 'android';
    mockDevice.current = device({ googlePay: false });
    const { entry, unmount } = renderEntry(jest.fn());
    expect(entry().visible).toBe(false);
    expect(checked()).toEqual([
      [
        TRACKING_EVENTS.WALLET_TOPUP_DEVICE_CHECKED,
        { platform: 'android', apple_pay: false, google_pay: false, row_shown: false },
      ],
    ]);
    expect(mockTrack).not.toHaveBeenCalledWith(
      TRACKING_EVENTS.WALLET_TOPUP_ROW_VIEWED,
      expect.anything(),
    );
    unmount();
  });

  it("reports the web's Google Pay detail, which only the web has", () => {
    Platform.OS = 'web';
    mockDevice.current = device({ googlePayNeedsCard: true });
    const { unmount } = renderEntry(jest.fn());
    expect(checked()[0][1]).toEqual({
      platform: 'web',
      apple_pay: false,
      google_pay: false,
      google_pay_handoff: false,
      google_pay_needs_card: true,
      row_shown: true,
      payment_method: 'google_pay',
    });
    unmount();
  });

  it('reports each answer once an app session, however many screens show the row', () => {
    mockDevice.current = device({ applePay: true });
    const first = renderEntry(jest.fn());
    const second = renderEntry(jest.fn());
    expect(checked()).toHaveLength(1);
    first.unmount();
    second.unmount();

    // A different answer is news.
    mockDevice.current = device({ applePay: false });
    const third = renderEntry(jest.fn());
    expect(checked()).toHaveLength(2);
    expect(checked()[1][1]).toMatchObject({ apple_pay: false, row_shown: false });
    third.unmount();
  });

  it('reports an answer it already sent once, even after a different one in between', () => {
    Platform.OS = 'android';
    mockDevice.current = device({ googlePayNeedsCard: true });
    const { rerender, unmount } = renderEntry(jest.fn());
    // A recheck after the user adds a card, then the card is removed.
    mockDevice.current = device({ googlePay: true });
    rerender();
    mockDevice.current = device({ googlePayNeedsCard: true });
    rerender();

    expect(checked()).toHaveLength(2);
    unmount();
  });

  it('treats a remembered answer as a check still running: shown, not reported, and timed', () => {
    jest.useFakeTimers();
    Platform.OS = 'web';
    mockDevice.current = device({ googlePay: true });
    mockDevice.stage = 'checking';
    const { entry, rerender, unmount } = renderEntry(jest.fn());

    // The row still shows what the device said last time…
    expect(entry().visible).toBe(true);
    // …but that is not what it said this time.
    expect(checked()).toHaveLength(0);
    act(() => {
      jest.advanceTimersByTime(15_000);
    });
    expect(noAnswer()).toEqual([
      [
        TRACKING_EVENTS.WALLET_TOPUP_DEVICE_CHECK_NO_ANSWER,
        { platform: 'web', check: 'checking', waited_ms: 15_000 },
      ],
    ]);

    // The fresh probe answers: that is the answer reported.
    mockDevice.stage = null;
    rerender();
    expect(checked()).toHaveLength(1);
    unmount();
  });

  it('times the silence from when the screen opened, whatever stage the check reaches', () => {
    jest.useFakeTimers();
    Platform.OS = 'android';
    mockDevice.check = 'not_started';
    const { rerender, unmount } = renderEntry(jest.fn());

    act(() => {
      jest.advanceTimersByTime(10_000);
    });
    // The check starts 10s in; the deadline does not move.
    mockDevice.check = 'checking';
    rerender();
    act(() => {
      jest.advanceTimersByTime(4_999);
    });
    expect(noAnswer()).toHaveLength(0);
    act(() => {
      jest.advanceTimersByTime(1);
    });
    // Reported 15s after opening, with the stage it had reached by then.
    expect(noAnswer()).toEqual([
      [
        TRACKING_EVENTS.WALLET_TOPUP_DEVICE_CHECK_NO_ANSWER,
        { platform: 'android', check: 'checking', waited_ms: 15_000 },
      ],
    ]);
    unmount();
  });

  it('reports nothing for a screen that is not showing, or a user not offered the row', () => {
    mockDevice.current = device({ applePay: true });
    const hidden = renderEntry(jest.fn(), false);
    hidden.unmount();
    mockBackend.isAvailable = false;
    const notOffered = renderEntry(jest.fn());
    notOffered.unmount();
    expect(checked()).toHaveLength(0);
  });

  it('reports a check that never answered, once, with how far it got', () => {
    jest.useFakeTimers();
    Platform.OS = 'android';
    mockDevice.check = 'not_started';
    const { unmount } = renderEntry(jest.fn());

    act(() => {
      jest.advanceTimersByTime(14_999);
    });
    expect(noAnswer()).toHaveLength(0);
    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(noAnswer()).toEqual([
      [
        TRACKING_EVENTS.WALLET_TOPUP_DEVICE_CHECK_NO_ANSWER,
        { platform: 'android', check: 'not_started', waited_ms: 15_000 },
      ],
    ]);
    unmount();

    // The same silence on the next visit is not news.
    const again = renderEntry(jest.fn());
    act(() => {
      jest.advanceTimersByTime(15_000);
    });
    expect(noAnswer()).toHaveLength(1);
    again.unmount();
  });

  it('reports no silence for a check that answered in time, or a screen closed first', () => {
    jest.useFakeTimers();
    const closed = renderEntry(jest.fn());
    closed.unmount();
    act(() => {
      jest.advanceTimersByTime(15_000);
    });

    mockDevice.current = device({ applePay: true });
    const answered = renderEntry(jest.fn());
    act(() => {
      jest.advanceTimersByTime(15_000);
    });
    expect(noAnswer()).toHaveLength(0);
    answered.unmount();
  });
});
