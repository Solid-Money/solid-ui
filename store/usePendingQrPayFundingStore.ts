import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import mmkvStorage from '@/lib/mmvkStorage';

import type { QrPayPayment } from '@/lib/types';

/**
 * A Scan to Pay transfer that has been sent but that the backend hasn't
 * accepted yet.
 *
 * The backend only pays a merchant once it is told the transfer's hash, and an
 * unreported payment expires with the user's USDC sitting in the collection
 * wallet. The app can be closed, or a request lost, anywhere between sending
 * and reporting, so this record is written right before the transfer can
 * reach the bundler (with the nonce it is sent with), gets its user operation
 * once the bundler accepts it and the transfer's hash once it lands, and is
 * what lets the next launch (or the next foreground) finish the job. While it
 * may have gone out unidentified, it also holds back the next payment.
 *
 * It goes only when the backend has the hash, or refuses it for good — never
 * on age: a hash may be the only copy, and a user operation can land for as
 * long as its nonce is unused. A record with no hash goes once its operation
 * is known to have sent nothing: nothing reached the bundler, it reverted, or
 * its nonce was used by another.
 */
export interface PendingQrPayFunding {
  paymentId: string;
  /**
   * The user operation sending the USDC, once the bundler accepts it. Absent
   * when its answer never came back: then the nonce alone traces it.
   */
  userOpHash?: string;
  /** The Safe that sent it. */
  sender?: string;
  /** The EntryPoint nonce it was sent with, as a decimal string. */
  nonce?: string;
  /** A block from before it was sent: where to look for it on the chain. */
  block?: string;
  /** The transfer's on-chain hash, once the user operation has landed. */
  txHash?: string;
  /**
   * Set when `txHash` is only the transaction that used this record's nonce,
   * found with no user operation to match it to: this transfer's until the
   * backend says otherwise, but never proof that it isn't another record's.
   */
  candidate?: boolean;
  /** Whose payment it is: only that account's session can report it. */
  userId: string;
  chainId: number;
  /** ms since epoch. */
  sentAt: number;
}

/**
 * How long a user operation with no receipt is left to the bundler before its
 * nonce is read off the chain to settle it — and then how often that is done
 * again while the nonce stays unused.
 */
export const PENDING_QR_PAY_NONCE_CHECK_MS = 2 * 60 * 1000;

/**
 * A payment the backend took a pending transfer as funding for, settled away
 * from the screen that sent it (the reconciler, the next payment's checks),
 * kept until it has been shown: the user was last told its outcome wasn't
 * known, and must hear it went through before paying again.
 */
export interface SettledQrPayFunding {
  paymentId: string;
  userId: string;
  chainId: number;
  sender?: string;
  payment: QrPayPayment;
  /** ms since epoch. */
  settledAt: number;
}

/** How long a settled payment waits to be shown; past this, Activity says it. */
export const SETTLED_QR_PAY_FUNDING_TTL_MS = 7 * 24 * 60 * 60 * 1000;

interface PendingQrPayFundingState {
  /** By paymentId. */
  fundings: Record<string, PendingQrPayFunding>;
  /** By paymentId. */
  settled: Record<string, SettledQrPayFunding>;
  remember: (funding: PendingQrPayFunding) => void;
  forget: (paymentId: string) => void;
  /**
   * Keep a payment as settled and drop its pending record, in one update:
   * both are persisted together, so an app stopped in between still finds one
   * of them — never neither, which would let the next payment go out without
   * this one being shown.
   */
  recordSettled: (settled: SettledQrPayFunding) => void;
  /** Once shown. */
  dismissSettled: (paymentId: string) => void;
}

const STORAGE_KEY = 'pending-qr-pay-funding-storage';

export const usePendingQrPayFundingStore = create<PendingQrPayFundingState>()(
  persist(
    set => ({
      fundings: {},
      settled: {},
      remember: funding =>
        set(state => ({ fundings: { ...state.fundings, [funding.paymentId]: funding } })),
      forget: paymentId =>
        set(state => {
          if (!state.fundings[paymentId]) return {};
          const { [paymentId]: _gone, ...rest } = state.fundings;
          return { fundings: rest };
        }),
      recordSettled: settled =>
        set(state => {
          const { [settled.paymentId]: _reported, ...fundings } = state.fundings;
          return {
            fundings,
            settled: Object.fromEntries(
              [...Object.values(state.settled), settled]
                .filter(
                  entry => settled.settledAt - entry.settledAt < SETTLED_QR_PAY_FUNDING_TTL_MS,
                )
                .map(entry => [entry.paymentId, entry]),
            ),
          };
        }),
      dismissSettled: paymentId =>
        set(state => {
          if (!state.settled[paymentId]) return {};
          const { [paymentId]: _gone, ...rest } = state.settled;
          return { settled: rest };
        }),
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => mmkvStorage(STORAGE_KEY)),
      partialize: state => ({ fundings: state.fundings, settled: state.settled }),
    },
  ),
);
