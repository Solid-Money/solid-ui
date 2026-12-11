import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Check, Clock, XCircle } from 'lucide-react-native';

import DepositStepper from '@/components/DepositStepper';
import NeedHelp from '@/components/NeedHelp';
import { RailLabel } from '@/components/Send/QrPay/QrPayRail';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { CHAIN_NAMES } from '@/constants/chains';
import { SEND_MODAL } from '@/constants/modals';
import { path } from '@/constants/path';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import {
  settleQrPayFunding,
  useApplyQrPayment,
  useQrPayment,
  useQrPayScanAgain,
} from '@/hooks/useQrPay';
import { track } from '@/lib/analytics';
import { formatCoin, formatLocalAmount, formatReceiptTime, qrPayOutcome } from '@/lib/qrPay';
import { cn } from '@/lib/utils';
import { usePendingQrPayFundingStore } from '@/store/usePendingQrPayFundingStore';
import { useQrPayStore } from '@/store/useQrPayStore';
import { useSendStore } from '@/store/useSendStore';

import type { QrPayOutcome } from '@/lib/qrPay';
import type { DepositProgressRow } from '@/lib/utils/deposit-steps';

/** Past this, "Paying…" becomes "Taking longer than usual". */
const TAKING_LONGER_MS = 2 * 60 * 1000;
/** How often an unconfirmed transfer is reported again from this screen. */
const REPORT_AGAIN_MS = 15 * 1000;

/**
 * After the coins have gone: the payment, polled until it is paid, returned or
 * timed out. "Paying…" covers every phase in which the merchant isn't paid
 * yet; the receipt is the screen a cashier looks at, so it carries the time to
 * the second and TransFi's reference.
 */
export const QrPayStatus = () => {
  const router = useRouter();
  const setModal = useSendStore(state => state.setModal);
  const reset = useQrPayStore(state => state.reset);
  const decode = useQrPayStore(state => state.decode);
  const stored = useQrPayStore(state => state.payment);
  const localTxHash = useQrPayStore(state => state.fundingTxHash);
  const scanAgain = useQrPayScanAgain();
  const { data: polled } = useQrPayment(stored?.paymentId);
  const payment = polled ?? stored;
  const applyPayment = useApplyQrPayment();
  // The transfer this phone sent for it and the backend hasn't got yet: with
  // its hash, or only its user operation when the wait for the receipt failed.
  const pending = usePendingQrPayFundingStore(state =>
    stored?.paymentId ? state.fundings[stored.paymentId] : undefined,
  );

  const sentFunding = Boolean(localTxHash || payment?.fundingTxHash || pending);
  const outcome: QrPayOutcome = payment ? qrPayOutcome(payment.phase, sentFunding) : 'paying';

  // The clock for "taking longer" starts when this screen first shows.
  const [shownAt] = useState(() => Date.now());
  const [takingLonger, setTakingLonger] = useState(false);
  useEffect(() => {
    if (outcome !== 'paying') return;
    const remaining = TAKING_LONGER_MS - (Date.now() - shownAt);
    const timer = setTimeout(() => setTakingLonger(true), Math.max(0, remaining));
    return () => clearTimeout(timer);
  }, [outcome, shownAt]);

  // Each tracked once: "taking longer" per payment, an outcome per payment and outcome.
  const tracked = useRef(new Set<string>());
  const paymentId = payment?.paymentId;
  const phase = payment?.phase;
  const paymentCurrency = payment?.currency;
  const refundReason = payment?.refundReason;
  useEffect(() => {
    if (!paymentId) return;
    const key = outcome === 'paying' ? (takingLonger ? 'taking_longer' : undefined) : outcome;
    if (!key || tracked.current.has(`${paymentId}:${key}`)) return;
    tracked.current.add(`${paymentId}:${key}`);
    if (key === 'taking_longer') {
      track(TRACKING_EVENTS.QR_PAY_TAKING_LONGER, { payment_id: paymentId, phase });
    } else {
      track(TRACKING_EVENTS.QR_PAY_OUTCOME_VIEWED, {
        payment_id: paymentId,
        outcome,
        currency: paymentCurrency,
        refund_reason: refundReason,
      });
    }
  }, [outcome, paymentCurrency, paymentId, phase, refundReason, takingLonger]);

  // The backend hasn't got the transfer yet (the first report didn't land, the
  // chain hadn't caught up, or the receipt never came): find its hash if need
  // be and tell it again while this screen is open. What the backend answers
  // goes into the polled payment, so a payment that had timed out and stopped
  // polling picks up again. The reconciler does the same once the drawer is
  // closed.
  // Shown here: a payment settled as paid away from this screen needn't be
  // announced again before the next one.
  const settledHere = usePendingQrPayFundingStore(state =>
    stored?.paymentId ? Boolean(state.settled[stored.paymentId]) : false,
  );
  useEffect(() => {
    if (settledHere && stored?.paymentId) {
      usePendingQrPayFundingStore.getState().dismissSettled(stored.paymentId);
    }
  }, [settledHere, stored?.paymentId]);

  const lastReport = useRef(0);
  useEffect(() => {
    if (!payment || !pending) return;
    if (payment.fundingTxHash) {
      usePendingQrPayFundingStore.getState().forget(payment.paymentId);
      return;
    }
    if (payment.phase !== 'awaiting_funds' && payment.phase !== 'expired') return;
    if (Date.now() - lastReport.current < REPORT_AGAIN_MS) return;
    lastReport.current = Date.now();
    settleQrPayFunding(pending)
      .then(updated => {
        if (updated) applyPayment(updated);
      })
      .catch(() => undefined);
  }, [applyPayment, payment, pending]);

  const close = () => {
    reset();
    setModal(SEND_MODAL.CLOSE);
  };
  const openActivity = () => {
    close();
    router.push(path.ACTIVITY);
  };

  const currency = payment?.currency ?? decode?.currency ?? '';
  const merchant = payment?.merchantName || decode?.merchantName || 'the merchant';
  const localLine = formatLocalAmount(payment?.localAmount, currency);
  // A payment from a server that only took USDC names no coin.
  const coin = payment?.tokenSymbol ?? 'USDC';
  const usdcLine = formatCoin(payment?.usdcAmount, coin);

  if (outcome === 'expired') {
    return (
      <Outcome
        icon={<Clock size={44} color="rgba(255,255,255,0.7)" />}
        title="Payment timed out"
        body={`${merchant} wasn’t paid. Nothing was taken from your balance.`}
      >
        <Button className="h-12 rounded-2xl" variant="brand" onPress={scanAgain}>
          <Text className="text-base font-bold text-black">Scan again</Text>
        </Button>
        <Button className="h-12 rounded-2xl" variant="secondary" onPress={close}>
          <Text className="text-base font-bold">Close</Text>
        </Button>
      </Outcome>
    );
  }

  if (outcome === 'refunding' || outcome === 'refunded') {
    const returned = outcome === 'refunded';
    const refund = formatCoin(payment?.refundAmount ?? payment?.usdcAmount, coin);
    const rows: DepositProgressRow[] = [
      { key: 'received', label: `${coin} sent`, state: 'complete' },
      { key: 'confirmed', label: `${merchant} wasn’t paid`, state: 'failed' },
      {
        key: 'depositing',
        label: returned ? `${coin} returned` : `Returning your ${coin}`,
        state: returned ? 'complete' : 'active',
      },
    ];
    return (
      <Outcome
        icon={<XCircle size={44} color="#F87171" />}
        title="Payment didn’t go through"
        body={
          returned
            ? `${merchant}’s bank didn’t accept it. Your ${refund} is back in your wallet.`
            : `${merchant}’s bank didn’t accept it. Your ${refund} is being returned — you don’t need to do anything.`
        }
      >
        <DepositStepper rows={rows} />
        {payment?.paymentId ? (
          <Text className="px-1 text-xs text-muted-foreground">
            Reference: {payment.orderId ?? payment.paymentId}
          </Text>
        ) : null}
        {!returned ? <NeedHelp /> : null}
        <Button className="h-12 rounded-2xl" variant="brand" onPress={scanAgain}>
          <Text className="text-base font-bold text-black">Scan again</Text>
        </Button>
        <Button className="h-12 rounded-2xl" variant="secondary" onPress={close}>
          <Text className="text-base font-bold">Close</Text>
        </Button>
      </Outcome>
    );
  }

  if (outcome === 'paid') {
    const rows = [
      payment?.orderId ? { label: 'Reference', value: payment.orderId } : null,
      decode?.bankName || payment?.bankName
        ? { label: 'Bank', value: (payment?.bankName || decode?.bankName) as string }
        : null,
      { label: 'Network', value: <RailLabel currency={currency} rail={decode?.rail} /> },
      { label: 'You paid', value: usdcLine },
      payment?.chainId
        ? { label: 'From', value: `Wallet on ${CHAIN_NAMES[payment.chainId] ?? 'chain'}` }
        : null,
    ].filter(row => row !== null);

    return (
      <View className="gap-6">
        <View className="items-center gap-2 pt-2">
          <View className="items-center justify-center rounded-full bg-brand/15 p-5">
            <Check size={40} color="#94F27F" />
          </View>
          <Text className="text-center text-sm text-white/70">Paid to {merchant}</Text>
          <Text className="text-center text-4xl font-semibold">{localLine}</Text>
          {payment?.paidAt ? (
            <Text className="text-center text-sm text-white/70">
              {formatReceiptTime(payment.paidAt)}
            </Text>
          ) : null}
        </View>

        <View className="rounded-2xl bg-card">
          {rows.map((row, index) => (
            <View
              key={row.label}
              className={cn(
                'flex-row items-center justify-between gap-4 p-5',
                index === rows.length - 1 ? '' : 'border-b border-foreground/10',
              )}
            >
              <Text className="text-base text-muted-foreground">{row.label}</Text>
              {typeof row.value === 'string' ? (
                <Text
                  className="flex-1 text-right text-base font-semibold"
                  numberOfLines={1}
                  selectable
                >
                  {row.value}
                </Text>
              ) : (
                row.value
              )}
            </View>
          ))}
        </View>

        <View className="gap-3">
          <Button className="h-12 rounded-2xl" variant="secondary" onPress={openActivity}>
            <Text className="text-base font-bold">View in Activity</Text>
          </Button>
          <Button className="h-12 rounded-2xl" variant="brand" onPress={close}>
            <Text className="text-base font-bold text-black">Done</Text>
          </Button>
        </View>
      </View>
    );
  }

  // Paying: the coins have left the wallet; the merchant isn't paid yet.
  const funded = payment
    ? payment.phase !== 'awaiting_funds' && payment.phase !== 'expired'
    : false;
  const rows: DepositProgressRow[] = [
    { key: 'received', label: `${coin} sent`, state: 'complete' },
    {
      key: 'confirmed',
      label: funded ? `Paying ${merchant}` : 'Confirming your transfer',
      state: 'active',
    },
    { key: 'depositing', label: 'Paid', state: 'pending' },
  ];

  return (
    <View className="gap-6">
      <View className="items-center gap-2 pt-2" aria-live="polite">
        {takingLonger ? (
          <View className="items-center justify-center rounded-full bg-card p-5">
            <Clock size={40} color="rgba(255,255,255,0.7)" />
          </View>
        ) : (
          <ActivityIndicator size="large" color="#94F27F" />
        )}
        <Text className="text-center text-2xl font-bold">
          {takingLonger ? 'Taking longer than usual' : `Paying ${merchant}`}
        </Text>
        <Text className="text-center text-3xl font-semibold">{localLine}</Text>
        <Text className="text-center text-sm text-white/70">{usdcLine} from your wallet</Text>
      </View>

      <DepositStepper rows={rows} />

      <Text className="px-1 text-center text-sm text-white/70">
        {takingLonger
          ? 'Your payment is still going through. Don’t pay again until it finishes — Activity shows when it does.'
          : 'Keep this screen open to show the cashier.'}
      </Text>

      {takingLonger ? (
        <View className="gap-3">
          <Button className="h-12 rounded-2xl" variant="secondary" onPress={openActivity}>
            <Text className="text-base font-bold">View in Activity</Text>
          </Button>
          <Button className="h-12 rounded-2xl" variant="brand" onPress={close}>
            <Text className="text-base font-bold text-black">Close</Text>
          </Button>
        </View>
      ) : null}
    </View>
  );
};

const Outcome = ({
  icon,
  title,
  body,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
  children: React.ReactNode;
}) => (
  <View className="gap-6 py-2">
    <View className="items-center gap-2">
      <View className="items-center justify-center rounded-full bg-card p-5">{icon}</View>
      <Text className="text-center text-2xl font-bold">{title}</Text>
      <Text className="text-center text-base text-muted-foreground">{body}</Text>
    </View>
    <View className="gap-3">{children}</View>
  </View>
);

export default QrPayStatus;
