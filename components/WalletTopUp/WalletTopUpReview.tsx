import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';
import Toast from 'react-native-toast-message';

import NeedHelp from '@/components/NeedHelp';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import WalletCheckout from '@/components/WalletTopUp/WalletCheckout';
import { useWalletTopUpNavigation } from '@/components/WalletTopUp/WalletTopUpNavigation';
import { DEPOSIT_MODAL } from '@/constants/modals';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { useCreateWalletTopUpQuote, useWalletTopUpStatuses } from '@/hooks/useWalletTopUp';
import { useWalletTopUpAvailability } from '@/hooks/useWalletTopUpAvailability';
import { track } from '@/lib/analytics';
import {
  formatWalletTopUpMoney,
  formatWalletTopUpTokenAmount,
  getWalletExecuteFailureAction,
  getWalletTopUpPlatform,
  getWalletTopUpQuoteErrorMessage,
  toWalletTopUpWireAmount,
  WALLET_TOPUP_METHOD_LABEL,
} from '@/lib/walletTopUp';
import {
  useWalletTopUpStore,
  WalletTopUpStatusEntry,
  WalletTopUpWatched,
} from '@/store/useWalletTopUpStore';

import type { WalletCheckoutHandlers } from '@/components/WalletTopUp/WalletCheckout.types';
import type { WalletTopUpStatus } from '@/lib/types/wallet-topup';

/**
 * The web checkout is compact — just Wirex's total, button and countdown — so the
 * fee is ours to show. The iPhone checkout lists the fee and rate itself.
 */
const SHOWS_PRICE_DETAILS = Platform.OS !== 'ios';

/**
 * Android shows no part of Wirex's checkout until its Custom Tab opens, so the
 * total the card is charged is ours to show too.
 */
const SHOWS_TOTAL = Platform.OS === 'android';

/** What the review says while it watches a payment it cannot see. */
const HANDOFF_PENDING_TEXT =
  Platform.OS === 'android'
    ? 'If you finished paying, this moves on by itself in a moment.'
    : 'Finish paying on your phone. This page moves on by itself once you have.';

/** Wirex has the top-up: it is neither waiting to be paid nor closed unpaid. */
const isMovedOn = (status: WalletTopUpStatus | null | undefined) =>
  !!status && status !== 'quoted' && status !== 'expired';

const ReviewRow = ({ label, value, last }: { label: string; value: string; last?: boolean }) => (
  <View
    className={`flex-row items-center justify-between gap-4 p-5 ${last ? '' : 'border-b border-foreground/10'}`}
  >
    <Text className="text-base text-muted-foreground">{label}</Text>
    <Text className="flex-1 text-right text-base font-semibold" numberOfLines={1}>
      {value}
    </Text>
  </View>
);

/**
 * Second step: our summary of the top-up, with Wirex's checkout — the total, the
 * Apple Pay or Google Pay button and the price countdown — under it.
 *
 * The checkout executes the top-up itself (token mode). This step re-prices when
 * the quote runs out on screen, and hands over to the status step once the
 * top-up has been executed or might have been: from then on only the backend's
 * status says what happened to the money.
 *
 * A payment this step cannot see — a desktop QR handed to a phone, a Custom Tab
 * closed without saying how it went — is watched by its own estimation, not the
 * quote on screen, and every such payment is watched until its status says, so
 * neither a re-price nor a later launch can stop us hearing that one went through.
 */
export const WalletTopUpReview = () => {
  const navigate = useWalletTopUpNavigation();
  // Not `availability`, which fails closed for the entry row: a failed refetch
  // must not unmount a checkout the user is paying through.
  const { checkoutSdk: sdk, refetch: refetchAvailability } = useWalletTopUpAvailability();

  const method = useWalletTopUpStore(state => state.method);
  const source = useWalletTopUpStore(state => state.source);
  const amount = useWalletTopUpStore(state => state.amount);
  const currency = useWalletTopUpStore(state => state.currency);
  const checkout = useWalletTopUpStore(state => state.quote);
  const setQuote = useWalletTopUpStore(state => state.setQuote);
  const endCheckout = useWalletTopUpStore(state => state.endCheckout);

  const { mutate: requote, isPending: isRequoting } = useCreateWalletTopUpQuote();
  const [error, setError] = useState<string | null>(null);
  // Remounts the checkout after it failed to load: that mount has nothing more to say.
  const [checkoutKey, setCheckoutKey] = useState(0);
  /** Payments that may be under way, each watched until its status says. */
  const [watched, setWatched] = useState<WalletTopUpWatched[]>([]);
  /** When a re-price started waiting to hear from the watched payments first. */
  const [repriceHeldAt, setRepriceHeldAt] = useState<number | null>(null);

  const label = WALLET_TOPUP_METHOD_LABEL[method];
  const estimationId = checkout?.estimationId;

  const analytics = useMemo(
    () => ({ payment_method: method, source, currency, estimation_id: estimationId }),
    [currency, estimationId, method, source],
  );

  // The checkout's work is done (or may be): the token goes, the status step reads the rest.
  const goToStatus = useCallback(
    (entry: WalletTopUpStatusEntry, topUp?: WalletTopUpWatched) => {
      navigate(DEPOSIT_MODAL.OPEN_WALLET_TOPUP_STATUS);
      endCheckout(entry, topUp);
    },
    [endCheckout, navigate],
  );

  // Desktop web: the phone that scanned the QR pays and executes, and this page
  // never hears about it. Android: the Custom Tab closed without saying how it
  // went. Watch those top-ups' statuses, and move on once Wirex has one.
  const watchedIds = useMemo(() => watched.map(topUp => topUp.estimationId), [watched]);
  const { reads: watchedReads, refetch: refetchWatched } = useWalletTopUpStatuses(watchedIds);
  const watchCurrent = useCallback(() => {
    if (!checkout) return;
    const { estimationId } = checkout;
    setWatched(list =>
      list.some(topUp => topUp.estimationId === estimationId)
        ? list
        : [...list, { estimationId, receipt: checkout.quote.destinationAmount }],
    );
  }, [checkout]);

  /**
   * A fresh quote with its own checkout token. The checkout is hidden while it
   * is fetched (nothing can be paid on the old estimation), and an error on
   * screen stays, its retry disabled, until the new quote is in.
   */
  const refreshQuote = useCallback(
    (reason: string, remount = false) => {
      if (!currency) return;
      requote(
        {
          amount: toWalletTopUpWireAmount(amount),
          currency,
          paymentMethod: method,
          platform: getWalletTopUpPlatform(Platform.OS),
        },
        {
          onSuccess: next => {
            track(TRACKING_EVENTS.WALLET_TOPUP_QUOTE_REFRESHED, { ...analytics, reason });
            setError(null);
            setQuote(next);
            if (remount) setCheckoutKey(key => key + 1);
          },
          onError: requoteError => {
            track(TRACKING_EVENTS.WALLET_TOPUP_QUOTE_FAILED, {
              ...analytics,
              during: 'refresh',
              reason,
              status: (requoteError as { status?: number }).status,
              code: (requoteError as { code?: string }).code,
            });
            setError(getWalletTopUpQuoteErrorMessage(requoteError, method));
          },
        },
      );
    },
    [amount, analytics, currency, method, requote, setQuote],
  );

  const handlers = useMemo<WalletCheckoutHandlers>(
    () => ({
      onSheetOpen: () => track(TRACKING_EVENTS.WALLET_TOPUP_SHEET_OPENED, analytics),
      // Closing the sheet changes nothing; the button is still there.
      onCancel: () => track(TRACKING_EVENTS.WALLET_TOPUP_CANCELLED, analytics),
      onAttemptFailed: reason => {
        track(TRACKING_EVENTS.WALLET_TOPUP_ATTEMPT_FAILED, { ...analytics, reason });
        Toast.show({
          type: 'error',
          text1: `${label} didn't go through`,
          text2: 'Nothing was charged. Try again.',
        });
      },
      onEstimationExpired: () => {
        if (watched.length) {
          // The quote ran out with payments perhaps under way: hear from each
          // once before a new checkout can be paid.
          setRepriceHeldAt(Date.now());
          void refetchWatched();
          return;
        }
        refreshQuote('expired');
      },
      onExecuted: result => {
        track(TRACKING_EVENTS.WALLET_TOPUP_EXECUTED, { ...analytics, status: result.status });
        goToStatus('executed');
      },
      onExecuteFailed: ({ reason, status }) => {
        const action = getWalletExecuteFailureAction(reason);
        track(TRACKING_EVENTS.WALLET_TOPUP_EXECUTE_FAILED, {
          ...analytics,
          reason,
          status,
          action,
        });
        if (action === 'reconcile') {
          // The card may have been charged. Only the status can say, so it decides.
          Toast.show({ type: 'info', text1: 'Checking your top-up…' });
          goToStatus('reconcile');
          return;
        }
        if (action === 'retry') {
          Toast.show({
            type: 'error',
            text1: "Your top-up didn't go through",
            text2: 'Nothing was charged. Try again.',
          });
        }
        // The checkout stays disabled until it has a fresh quote and token.
        refreshQuote(reason);
      },
      onLoadFailed: kind => {
        track(TRACKING_EVENTS.WALLET_TOPUP_CHECKOUT_FAILED, { ...analytics, kind });
        setError(`We couldn't load ${label} right now.`);
      },
      onHandoffPending: () => {
        track(TRACKING_EVENTS.WALLET_TOPUP_HANDOFF_STARTED, analytics);
        watchCurrent();
      },
      onLaunch: () => track(TRACKING_EVENTS.WALLET_TOPUP_LAUNCH_OPENED, analytics),
      onLaunchReturned: ({ via, outcome }) => {
        track(TRACKING_EVENTS.WALLET_TOPUP_LAUNCH_RETURNED, { ...analytics, via, outcome });
        if (outcome === 'completed' || outcome === 'pending' || outcome === 'already_executed') {
          goToStatus('executed');
          return;
        }
        if (outcome === 'failed') {
          // The page could not finish it, but the card may have been charged:
          // only the status can say.
          goToStatus('reconcile');
          return;
        }
        // Closed without the page saying how it went. Watch the status — the
        // payment may have gone through — and keep the button for another go.
        watchCurrent();
      },
    }),
    [analytics, goToStatus, label, refetchWatched, refreshQuote, watchCurrent, watched],
  );

  // Not paid yet (`quoted`), or never will be (`expired`, which ends that one's
  // watch); anything else means Wirex has it, and the status step reads it.
  useEffect(() => {
    const movedOn = watched.find(topUp => isMovedOn(watchedReads[topUp.estimationId]?.status));
    if (movedOn) {
      goToStatus('handoff', movedOn);
      return;
    }
    if (watched.some(topUp => watchedReads[topUp.estimationId]?.status === 'expired')) {
      setWatched(list =>
        list.filter(topUp => watchedReads[topUp.estimationId]?.status !== 'expired'),
      );
    }
  }, [goToStatus, watched, watchedReads]);

  // The held re-price goes ahead once each watched payment has had a read land
  // (or fail) since, and none of them has moved on.
  useEffect(() => {
    if (repriceHeldAt === null) return;
    const heard = watched.every(topUp => {
      const read = watchedReads[topUp.estimationId];
      return !!read && Math.max(read.readAt, read.failedAt) >= repriceHeldAt;
    });
    if (!heard) return;
    if (watched.some(topUp => isMovedOn(watchedReads[topUp.estimationId]?.status))) return;
    setRepriceHeldAt(null);
    refreshQuote('expired');
  }, [refreshQuote, repriceHeldAt, watched, watchedReads]);

  if (!checkout) return null;

  // No SDK config (the backend stopped offering the top-up) leaves no checkout to
  // show: say so, with the retry, rather than an empty step.
  const shownError = error ?? (sdk ? null : `We couldn't load ${label} right now.`);

  const handleRetry = () => {
    if (!sdk) void refetchAvailability();
    refreshQuote('retry', true);
  };

  const { destinationAmount, fee, sourceAmount } = checkout.quote;
  // A held re-price shows as one: the expired quote cannot be paid either way.
  const isRepricing = isRequoting || repriceHeldAt !== null;

  // No rate row: Wirex documents `rate` only as "card-to-reference-currency", so
  // which way round it reads is not pinned down, and the total Wirex shows under
  // this already says what the card is charged.
  const rows = [
    {
      label: 'You get',
      value: formatWalletTopUpTokenAmount(destinationAmount.amount, destinationAmount.currency),
    },
    { label: 'To', value: 'Solid wallet' },
    ...(SHOWS_PRICE_DETAILS && fee
      ? [{ label: 'Fee', value: formatWalletTopUpMoney(fee.amount, fee.currency) }]
      : []),
    ...(SHOWS_TOTAL
      ? [
          {
            label: 'You pay',
            value: formatWalletTopUpMoney(sourceAmount.amount, sourceAmount.currency),
          },
        ]
      : []),
  ];

  return (
    <View className="shrink-0 gap-6">
      <View className="rounded-2xl bg-card">
        {rows.map((row, index) => (
          <ReviewRow
            key={row.label}
            label={row.label}
            value={row.value}
            last={index === rows.length - 1}
          />
        ))}
      </View>

      {isRepricing ? (
        <View className="flex-row items-center gap-2">
          <ActivityIndicator size="small" color="#94F27F" />
          <Text className="text-sm font-medium leading-5 text-white/70">Getting a new price…</Text>
        </View>
      ) : null}

      {shownError || !sdk ? (
        <View className="gap-3 rounded-[15px] bg-[#1C1C1C] p-4">
          <Text className="text-sm text-red-500">{shownError}</Text>
          <Button
            className="h-12 rounded-full"
            variant="secondary"
            disabled={isRequoting}
            onPress={handleRetry}
          >
            <Text className="text-base font-semibold text-white">Try again</Text>
          </Button>
        </View>
      ) : isRepricing ? null : (
        <WalletCheckout key={checkoutKey} sdk={sdk} checkout={checkout} handlers={handlers} />
      )}

      {watched.length ? (
        <Text className="text-sm font-medium leading-5 text-white/70">{HANDOFF_PENDING_TEXT}</Text>
      ) : null}

      <NeedHelp />
    </View>
  );
};

export default WalletTopUpReview;
