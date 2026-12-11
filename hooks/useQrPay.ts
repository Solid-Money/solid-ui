import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { getUsdcAddress } from '@/constants/bridge';
import { SEND_MODAL } from '@/constants/modals';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { useBuyCryptoEntry } from '@/hooks/useBuyCryptoEntry';
import { useCashoutKycNavigate } from '@/hooks/useCashout';
import { useWalletTokens } from '@/hooks/useWalletTokens';
import { track } from '@/lib/analytics';
import {
  createQrPayment,
  decodeQrPayCode,
  getQrPayConfig,
  getQrPayment,
  getQrPayQuote,
} from '@/lib/api';
import { ChainBalance, isQuotableLocalAmount, isTerminalQrPayPhase } from '@/lib/qrPay';
import { selectedQrPayUserId, settleQrPayFunding } from '@/lib/qrPayFunding';
import { TransfiError } from '@/lib/transfiErrors';
import { withRefreshToken } from '@/lib/utils';
import { usePendingQrPayFundingStore } from '@/store/usePendingQrPayFundingStore';
import { QrPayEntry, useQrPayStore } from '@/store/useQrPayStore';
import { useSendStore } from '@/store/useSendStore';

import type { DepositModal, QrPayPayment } from '@/lib/types';

export {
  isQrPayNonceCurrent,
  QrPayNonceMovedError,
  reportQrPayFunding,
  settleQrPayFunding,
  startQrPayFunding,
} from '@/lib/qrPayFunding';

export const QR_PAY_CONFIG_KEY = 'qrPayConfig';
export const QR_PAY_QUOTE_KEY = 'qrPayQuote';
export const QR_PAY_PAYMENT_KEY = 'qrPayPayment';

/** How often a payment is asked about while it is still moving. */
const POLL_MS = 5000;
/** A refund is sent by hand for now; no need to ask every five seconds. */
const REFUNDING_POLL_MS = 15000;
/** How often an unreported transfer is reported again while the app is open. */
const RECONCILE_INTERVAL_MS = 20000;

/** A 4xx is the server's verdict; retrying it only delays the screen that explains it. */
const retryUnlessRefused = (failureCount: number, error: unknown) =>
  failureCount < 1 && !(error instanceof TransfiError && error.status >= 400 && error.status < 500);

/** Shared by the hook and by code that needs the config before it can go on. */
export const qrPayConfigQuery = {
  queryKey: [QR_PAY_CONFIG_KEY],
  queryFn: () => withRefreshToken(() => getQrPayConfig()),
  staleTime: 5 * 60 * 1000,
  retry: retryUnlessRefused,
};

export function useQrPayConfig(enabled = true) {
  return useQuery({ ...qrPayConfigQuery, enabled });
}

export function useDecodeQrPayCode() {
  return useMutation({
    mutationFn: ({ qrCode, currency }: { qrCode: string; currency?: string }) =>
      withRefreshToken(() => decodeQrPayCode(qrCode, currency)),
  });
}

/** The quote query, shared by the live price on Amount and the fresh one fetched for Review. */
export const qrPayQuoteQuery = (decodeId: string | undefined, localAmount: string) => ({
  queryKey: [QR_PAY_QUOTE_KEY, decodeId, localAmount],
  queryFn: ({ signal }: { signal?: AbortSignal }) =>
    withRefreshToken(() => getQrPayQuote(decodeId as string, localAmount, signal)),
  retry: retryUnlessRefused,
});

/**
 * The live price for a (debounced) local amount. Each quote is held for under
 * a minute, so one is never trusted past its `expiresAt`; callers compare
 * `localAmount` before showing it, as the previous one stays while the next
 * loads.
 */
export function useQrPayQuote(decodeId: string | undefined, localAmount: string, enabled = true) {
  return useQuery({
    ...qrPayQuoteQuery(decodeId, localAmount),
    enabled: enabled && Boolean(decodeId) && isQuotableLocalAmount(localAmount),
    placeholderData: keepPreviousData,
    staleTime: 20 * 1000,
    refetchInterval: 45 * 1000,
  });
}

export function useCreateQrPayment() {
  return useMutation({
    mutationFn: ({
      quoteId,
      chainId,
      idempotencyKey,
    }: {
      quoteId: string;
      chainId: number;
      idempotencyKey: string;
    }) => withRefreshToken(() => createQrPayment({ quoteId, chainId }, idempotencyKey)),
  });
}

/** Poll a payment until it is paid, refunded or expired. */
export function useQrPayment(paymentId?: string) {
  return useQuery({
    queryKey: [QR_PAY_PAYMENT_KEY, paymentId],
    queryFn: () => withRefreshToken(() => getQrPayment(paymentId as string)),
    enabled: Boolean(paymentId),
    refetchInterval: query => {
      const phase = query.state.data?.phase;
      if (isTerminalQrPayPhase(phase)) return false;
      return phase === 'refunding' ? REFUNDING_POLL_MS : POLL_MS;
    },
    meta: { errorToast: false },
  });
}

/** Put a payment the backend just returned where the status screen reads it, so its polling picks up from there. */
export const useApplyQrPayment = () => {
  const queryClient = useQueryClient();
  return useCallback(
    (payment: QrPayPayment) =>
      queryClient.setQueryData([QR_PAY_PAYMENT_KEY, payment.paymentId], payment),
    [queryClient],
  );
};

/**
 * Finish every transfer this account sent but never got the backend to
 * accept — its hash looked up if the app lost it, then reported: on launch, on
 * every return to the foreground, and on an interval while any are left.
 * Mounted once, for the signed-in account; does nothing when nothing is
 * pending, which is almost always.
 *
 * A run stops at an account switch: each request goes out under the selected
 * account's session, so what is left waits for its owner's next session.
 *
 * A payment it finds paid is kept as settled until shown — the user was last
 * told its outcome wasn't known — so the next payment's checks show it before
 * anything else is sent.
 */
export const useQrPayFundingReconciler = (userId: string | undefined) => {
  const applyPayment = useApplyQrPayment();
  const hasPending = usePendingQrPayFundingStore(state =>
    userId ? Object.values(state.fundings).some(funding => funding.userId === userId) : false,
  );

  useEffect(() => {
    if (!userId || !hasPending) return;
    let running = false;
    let stopped = false;

    const run = async () => {
      if (running) return;
      running = true;
      try {
        const { fundings } = usePendingQrPayFundingStore.getState();
        for (const funding of Object.values(fundings)) {
          if (stopped || selectedQrPayUserId() !== userId) break;
          if (funding.userId !== userId) continue;
          try {
            const payment = await settleQrPayFunding(funding);
            if (payment) applyPayment(payment);
          } catch {
            // Kept or dropped by the report; the next run tries again.
          }
        }
      } finally {
        running = false;
      }
    };

    void run();
    const interval = setInterval(() => {
      if (AppState.currentState === 'active') void run();
    }, RECONCILE_INTERVAL_MS);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void run();
    });
    return () => {
      stopped = true;
      clearInterval(interval);
      subscription.remove();
    };
  }, [applyPayment, userId, hasPending]);
};

/** The USDC on one of the chains a payment can leave from. */
export interface QrPayChainUsdc extends ChainBalance {
  tokenAddress?: `0x${string}`;
}

/**
 * The user's USDC on each chain Scan to Pay collects on, in the server's
 * order of preference. `balanceWei` is undefined while balances load.
 */
export const useQrPayUsdc = (chainIds: number[] | undefined): QrPayChainUsdc[] => {
  const { tokens, isLoading } = useWalletTokens();

  // Two chains at most: cheap enough to work out on every render.
  return (chainIds ?? []).map(chainId => {
    let tokenAddress: `0x${string}` | undefined;
    try {
      tokenAddress = getUsdcAddress(chainId) as `0x${string}`;
    } catch {
      return { chainId, balanceWei: 0n };
    }
    if (isLoading && !tokens.length) return { chainId, tokenAddress };
    const token = tokens.find(
      t => t.chainId === chainId && t.contractAddress.toLowerCase() === tokenAddress?.toLowerCase(),
    );
    return { chainId, tokenAddress, balanceWei: BigInt(token?.balance || '0') };
  });
};

/**
 * Start Scan to Pay: the same KYC gate as cash-out and buy crypto, before the
 * camera opens, so an unverified user never scans a code they can't pay. A
 * ready user goes straight to the scanner; anyone else sees TransFi's KYC
 * screens in the drawer, which bring them back to the scanner once approved.
 */
export const useQrPayEntry = () => {
  const navigate = useCashoutKycNavigate();
  // The status check takes a moment. If the screen that started it closes
  // meanwhile, its answer leads nowhere: it must not reopen the drawer, or
  // take Scan to Pay a code the user walked away from.
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const isLive = useCallback(() => live.current, []);
  const navigateIfLive = useCallback(
    (modal: DepositModal) => {
      if (live.current) navigate(modal);
    },
    [navigate],
  );
  // Asked after the status check and after the country lookup, so neither a
  // drawer step nor the verification screen opens for a screen that closed.
  const { handleBuyCryptoPress, isChecking } = useBuyCryptoEntry(
    navigateIfLive,
    'transfi_cashout',
    isLive,
  );

  const startQrPay = useCallback(
    async (entry: QrPayEntry) => {
      live.current = true;
      const store = useQrPayStore.getState();
      store.setEntry(entry);
      store.setKycActive(true);
      track(TRACKING_EVENTS.QR_PAY_STARTED, { entry });
      await handleBuyCryptoPress();
    },
    [handleBuyCryptoPress],
  );

  /** The user left before the check came back: its answer is dropped. */
  const cancelQrPay = useCallback(() => {
    live.current = false;
  }, []);

  return { startQrPay, cancelQrPay, isChecking };
};

/** Back to the camera for another code. */
export const useQrPayScanAgain = () => {
  const setModal = useSendStore(state => state.setModal);
  return useCallback(() => {
    useQrPayStore.getState().restart();
    setModal(SEND_MODAL.OPEN_QR_PAY_SCAN);
  }, [setModal]);
};
