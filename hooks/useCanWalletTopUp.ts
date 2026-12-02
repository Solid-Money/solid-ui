import { useCallback, useEffect, useMemo } from 'react';
import { Platform } from 'react-native';
import Toast from 'react-native-toast-message';

import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { useWalletDeviceAvailability } from '@/hooks/useWalletDeviceAvailability';
import { useWalletTopUpAvailability } from '@/hooks/useWalletTopUpAvailability';
import { track } from '@/lib/analytics';
import {
  getWalletDeviceCheckProperties,
  getWalletTopUpPlatform,
  resolveWalletTopUpEntry,
  WALLET_DEVICE_CHECK_NO_ANSWER_MS,
  WALLET_TOPUP_WALLET_APP,
  WalletDeviceAvailability,
  WalletDeviceCheck,
  WalletTopUpEntry,
} from '@/lib/walletTopUp';
import { useWalletTopUpStore, WalletTopUpSource } from '@/store/useWalletTopUpStore';

import type { WalletTopUpPlatform } from '@/lib/types/wallet-topup';

/**
 * What this app session has reported about the device's wallet check, so the
 * screens that offer the row — several can be mounted at once — report each
 * distinct answer, and each kind of silence, once.
 */
const reported = { answer: null as string | null, noAnswer: new Set<WalletDeviceCheck>() };

/** Forget what was reported: a test's fresh "app session". */
export const resetWalletDeviceCheckReports = () => {
  reported.answer = null;
  reported.noAnswer.clear();
};

/**
 * Whether to offer the Apple Pay / Google Pay top-up row, and with which wallet.
 *
 * Both answers have to be yes: the backend's (this user, this cohort, an active
 * Wirex capability) and the device's (Wirex's probe says it can pay). Hidden
 * while either is loading and on any error. On native the device answer only
 * arrives while `WalletTopUpProbe` is mounted, so render it beside the row.
 *
 * `recheck` asks the device again, past the SDK's caches — for an Android
 * browser that was told to add a card to Google Wallet first.
 */
export const useCanWalletTopUp = (): WalletTopUpEntry & {
  recheck: () => Promise<void>;
  /** The backend offers it to this user; the row still waits for the device. */
  isOffered: boolean;
  device: WalletDeviceAvailability | null;
  deviceCheck: WalletDeviceCheck;
  platform: WalletTopUpPlatform;
} => {
  const { availability, isAvailable } = useWalletTopUpAvailability();
  const { device, deviceCheck, recheck } = useWalletDeviceAvailability(availability);
  const platform = getWalletTopUpPlatform(Platform.OS);

  return useMemo(
    () => ({
      ...resolveWalletTopUpEntry(platform, isAvailable, device),
      recheck,
      isOffered: isAvailable,
      device,
      deviceCheck,
      platform,
    }),
    [device, deviceCheck, isAvailable, platform, recheck],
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

  useEffect(() => {
    if (!isWatching || !device) return;
    const properties = getWalletDeviceCheckProperties(platform, device, {
      visible,
      method,
      needsCard,
    });
    const key = JSON.stringify(properties);
    if (reported.answer === key) return;
    reported.answer = key;
    track(TRACKING_EVENTS.WALLET_TOPUP_DEVICE_CHECKED, properties);
  }, [device, isWatching, method, needsCard, platform, visible]);

  useEffect(() => {
    if (!isWatching || device) return;
    const timer = setTimeout(() => {
      if (reported.noAnswer.has(deviceCheck)) return;
      reported.noAnswer.add(deviceCheck);
      track(TRACKING_EVENTS.WALLET_TOPUP_DEVICE_CHECK_NO_ANSWER, {
        platform,
        check: deviceCheck,
        waited_ms: WALLET_DEVICE_CHECK_NO_ANSWER_MS,
      });
    }, WALLET_DEVICE_CHECK_NO_ANSWER_MS);
    return () => clearTimeout(timer);
  }, [device, deviceCheck, isWatching, platform]);
};

/**
 * The top-up row, for a screen that shows one: whether to show it, and what a tap
 * does. Both rows open the same steps; `open` is how the screen gets to the first
 * of them — the deposit modal's own step, or the card modal's embedded one.
 *
 * `isShown` is for a host mounted before its row is on screen (a closed modal),
 * so the row is only reported as seen when it is.
 */
export const useWalletTopUpEntry = (
  source: WalletTopUpSource,
  open: () => void,
  isShown = true,
) => {
  const entry = useCanWalletTopUp();
  const { visible, method, needsCard, recheck } = entry;
  useReportWalletDeviceCheck(entry, isShown);

  useEffect(() => {
    if (!visible || !isShown) return;
    track(TRACKING_EVENTS.WALLET_TOPUP_ROW_VIEWED, {
      source,
      payment_method: method,
      needs_card: needsCard,
    });
  }, [isShown, method, needsCard, source, visible]);

  const onPress = useCallback(() => {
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
    open();
  }, [method, needsCard, open, recheck, source]);

  return { ...entry, onPress };
};

export default useCanWalletTopUp;
