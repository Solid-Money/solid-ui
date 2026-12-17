import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { useQueryClient } from '@tanstack/react-query';
import { Clock, Info, Key } from 'lucide-react-native';
import { formatUnits } from 'viem';

import { MerchantCard, RailLabel } from '@/components/Send/QrPay/QrPayRail';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { CHAIN_NAMES } from '@/constants/chains';
import { DEPOSIT_MODAL, SEND_MODAL } from '@/constants/modals';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { useCashoutKycNavigate } from '@/hooks/useCashout';
import {
  isQrPayNonceCurrent,
  QrPayNonceMovedError,
  qrPayQuoteQuery,
  settleQrPayFunding,
  startQrPayFunding,
  useApplyQrPayment,
  useCreateQrPayment,
  useQrPayConfig,
  useQrPayEntry,
  useQrPayScanAgain,
  useQrPaySources,
} from '@/hooks/useQrPay';
import useSend from '@/hooks/useSend';
import useUser from '@/hooks/useUser';
import { track } from '@/lib/analytics';
import { sanitizeTechnicalMessage, showFailureSheet, toUserError } from '@/lib/errors';
import { StoppedBeforeSendError } from '@/lib/errors/StoppedBeforeSendError';
import {
  checkPaymentInstructions,
  formatCoin,
  formatCountdown,
  formatLocalAmount,
  formatQrPayRate,
  heldCoins,
  isAlreadyFunded,
  joinCoins,
  pickQrPaySource,
  QrPayInstructionsError,
  qrPayOutcome,
  type QrPaySource,
  quoteSecondsLeft,
  toUsdcWei,
  USDC_DECIMALS,
} from '@/lib/qrPay';
import {
  asTransfiError,
  kycUpgradeLevel,
  TRANSFI_ERROR_CODE,
  TransfiError,
} from '@/lib/transfiErrors';
import { TokenType, TransactionType } from '@/lib/types';
import { cn } from '@/lib/utils';
import { useDepositStore } from '@/store/useDepositStore';
import { usePendingQrPayFundingStore } from '@/store/usePendingQrPayFundingStore';
import { useQrPayStore } from '@/store/useQrPayStore';
import { useSendStore } from '@/store/useSendStore';
import { useTransfiStore } from '@/store/useTransfiStore';

import type { QrPayFundingStart } from '@/lib/qrPayFunding';
import type { QrPayPayment, QrPayQuote } from '@/lib/types';
import type { Address } from 'viem';

/** Pressing Pay with less than this left on the price fetches a new one first. */
const MIN_SECONDS_TO_PAY = 3;
/** The least time between two prices fetched without the user asking. */
const AUTO_REFRESH_GAP_MS = 10 * 1000;
/** Before the deposit drawer opens, the Send drawer's close animation finishes. */
const DRAWER_HANDOFF_MS = 350;

/** Something on Review worth stopping for, and what the user can do about it. */
type ReviewNote = {
  /** Copy, or copy naming the coin the payment would go out in when shown. */
  message: string | ((coin: string) => string);
  tone: 'info' | 'problem';
  action?: 'refresh' | 'scan';
};

type Stage = 'idle' | 'pricing' | 'opening' | 'sending';

/**
 * What became of an earlier payment, for the sheet that shows it before a new
 * one is sent: its coins left in every case, but only `paid` means the
 * merchant has the money.
 */
const earlierPaymentCopy = (earlier: QrPayPayment): string => {
  const what = `Your earlier payment of ${formatLocalAmount(earlier.localAmount, earlier.currency)} to ${earlier.merchantName || 'a merchant'}`;
  const coin = earlier.tokenSymbol ?? 'USDC';
  switch (qrPayOutcome(earlier.phase, true)) {
    case 'paid':
      return `${what} went through.`;
    case 'refunding':
      return `${what} was sent, but the merchant couldn’t be paid. Its ${coin} is on its way back to you.`;
    case 'refunded':
      return `${what} was sent, but the merchant couldn’t be paid. Its ${coin} was returned to you.`;
    default:
      return `${what} was sent and is being paid to the merchant.`;
  }
};

/**
 * Last Scan to Pay step: the price the user agrees to, held for under a
 * minute, and the press that pays.
 *
 * Pay opens the payment and sends the coins in one go, so the collection
 * address is only ever the one the backend just returned for this payment —
 * never typed, pasted or kept from an earlier one. The coin is picked here,
 * never asked: the first of USDC then USDT, chain by chain, that covers the
 * whole amount. Before anything is signed the instructions are checked
 * against what is on screen: chain, coin, a real address, the exact amount
 * quoted, a deadline still ahead, and a balance that covers it.
 */
export const QrPayReview = () => {
  const queryClient = useQueryClient();
  const setModal = useSendStore(state => state.setModal);
  const navigateKyc = useCashoutKycNavigate();
  const { startQrPay } = useQrPayEntry();
  const scanAgain = useQrPayScanAgain();
  const setTransfiError = useTransfiStore(state => state.setError);
  const { user } = useUser();

  const decode = useQrPayStore(state => state.decode);
  const localAmount = useQrPayStore(state => state.localAmount);
  const quote = useQrPayStore(state => state.quote);
  const setQuote = useQrPayStore(state => state.setQuote);
  const setAttempt = useQrPayStore(state => state.setAttempt);
  const setPayment = useQrPayStore(state => state.setPayment);
  const setFundingTxHash = useQrPayStore(state => state.setFundingTxHash);
  const unconfirmedSend = useQrPayStore(state => state.unconfirmedSend);
  const setUnconfirmedSend = useQrPayStore(state => state.setUnconfirmedSend);
  const applyPayment = useApplyQrPayment();

  const { data: config } = useQrPayConfig();
  const sources = useQrPaySources(config?.chains);
  const usdcWei = toUsdcWei(quote?.usdcAmount);
  const pick =
    usdcWei === undefined ? ({ status: 'loading' } as const) : pickQrPaySource(sources, usdcWei);
  const source = pick.status === 'covered' ? pick.source : undefined;
  // The coin the payment goes out in, or the ones it could while none is picked.
  const coin = source?.symbol ?? joinCoins(heldCoins(sources), 'or');

  const { send, totpModal } = useSend({
    tokenAddress: (source?.tokenAddress ?? '0x') as Address,
    tokenDecimals: USDC_DECIMALS,
    tokenSymbol: source?.symbol ?? 'USDC',
    chainId: source?.chainId ?? 0,
    tokenType: TokenType.ERC20,
  });
  const createPayment = useCreateQrPayment();

  const [stage, setStage] = useState<Stage>('idle');
  const [note, setNote] = useState<ReviewNote>();
  const [now, setNow] = useState(() => Date.now());
  const secondsLeft = quoteSecondsLeft(quote?.expiresAt, now);
  const currency = decode?.currency ?? quote?.currency ?? '';

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Once per visit.
  const viewTracked = useRef(false);
  const fixedAmount = Boolean(decode?.fixedAmount);
  useEffect(() => {
    if (viewTracked.current) return;
    viewTracked.current = true;
    track(TRACKING_EVENTS.QR_PAY_REVIEW_VIEWED, { currency, fixed_amount: fixedAmount });
  }, [currency, fixedAmount]);

  /** A new price for the same code and amount. Resolves with it, or undefined if none came. */
  const refreshQuote = useCallback(
    async (
      reason: 'expired' | 'missing' | 'refused' | 'manual',
    ): Promise<QrPayQuote | undefined> => {
      if (!decode) return undefined;
      const { decodeId } = decode;
      const amount = localAmount;
      // Priced for this code and amount: if Review was left, or another code
      // scanned, meanwhile, the answer is for a flow that is gone.
      const stillCurrent = () => {
        const now = useQrPayStore.getState();
        return now.decode?.decodeId === decodeId && now.localAmount === amount;
      };
      const previous = useQrPayStore.getState().quote;
      setStage('pricing');
      try {
        const fresh = await queryClient.fetchQuery({
          ...qrPayQuoteQuery(decodeId, amount),
          staleTime: 0,
        });
        if (!stillCurrent()) return undefined;
        setQuote(fresh);
        setNow(Date.now());
        track(TRACKING_EVENTS.QR_PAY_QUOTE_REFRESHED, {
          reason,
          currency,
          changed: previous ? previous.usdcAmount !== fresh.usdcAmount : false,
        });
        setNote(
          previous && previous.usdcAmount !== fresh.usdcAmount
            ? {
                tone: 'info',
                // The new price may be paid in another coin: named when shown.
                message: coin =>
                  `The price moved: it’s now ${formatCoin(fresh.usdcAmount, coin)}. Check it and pay again.`,
              }
            : undefined,
        );
        return fresh;
      } catch (error) {
        if (!stillCurrent()) return undefined;
        const refused = asTransfiError(error);
        // The decode behind the price has gone (they live ten minutes): only a
        // fresh scan of the code can price it again.
        if (refused.code === TRANSFI_ERROR_CODE.QR_PAY_QUOTE_EXPIRED) {
          setNote({
            tone: 'problem',
            message: 'This code has expired. Scan it again to pay. Nothing was charged.',
            action: 'scan',
          });
        } else {
          setNote({ tone: 'problem', message: refused.message, action: 'refresh' });
        }
        return undefined;
      } finally {
        setStage('idle');
      }
    },
    [currency, decode, localAmount, queryClient, setQuote],
  );

  // Review always opens on a live price, and gets a new one when it runs out.
  // At most one automatic fetch per AUTO_REFRESH_GAP_MS: a phone whose clock
  // runs ahead of the server's sees every new price as already expired, and
  // must not fetch in a loop.
  const refreshing = useRef(false);
  const lastAutoRefresh = useRef(0);
  useEffect(() => {
    if (stage !== 'idle' || refreshing.current || note?.tone === 'problem') return;
    if (unconfirmedSend || (quote && secondsLeft > 0)) return;
    if (now - lastAutoRefresh.current < AUTO_REFRESH_GAP_MS) return;
    lastAutoRefresh.current = now;
    refreshing.current = true;
    void refreshQuote(quote ? 'expired' : 'missing').finally(() => {
      refreshing.current = false;
    });
  }, [note?.tone, now, quote, refreshQuote, secondsLeft, stage, unconfirmedSend]);

  // Once per price that can't be covered.
  const shortTracked = useRef<string | undefined>(undefined);
  const shortQuoteId = pick.status === 'short' ? quote?.quoteId : undefined;
  const shortfallWei = pick.status === 'short' ? pick.shortfallWei : undefined;
  const quotedUsdc = quote?.usdcAmount;
  useEffect(() => {
    if (!shortQuoteId || shortfallWei === undefined || shortTracked.current === shortQuoteId) {
      return;
    }
    shortTracked.current = shortQuoteId;
    track(TRACKING_EVENTS.QR_PAY_INSUFFICIENT_BALANCE, {
      currency,
      usdc_amount: Number(quotedUsdc),
      shortfall: Number(formatUnits(shortfallWei, USDC_DECIMALS)),
    });
  }, [currency, quotedUsdc, shortQuoteId, shortfallWei]);

  /** The server refused to open the payment: say why, or take the user where it can be fixed. */
  const handleRefusal = async (error: unknown, retry: () => void) => {
    const refused = error instanceof TransfiError ? error : undefined;
    track(TRACKING_EVENTS.QR_PAY_PAYMENT_REFUSED, {
      code: refused?.code ?? toUserError(error).code,
      action: refused?.action,
      currency,
    });
    if (refused?.code === TRANSFI_ERROR_CODE.QR_PAY_QUOTE_EXPIRED) {
      await refreshQuote('refused');
      return;
    }
    if (refused?.code === TRANSFI_ERROR_CODE.KYC_REQUIRED) {
      void startQrPay(useQrPayStore.getState().entry);
      return;
    }
    // Past the limits of the user's verification level: TransFi's own page for
    // the next level, through the screen buy crypto and cash-out use for it.
    if (refused && (kycUpgradeLevel(refused) || refused.action === 'complete_kyc')) {
      useQrPayStore.getState().setKycActive(true);
      setTransfiError(refused, DEPOSIT_MODAL.OPEN_BUY_CRYPTO_AMOUNT);
      navigateKyc(DEPOSIT_MODAL.OPEN_BUY_CRYPTO_ERROR);
      return;
    }
    // Nothing has left the wallet yet, whatever went wrong.
    void showFailureSheet(error, {
      action: 'qr_pay',
      title: 'Payment not sent',
      details: { amount: quote?.usdcAmount, token: coin },
      onRetry: refused && refused.action !== 'retry' ? undefined : retry,
    });
  };

  /**
   * `acknowledged`: the user was told of an earlier payment on another
   * network that isn't settled, and chose to pay anyway. `rerun`: the checks
   * before sending are running again because the nonce moved; once only.
   */
  const handlePay = async ({
    acknowledged = false,
    rerun = false,
  }: { acknowledged?: boolean; rerun?: boolean } = {}) => {
    if (stage !== 'idle' || unconfirmedSend || !decode || !quote || !source) return;
    setNote(undefined);

    // A price about to run out is renewed first; the user confirms the new one.
    if (quoteSecondsLeft(quote.expiresAt) < MIN_SECONDS_TO_PAY) {
      await refreshQuote('expired');
      return;
    }

    // One key per attempt at this price, chain and coin: a retry after a
    // dropped response gets the same payment back, never a second one.
    const attempt = useQrPayStore.getState();
    const idempotencyKey =
      attempt.idempotencyKey &&
      attempt.chainId === source.chainId &&
      attempt.tokenSymbol === source.symbol
        ? attempt.idempotencyKey
        : Crypto.randomUUID();
    setAttempt({ idempotencyKey, chainId: source.chainId, tokenSymbol: source.symbol });
    track(TRACKING_EVENTS.QR_PAY_CONFIRMED, {
      currency,
      chain_id: source.chainId,
      token_symbol: source.symbol,
      local_amount: Number(quote.localAmount),
      usdc_amount: Number(quote.usdcAmount),
    });

    // Whether this press still owns the flow: discarding Review, or a new
    // price, drops the attempt's key, and then nothing opened for it is paid.
    const stillOurs = () => {
      const now = useQrPayStore.getState();
      return now.idempotencyKey === idempotencyKey && now.quote?.quoteId === quote.quoteId;
    };
    // A sheet's retry runs once the sheet has closed: only if this press still
    // owns the flow then, so a Review discarded meanwhile opens no payment.
    const again =
      (options: { acknowledged?: boolean } = {}) =>
      () => {
        if (stillOurs()) void handlePay(options);
      };

    let payment: QrPayPayment;
    try {
      setStage('opening');
      payment = await createPayment.mutateAsync({
        quoteId: quote.quoteId,
        chainId: source.chainId,
        tokenSymbol: source.symbol,
        idempotencyKey,
      });
    } catch (error) {
      setStage('idle');
      if (stillOurs()) await handleRefusal(error, again());
      return;
    }
    if (!stillOurs()) {
      setStage('idle');
      return;
    }
    setPayment(payment);

    // Already paid for on an earlier press: follow it, never send twice.
    if (isAlreadyFunded(payment)) {
      setStage('idle');
      setModal(SEND_MODAL.OPEN_QR_PAY_STATUS);
      return;
    }

    let amount: string;
    try {
      amount = formatUnits(
        checkPaymentInstructions(payment, {
          chainId: source.chainId,
          usdcAmount: quote.usdcAmount,
          tokenAddress: source.tokenAddress,
          tokenSymbol: source.symbol,
          balanceWei: source.balanceWei,
        }),
        USDC_DECIMALS,
      );
    } catch (error) {
      setStage('idle');
      track(TRACKING_EVENTS.QR_PAY_FUNDING_FAILED, {
        payment_id: payment.paymentId,
        stage: 'check',
        error_message: sanitizeTechnicalMessage(error),
      });
      void showFailureSheet(error, {
        action: 'qr_pay',
        title: 'Payment not sent',
        details: { amount: quote.usdcAmount, token: coin },
      });
      return;
    }

    // Read before sending: the nonce it is sent with and a block to find it
    // from, so it can be traced on the chain even if the bundler's answer is
    // lost. Without them, nothing is sent: a transfer that couldn't be traced
    // is one that could be paid twice. An earlier one that may have gone out,
    // and isn't settled yet, holds this one back.
    setStage('sending');
    const sender = user?.safeAddress;
    const start: QrPayFundingStart = sender
      ? await startQrPayFunding(source.chainId, sender)
      : { kind: 'unreachable', paid: [] };
    if (!stillOurs()) {
      setStage('idle');
      return;
    }
    // Earlier payments that turned out to have gone through: shown before
    // anything else is sent, held or not. Paying anyway is the user's choice,
    // from the sheet.
    if (start.paid.length > 0) {
      setStage('idle');
      const { dismissSettled } = usePendingQrPayFundingStore.getState();
      for (const earlier of start.paid) applyPayment(earlier);
      // This payment, funded by an earlier transfer of its own: Status follows
      // it, and only it is taken as shown. Any other is kept for the next
      // press to show.
      const own = start.paid.find(earlier => earlier.paymentId === payment.paymentId);
      if (own) {
        dismissSettled(own.paymentId);
        setPayment(own);
        setModal(SEND_MODAL.OPEN_QR_PAY_STATUS);
        return;
      }
      for (const earlier of start.paid) dismissSettled(earlier.paymentId);
      const [earlier] = start.paid;
      const more = start.paid.length - 1;
      void showFailureSheet(
        new QrPayInstructionsError(
          earlierPaymentCopy(earlier) +
            (more > 0
              ? ` ${more} more earlier payment${more > 1 ? 's are' : ' is'} in Activity.`
              : '') +
            ' Nothing was sent now — check Activity before you pay again.' +
            (start.kind === 'held' ? ' Another earlier payment is still being confirmed.' : ''),
        ),
        {
          action: 'qr_pay',
          title:
            qrPayOutcome(earlier.phase, true) === 'paid'
              ? 'Earlier payment went through'
              : 'Earlier payment sent',
          details: { amount: quote.usdcAmount, token: coin },
          onRetry: again(),
        },
      );
      return;
    }
    if (start.kind !== 'ready') {
      setStage('idle');
      void showFailureSheet(
        new QrPayInstructionsError(
          start.kind === 'held'
            ? 'An earlier payment may still be going through. Nothing was sent — check Activity, then try again.'
            : 'We couldn’t reach the network. Nothing was sent — try again.',
        ),
        {
          action: 'qr_pay',
          title: 'Payment not sent',
          details: { amount: quote.usdcAmount, token: coin },
          onRetry: again(),
        },
      );
      return;
    }
    // One on another network isn't settled: a shared nonce can't keep two
    // transfers on different chains apart, so the user decides, told first.
    if (start.elsewhere.length > 0 && !acknowledged) {
      setStage('idle');
      const networks = start.elsewhere
        .map(id => CHAIN_NAMES[id] ?? 'another network')
        .join(' and ');
      void showFailureSheet(
        new QrPayInstructionsError(
          `An earlier payment on ${networks} may still be going through. If it does, paying now would pay twice — check Activity first.`,
        ),
        {
          action: 'qr_pay',
          title: 'Earlier payment not confirmed',
          details: { amount: quote.usdcAmount, token: coin },
          onRetry: again({ acknowledged: true }),
          retryLabel: 'Pay anyway',
        },
      );
      return;
    }

    const merchant = payment.merchantName || decode.merchantName || 'merchant';
    const userId = user?.userId;
    const pending = usePendingQrPayFundingStore.getState();
    const record = {
      paymentId: payment.paymentId,
      userId: userId ?? '',
      chainId: source.chainId,
      sender,
      block: start.block,
      nonce: start.nonce.toString(),
    };
    // Set once the transfer may reach the bundler: from then on a failure
    // doesn't say nothing went out.
    let handedOver = false;
    // Set once the bundler has it: from then on it may land whatever happens
    // to the wait for its receipt.
    let broadcast = false;
    try {
      const receipt = await send(
        amount,
        payment.collectAddress as Address,
        {
          type: TransactionType.QR_PAYMENT,
          title: `Paid ${merchant}`,
          shortTitle: 'Scan to pay',
          description: `Scan to pay · ${formatLocalAmount(payment.localAmount, payment.currency)}`,
          metadata: {
            paymentId: payment.paymentId,
            merchantName: merchant,
            localAmount: payment.localAmount,
            currency: payment.currency,
            rail: decode.rail,
          },
        },
        {
          nonce: start.nonce,
          // Kept before the bundler can have it, so a transfer whose answer
          // never comes back is still found by its nonce and reported — and
          // no second payment goes out while it may land.
          onBeforeBroadcast: async () => {
            // The nonce read above may have been used while TOTP or the
            // wallet was being set up — by the earlier transfer the checks
            // exist for, perhaps. Then nothing is sent with it, and the
            // checks run again. If it can't be read, nothing is sent either:
            // a nonce that can't be confirmed may be a stale one.
            const current = await isQrPayNonceCurrent(source.chainId, sender ?? '', start.nonce);
            if (current === false) throw new QrPayNonceMovedError();
            if (current !== true) {
              throw new StoppedBeforeSendError(
                'We couldn’t reach the network. Nothing was sent — try again.',
              );
            }
            // Review discarded while that was read: nothing is signed for a
            // flow that is gone.
            if (!stillOurs()) throw new StoppedBeforeSendError('Nothing was sent.');
            handedOver = true;
            if (userId) pending.remember({ ...record, sentAt: Date.now() });
          },
          // Then with its user operation, which its receipt is asked for by.
          onUserOpHash: (userOpHash, nonce) => {
            broadcast = true;
            if (userId) {
              usePendingQrPayFundingStore.getState().remember({
                ...record,
                userOpHash,
                nonce: nonce.toString(),
                sentAt: Date.now(),
              });
            }
          },
        },
      );
      // The on-chain hash, which the backend looks up — not the user operation's.
      const txHash = receipt.transactionHash;
      if (userId) {
        const { fundings, remember } = usePendingQrPayFundingStore.getState();
        remember({
          ...fundings[payment.paymentId],
          ...record,
          txHash,
          sentAt: fundings[payment.paymentId]?.sentAt ?? Date.now(),
        });
      }
      track(TRACKING_EVENTS.QR_PAY_FUNDING_SENT, {
        payment_id: payment.paymentId,
        chain_id: source.chainId,
        token_symbol: source.symbol,
        usdc_amount: Number(amount),
        currency,
      });
      // Reported in the background; the status screen and the reconciler try
      // again if this one doesn't land. Through the same queue as theirs and
      // the next payment's checks, so none of them races it, and its answer is
      // kept until shown: Status takes it as shown, but if Review was
      // discarded meanwhile, the next payment shows it first. The answer
      // always updates this payment's polled copy, and the flow's own only
      // while it is still this payment's — the user may have started another
      // by then.
      const recorded = usePendingQrPayFundingStore.getState().fundings[payment.paymentId];
      if (userId && recorded) {
        settleQrPayFunding(recorded)
          .then(updated => {
            if (!updated) return;
            applyPayment(updated);
            if (useQrPayStore.getState().payment?.paymentId === updated.paymentId) {
              setPayment(updated);
            }
          })
          .catch(() => undefined);
      }
      setStage('idle');
      // Review was discarded while the transfer went out: it is recorded, and
      // the reconciler reports it; there is no flow left to show it in.
      if (!stillOurs()) return;
      setFundingTxHash(txHash);
      setModal(SEND_MODAL.OPEN_QR_PAY_STATUS);
    } catch (error) {
      const userError = toUserError(error, { action: 'qr_pay' });
      track(TRACKING_EVENTS.QR_PAY_FUNDING_FAILED, {
        payment_id: payment.paymentId,
        stage: 'send',
        cancelled: userError.silent,
        nothing_sent: userError.nothingSent === true,
        broadcast,
        // Sanitized: a failed user operation's message carries the bundler URL,
        // API key included.
        error_message: sanitizeTechnicalMessage(error),
      });
      // Nothing left the wallet (or the user backed out): before the bundler
      // could have it, refused by it, or cancelled at the passkey or fee
      // prompt, which come before it. The same payment can be sent again.
      const nothingSent = !handedOver || userError.nothingSent === true || userError.silent;
      // Then its record goes; one that may have gone out stays, for the
      // reconciler to settle by its nonce whatever happens to this flow.
      if (handedOver && nothingSent && !broadcast) {
        usePendingQrPayFundingStore.getState().forget(payment.paymentId);
      }
      setStage('idle');
      // Discarded meanwhile: whatever was broadcast is recorded and the
      // reconciler sees it through. Nothing is reopened, and no retry is
      // offered for a flow that is gone.
      if (!stillOurs()) return;
      // The nonce moved before anything was sent: the checks run again, with
      // the same payment, once.
      if (error instanceof QrPayNonceMovedError && !rerun) {
        void handlePay({ acknowledged, rerun: true });
        return;
      }
      // Broadcast, then the wait for its receipt failed: the transfer may well
      // land. The status screen follows the payment, and the transfer is
      // found from its user operation there and by the reconciler. Never
      // offered again here.
      if (broadcast) {
        setModal(SEND_MODAL.OPEN_QR_PAY_STATUS);
        return;
      }
      // Otherwise it can't be told whether the coins left, and a second press
      // could send it twice: Pay stays off, and the sheet points to Activity.
      if (!nothingSent) setUnconfirmedSend();
      void showFailureSheet(error, {
        action: 'qr_pay',
        title: nothingSent ? 'Payment not sent' : undefined,
        details: {
          amount,
          token: coin,
          network: CHAIN_NAMES[source.chainId],
        },
        onRetry: nothingSent ? again() : undefined,
      });
    }
  };

  const addFunds = () => {
    setModal(SEND_MODAL.CLOSE);
    setTimeout(
      () => useDepositStore.getState().setModal(DEPOSIT_MODAL.OPEN_OPTIONS),
      DRAWER_HANDOFF_MS,
    );
  };

  if (!decode) return null;

  const busy = stage !== 'idle';
  const live = quote && secondsLeft > 0 ? quote : undefined;
  const merchant = decode.merchantName?.trim() || 'Merchant';
  const country = config?.currencies.find(entry => entry.currency === currency)?.country;
  const chainNames = (config?.chains ?? [])
    .map(entry => CHAIN_NAMES[entry.chainId] ?? `chain ${entry.chainId}`)
    .join(' and ');
  /**
   * What more is needed, in the coin and on the network that lack least: adding
   * it to any other would not be enough. With nothing held, any one coin will do.
   */
  const shortfallCopy = ({
    closest,
    shortfallWei,
  }: {
    closest?: QrPaySource;
    shortfallWei: bigint;
  }) => {
    const amount = formatUnits(shortfallWei, USDC_DECIMALS);
    if (!closest) return `You need ${formatCoin(amount, coin)} more`;
    const network = CHAIN_NAMES[closest.chainId] ?? 'that network';
    return `You need ${formatCoin(amount, closest.symbol)} more on ${network}`;
  };
  /**
   * What the user holds when no one coin on one chain covers the amount, and
   * why it isn't enough when the total would be.
   */
  const shortBalanceCopy = (totalWei: bigint): string => {
    const balance = `Your balance is ${formatCoin(formatUnits(totalWei, USDC_DECIMALS), joinCoins(heldCoins(sources)))}`;
    if (totalWei === 0n || sources.length < 2) return `${balance}.`;
    const chainCount = config?.chains.length ?? 0;
    const coinCount = new Set(sources.map(entry => entry.symbol)).size;
    const spread = chainCount > 1 ? ` across ${chainNames}` : '';
    const rule =
      chainCount > 1 && coinCount > 1
        ? 'A payment is sent in one coin from one network.'
        : chainCount > 1
          ? 'A payment is sent from one network.'
          : 'A payment is sent in one coin.';
    return `${balance}${spread}. ${rule}`;
  };

  const rows = [
    decode.bankName ? { label: 'Bank', value: decode.bankName } : null,
    { label: 'Network', value: <RailLabel currency={currency} rail={decode.rail} /> },
    source
      ? {
          label: 'From',
          value: `${source.symbol} on ${CHAIN_NAMES[source.chainId] ?? 'chain'}`,
        }
      : null,
    quote ? { label: 'Rate', value: formatQrPayRate(quote, currency, coin) } : null,
    quote?.totalFee != null
      ? { label: 'Fees', value: `${formatLocalAmount(quote.totalFee, currency)} (included)` }
      : null,
    quote ? { label: 'Total', value: formatCoin(quote.usdcAmount, coin) } : null,
  ].filter(row => row !== null);

  const canPay =
    !busy && !unconfirmedSend && !!live && pick.status === 'covered' && note?.tone !== 'problem';

  return (
    <View className="gap-6">
      <MerchantCard
        merchantName={decode.merchantName}
        currency={currency}
        rail={decode.rail}
        country={country}
      />

      <View className="items-center gap-1 py-1">
        <Text className="text-sm text-white/50">You pay {merchant}</Text>
        <Text className="text-4xl font-semibold">
          {formatLocalAmount(quote?.localAmount ?? localAmount, currency)}
        </Text>
        <Text className="text-sm text-white/70">
          {quote ? `${formatCoin(quote.usdcAmount, coin)} from your wallet` : 'Getting the price…'}
        </Text>
      </View>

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

      <View className="flex-row items-center justify-center gap-2" aria-live="polite">
        {stage === 'pricing' ? (
          <ActivityIndicator size="small" color="rgba(255,255,255,0.7)" />
        ) : (
          <Clock size={14} color="rgba(255,255,255,0.7)" />
        )}
        <Text className="text-sm text-white/70">
          {stage === 'pricing'
            ? 'Updating the price…'
            : live
              ? `Price held for ${formatCountdown(secondsLeft)}`
              : 'Price expired'}
        </Text>
      </View>

      {pick.status === 'short' && quote ? (
        <View className="gap-3 rounded-2xl bg-warning/10 p-4">
          <View className="gap-1">
            <Text className="text-base font-semibold text-warning">{shortfallCopy(pick)}</Text>
            <Text className="text-sm text-white/70">{shortBalanceCopy(pick.totalWei)}</Text>
          </View>
          <Button variant="secondary" className="h-11 rounded-xl" onPress={addFunds}>
            <Text className="text-base font-semibold">Add funds</Text>
          </Button>
        </View>
      ) : null}

      {unconfirmedSend ? (
        <View className="gap-2 rounded-2xl bg-red-500/10 p-4">
          <Text className="text-sm text-red-300">
            We can’t tell yet whether this payment went out. Check Activity before you pay again.
          </Text>
        </View>
      ) : note ? (
        <View
          className={cn(
            'gap-2 rounded-2xl p-4',
            note.tone === 'problem' ? 'bg-red-500/10' : 'bg-white/5',
          )}
        >
          <Text
            className={cn('text-sm', note.tone === 'problem' ? 'text-red-300' : 'text-white/80')}
          >
            {typeof note.message === 'function' ? note.message(coin) : note.message}
          </Text>
          {note.action === 'scan' ? (
            <Button variant="ghost" onPress={scanAgain}>
              <Text className="font-semibold">Scan again</Text>
            </Button>
          ) : null}
          {note.action === 'refresh' ? (
            <Button variant="ghost" onPress={() => void refreshQuote('manual')}>
              <Text className="font-semibold">Try again</Text>
            </Button>
          ) : null}
        </View>
      ) : null}

      <View className="flex-row items-start gap-2 px-1">
        <Info size={16} color="rgba(255,255,255,0.5)" />
        <Text className="flex-1 text-xs text-white/50">
          Your {coin} goes to our payment partner, who pays {merchant} in {currency}. If the
          merchant’s bank declines it, we return your {coin}.
        </Text>
      </View>

      <Button
        variant="brand"
        className="h-12 rounded-xl"
        size="lg"
        onPress={() => handlePay()}
        disabled={!canPay}
      >
        <View className="flex-row items-center gap-2">
          {busy ? (
            <ActivityIndicator size="small" color="black" />
          ) : (
            <Key size={18} color="black" />
          )}
          <Text className="text-base font-bold text-black">
            {stage === 'opening'
              ? 'Preparing…'
              : stage === 'sending'
                ? 'Paying…'
                : stage === 'pricing'
                  ? 'Updating price…'
                  : `Pay ${formatLocalAmount(quote?.localAmount ?? localAmount, currency)}`}
          </Text>
        </View>
      </Button>

      {totpModal}
    </View>
  );
};

const ReviewRow = ({
  label,
  value,
  last,
}: {
  label: string;
  value: React.ReactNode;
  last?: boolean;
}) => (
  <View
    className={cn(
      'flex-row items-center justify-between gap-4 p-5',
      last ? '' : 'border-b border-foreground/10',
    )}
  >
    <Text className="text-base text-muted-foreground">{label}</Text>
    {typeof value === 'string' ? (
      <Text className="flex-1 text-right text-base font-semibold" numberOfLines={1}>
        {value}
      </Text>
    ) : (
      value
    )}
  </View>
);

export default QrPayReview;
