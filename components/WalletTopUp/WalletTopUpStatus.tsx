import { useEffect, useRef } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { Check, Clock, XCircle } from 'lucide-react-native';

import DepositStepper from '@/components/DepositStepper';
import NeedHelp from '@/components/NeedHelp';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useWalletTopUpNavigation } from '@/components/WalletTopUp/WalletTopUpNavigation';
import { DEPOSIT_MODAL } from '@/constants/modals';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import useUser from '@/hooks/useUser';
import { useWalletTopUpStatus } from '@/hooks/useWalletTopUp';
import { track } from '@/lib/analytics';
import { refreshAccountQueries } from '@/lib/refreshAccountQueries';
import { refreshWalletActivity } from '@/lib/refreshWalletActivity';
import {
  formatWalletTopUpTokenAmount,
  getWalletTopUpProgress,
  WALLET_TOPUP_ENTRY,
  WALLET_TOPUP_METHOD_LABEL,
} from '@/lib/walletTopUp';
import { useWalletTopUpStore } from '@/store/useWalletTopUpStore';

/**
 * What to try after a failed top-up. Wirex does not pass on why a payment was
 * refused, and what it has told us about the declines so far comes down to the
 * card: one issued in another country than the account's, one from a country
 * its card processor does not accept, or the bank stopping the payment.
 *
 * No "try again in a few minutes": the same card is declined again far more
 * often than not, so the screen leads to another way to deposit instead.
 */
const FAILED_TIPS = (label: string) => [
  `Use a card issued in the country you live in. You can change the card in ${label}.`,
  'Ask your bank to allow the payment, then try again.',
];

/**
 * Last step: where the top-up is, read from our backend every few seconds until
 * it settles.
 *
 * A finished Pay sheet only means the card was charged. "Confirmed by Wirex"
 * turns on when Wirex completes the top-up, and "Added to your wallet" when our
 * payout lands in the Safe on Base: the top-up, less Solid's fee when one was charged.
 */
export const WalletTopUpStatus = () => {
  const navigate = useWalletTopUpNavigation();
  const queryClient = useQueryClient();
  const { user } = useUser();

  const storedMethod = useWalletTopUpStore(state => state.method);
  const source = useWalletTopUpStore(state => state.source);
  const estimationId = useWalletTopUpStore(state => state.estimationId);
  const receipt = useWalletTopUpStore(state => state.receipt);
  const statusEntry = useWalletTopUpStore(state => state.statusEntry);
  const reset = useWalletTopUpStore(state => state.reset);
  const restart = useWalletTopUpStore(state => state.restart);

  const { data: topUp } = useWalletTopUpStatus(estimationId);
  const status = topUp?.status;
  const method = topUp?.paymentMethod ?? storedMethod;
  const label = WALLET_TOPUP_METHOD_LABEL[method];

  const isCompleted = status === 'completed';
  const isFailed = status === 'failed' || status === 'expired';
  const isInReview = status === 'review';

  // What arrives, after Solid's fee; the whole top-up from a backend older than the fee.
  const received = topUp
    ? formatWalletTopUpTokenAmount(topUp.receiveAmount ?? topUp.amount, topUp.token)
    : receipt
      ? formatWalletTopUpTokenAmount(receipt.amount, receipt.currency)
      : null;

  // Polled, so each top-up's outcome is reported (and balances refreshed) once.
  // Per top-up, not per screen: a checkout that returns late can move this
  // screen on from an earlier payment that already finished here.
  const reportedRef = useRef(new Set<string>());
  useEffect(() => {
    if (!estimationId || !status || !(isCompleted || isFailed || isInReview)) return;
    if (reportedRef.current.has(estimationId)) return;
    reportedRef.current.add(estimationId);
    const analytics = {
      estimation_id: estimationId,
      status,
      payment_method: method,
      source,
      amount: topUp ? Number(topUp.amount) : undefined,
      currency: topUp?.currency,
    };
    if (!isCompleted) {
      track(TRACKING_EVENTS.WALLET_TOPUP_FAILED, analytics);
      return;
    }
    track(TRACKING_EVENTS.WALLET_TOPUP_COMPLETED, analytics);
    // The payout is in the Safe: the wallet balance, what the card can spend and
    // the activity feed are all behind it now.
    if (user?.userId && user.safeAddress) {
      void refreshAccountQueries(queryClient, user.userId, user.safeAddress).catch(() => {});
      void refreshWalletActivity(user.userId, user.safeAddress).catch(() => {});
    }
  }, [
    estimationId,
    isCompleted,
    isFailed,
    isInReview,
    method,
    queryClient,
    source,
    status,
    topUp,
    user?.safeAddress,
    user?.userId,
  ]);

  const close = () => {
    reset();
    navigate(DEPOSIT_MODAL.CLOSE);
  };

  const startAgain = () => {
    if (status === 'failed') {
      track(TRACKING_EVENTS.WALLET_TOPUP_TRY_AGAIN, {
        estimation_id: estimationId,
        payment_method: method,
        source,
      });
    }
    restart();
    navigate(DEPOSIT_MODAL.OPEN_WALLET_TOPUP_AMOUNT);
  };

  // Back to where the row was — the "Deposit with" chooser, or the card's
  // funding options — with this top-up done with.
  const depositAnotherWay = () => {
    track(TRACKING_EVENTS.WALLET_TOPUP_DEPOSIT_ANOTHER_WAY, {
      estimation_id: estimationId,
      payment_method: method,
      source,
    });
    navigate(WALLET_TOPUP_ENTRY);
    reset();
  };

  if (isFailed) {
    const isExpired = status === 'expired';
    return (
      <View className="flex-1 items-center justify-center gap-6 px-4">
        <View className="items-center justify-center rounded-full bg-card p-6">
          {isExpired ? <Clock size={48} color="#F87171" /> : <XCircle size={48} color="#F87171" />}
        </View>
        <View className="items-center gap-2">
          <Text className="text-center text-2xl font-bold text-primary">
            {isExpired ? 'Price expired' : "Top-up didn't go through"}
          </Text>
          <Text className="text-center text-base text-muted-foreground">
            {isExpired
              ? 'Nothing was charged. Start again to get a new price.'
              : `The payment wasn't approved, so nothing was added to your wallet.`}
          </Text>
        </View>
        {isExpired ? null : (
          <View className="w-full gap-2 rounded-2xl bg-card p-4">
            <Text className="text-sm font-semibold text-primary">What you can try</Text>
            {FAILED_TIPS(label).map(tip => (
              <Text key={tip} className="text-sm leading-5 text-muted-foreground">
                {`\u2022 ${tip}`}
              </Text>
            ))}
          </View>
        )}
        <View className="mt-auto w-full gap-3">
          {isExpired ? (
            <Button className="h-14 rounded-full" variant="brand" onPress={startAgain}>
              <Text className="text-base font-bold text-primary-foreground">Start again</Text>
            </Button>
          ) : (
            // A declined card is usually declined again, so another way to
            // deposit leads, and trying the card again comes second.
            <>
              <Button className="h-14 rounded-full" variant="brand" onPress={depositAnotherWay}>
                <Text className="text-base font-bold text-primary-foreground">
                  Deposit another way
                </Text>
              </Button>
              <Button className="h-12 rounded-full" variant="ghost" onPress={startAgain}>
                <Text className="text-base font-semibold text-muted-foreground">Try again</Text>
              </Button>
            </>
          )}
          <Button className="h-12 rounded-full" variant="ghost" onPress={close}>
            <Text className="text-base font-semibold text-muted-foreground">Close</Text>
          </Button>
          {isExpired ? null : <NeedHelp />}
        </View>
      </View>
    );
  }

  if (isInReview) {
    return (
      <View className="flex-1 items-center justify-center gap-6 px-4">
        <View className="items-center justify-center rounded-full bg-card p-6">
          <Clock size={48} color="#A1A1AA" />
        </View>
        <View className="items-center gap-2">
          <Text className="text-center text-2xl font-bold text-primary">
            We&apos;re checking this top-up
          </Text>
          <Text className="text-center text-base text-muted-foreground">
            No action needed. It will show in your activity once it&apos;s done.
          </Text>
        </View>
        <View className="mt-auto w-full gap-3">
          <Button className="h-14 rounded-full" variant="brand" onPress={close}>
            <Text className="text-base font-bold text-primary-foreground">Done</Text>
          </Button>
          <NeedHelp />
        </View>
      </View>
    );
  }

  // Not read yet, or nothing recorded yet, after a checkout that could not say
  // whether the payment went through: don't claim it is on its way.
  const isChecking = statusEntry !== 'executed' && (!status || status === 'quoted');

  return (
    <View className="flex-1 gap-6">
      <View className="items-center gap-2 pt-2">
        {isCompleted ? (
          <View className="items-center justify-center rounded-full bg-card p-5">
            <Check size={40} color="#94F27F" />
          </View>
        ) : (
          <ActivityIndicator size="large" color="#94F27F" />
        )}
        <Text className="text-center text-2xl font-bold text-primary">
          {isCompleted
            ? 'Top-up complete'
            : isChecking
              ? 'Checking your top-up…'
              : 'Top-up on its way'}
        </Text>
        <Text className="text-center text-base text-muted-foreground">
          {isCompleted
            ? `${received ?? 'Your top-up'} is in your Solid wallet.`
            : isChecking
              ? 'This updates as soon as we know whether your payment went through.'
              : `${received ?? 'Your top-up'} is being added to your wallet. This usually takes about a minute.`}
        </Text>
      </View>

      <DepositStepper rows={getWalletTopUpProgress(status, method)} />

      <View className="mt-auto gap-3">
        <Button
          className="h-14 rounded-full"
          variant={isCompleted ? 'brand' : 'secondary'}
          onPress={close}
        >
          <Text
            className={
              isCompleted
                ? 'text-base font-bold text-primary-foreground'
                : 'text-base font-semibold text-white'
            }
          >
            Done
          </Text>
        </Button>
        <NeedHelp />
      </View>
    </View>
  );
};

export default WalletTopUpStatus;
