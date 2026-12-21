import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Platform } from 'react-native';
import Toast from 'react-native-toast-message';

import { DEPOSIT_MODAL } from '@/constants/modals';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { useWalletDeviceAvailability } from '@/hooks/useWalletDeviceAvailability';
import { useWalletTopUpAvailability } from '@/hooks/useWalletTopUpAvailability';
import { track } from '@/lib/analytics';
import {
  getWalletDeviceCheckProperties,
  getWalletTopUpPlatform,
  resolveRegionBlockedWalletTopUpEntry,
  resolveWalletTopUpEntry,
  WALLET_DEVICE_CHECK_NO_ANSWER_MS,
  WALLET_TOPUP_WALLET_APP,
  WalletDeviceAvailability,
  WalletDeviceCheck,
  WalletTopUpEntry,
} from '@/lib/walletTopUp';
import { useWalletTopUpStore, WalletTopUpSource } from '@/store/useWalletTopUpStore';

import type { DepositModal } from '@/lib/types';
import type { WalletTopUpPlatform } from '@/lib/types/wallet-topup';

/**
 * What this app session has reported about the device's wallet check, so the
 * screens that offer the row — several can be mounted at once — report each
 * distinct answer, and each kind of silence, once.
 */
const reported = { answers: new Set<string>(), noAnswer: new Set<WalletDeviceCheck>() };

/** Forget what was reported: a test's fresh "app session". */
export const resetWalletDeviceCheckReports = () => {
  reported.answers.clear();
  reported.noAnswer.clear();
};

/** Whether this browser offers Apple Pay at all — Safari's `ApplePaySession`. */
const hasApplePaySession = () =>
  typeof window !== 'undefined' && 'ApplePaySession' in (window as object);

/**
 * Whether to offer the Apple Pay / Google Pay top-up row, and with which wallet.
 *
 * Both answers have to be yes: the backend's (this user, this cohort, an active
 * Wirex capability) and the device's (Wirex's probe says it can pay). Hidden
 * while either is loading and on any error. On native the device answer only
 * arrives while `WalletTopUpProbe` is mounted, so render it beside the row.
 *
 * One "no" still shows the row: the backend's refusal because Wirex does not
 * serve the user's country (`blockedCountry`). A tap then says so, on the same
 * "not in your region yet" screen the card and the USD account show, and records
 * the lead — rather than the row vanishing with no reason given.
 *
 * `recheck` asks the device again, past the SDK's caches — for an Android
 * browser that was told to add a card to Google Wallet first.
 */
export const useCanWalletTopUp = (): WalletTopUpEntry & {
  recheck: () => Promise<void>;
  /** The backend offers it to this user; the row still waits for the device. */
  isOffered: boolean;
  /** Set when the row is shown only to say Wirex does not serve this country. */
  blockedCountry: string | null;
  device: WalletDeviceAvailability | null;
  deviceCheck: WalletDeviceCheck;
  platform: WalletTopUpPlatform;
} => {
  const { availability, isAvailable, blockedCountry } = useWalletTopUpAvailability();
  const { device, deviceCheck, recheck } = useWalletDeviceAvailability(availability);
  const platform = getWalletTopUpPlatform(Platform.OS);

  return useMemo(
    () => ({
      ...(blockedCountry
        ? resolveRegionBlockedWalletTopUpEntry(platform, platform === 'web' && hasApplePaySession())
        : resolveWalletTopUpEntry(platform, isAvailable, device)),
      recheck,
      isOffered: isAvailable,
      blockedCountry,
      device,
      deviceCheck,
      platform,
    }),
    [blockedCountry, device, deviceCheck, isAvailable, platform, recheck],
  );
};

/**
 * Reports what the device's wallet check said on a screen that is showing, for
 * a user the backend offers the row to — the only record of why a row is
 * hidden on a phone that cannot pay (no card in Google Wallet, Google Pay
 * unavailable there, an old WebView), which nothing else on screen shows. And
 * if the check never answers, that it did not, and how far it got.
 */
const useReportWalletDeviceCheck = (
  entry: ReturnType<typeof useCanWalletTopUp>,
  isShown: boolean,
) => {
  const { isOffered, device, deviceCheck, platform, visible, method, needsCard } = entry;
  const isWatching = isShown && isOffered;
  // Only a fresh answer: a remembered one stands in for the row while the
  // check runs, and is not what the device said this time.
  const isAnswered = deviceCheck === 'answered';

  useEffect(() => {
    if (!isWatching || !isAnswered || !device) return;
    const properties = getWalletDeviceCheckProperties(platform, device, {
      visible,
      method,
      needsCard,
    });
    const key = JSON.stringify(properties);
    // Every answer already sent, not just the last: a recheck going A → B → A
    // has nothing new to say the second time.
    if (reported.answers.has(key)) return;
    reported.answers.add(key);
    track(TRACKING_EVENTS.WALLET_TOPUP_DEVICE_CHECKED, properties);
  }, [device, isAnswered, isWatching, method, needsCard, platform, visible]);

  // How far the check got, read when the deadline expires: the deadline runs
  // from when the screen started waiting, not from the check's latest stage.
  const stage = useRef(deviceCheck);
  useEffect(() => {
    stage.current = deviceCheck;
  }, [deviceCheck]);

  useEffect(() => {
    if (!isWatching || isAnswered) return;
    const timer = setTimeout(() => {
      const check = stage.current;
      if (reported.noAnswer.has(check)) return;
      reported.noAnswer.add(check);
      track(TRACKING_EVENTS.WALLET_TOPUP_DEVICE_CHECK_NO_ANSWER, {
        platform,
        check,
        waited_ms: WALLET_DEVICE_CHECK_NO_ANSWER_MS,
      });
    }, WALLET_DEVICE_CHECK_NO_ANSWER_MS);
    return () => clearTimeout(timer);
  }, [isAnswered, isWatching, platform]);
};

/**
 * The top-up row, for a screen that shows one: whether to show it, and what a tap
 * does. Both rows open the same steps; `open` is how the screen gets to the first
 * of them — the deposit modal's own steps, or the card modal's embedded ones —
 * which is the amount, or the region screen for a country Wirex does not serve.
 *
 * `isShown` is for a host mounted before its row is on screen (a closed modal),
 * so the row is only reported as seen when it is.
 */
export const useWalletTopUpEntry = (
  source: WalletTopUpSource,
  open: (step: DepositModal) => void,
  isShown = true,
) => {
  const entry = useCanWalletTopUp();
  const { visible, method, needsCard, recheck, blockedCountry } = entry;
  useReportWalletDeviceCheck(entry, isShown);

  useEffect(() => {
    if (!visible || !isShown) return;
    track(TRACKING_EVENTS.WALLET_TOPUP_ROW_VIEWED, {
      source,
      payment_method: method,
      needs_card: needsCard,
      region_blocked: !!blockedCountry,
    });
  }, [blockedCountry, isShown, method, needsCard, source, visible]);

  const onPress = useCallback(() => {
    if (blockedCountry) {
      // Not a deposit method this user can pick: the region screen says why, and
      // tracks itself (REGION_UNAVAILABLE_SHOWN), so no method-selected event.
      useWalletTopUpStore.getState().start(method, source, blockedCountry);
      open(DEPOSIT_MODAL.OPEN_WALLET_TOPUP_REGION);
      return;
    }
    if (needsCard) {
      // Google Pay works here, but no card in Google Wallet qualifies yet. Nothing
      // to check out with until there is; ask again for when they come back.
      Toast.show({
        type: 'info',
        text1: `Add a card to ${WALLET_TOPUP_WALLET_APP[method]} first`,
        text2: 'Then come back here to top up.',
      });
      void recheck();
      return;
    }
    track(TRACKING_EVENTS.DEPOSIT_METHOD_SELECTED, {
      deposit_method: 'wallet_topup',
      provider: 'wirex',
      payment_method: method,
      source,
    });
    useWalletTopUpStore.getState().start(method, source);
    open(DEPOSIT_MODAL.OPEN_WALLET_TOPUP_AMOUNT);
  }, [blockedCountry, method, needsCard, open, recheck, source]);

  return { ...entry, onPress };
};

export default useCanWalletTopUp;
