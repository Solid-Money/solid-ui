import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import mmkvStorage from '@/lib/mmvkStorage';

/**
 * A Scan to Pay transfer that has been sent but that the backend hasn't
 * accepted yet.
 *
 * The backend only pays a merchant once it is told the transfer's hash, and an
 * unreported payment expires with the user's USDC sitting in the collection
 * wallet. The app can be closed, or a request lost, anywhere between sending
 * and reporting, so this record is written the moment the user operation is
 * broadcast, gets the transfer's hash once it lands, and is what lets the next
 * launch (or the next foreground) finish the job.
 *
 * It goes only when the backend has the hash, or refuses it for good — never
 * on age alone while it holds a hash: that hash may be the only copy. A record
 * with no hash goes once the user operation is known to have sent nothing.
 */
export interface PendingQrPayFunding {
  paymentId: string;
  /** The user operation sending the USDC, known as soon as it is broadcast. */
  userOpHash?: string;
  /** The transfer's on-chain hash, once the user operation has landed. */
  txHash?: string;
  /** Whose payment it is: only that account's session can report it. */
  userId: string;
  chainId: number;
  /** ms since epoch. */
  sentAt: number;
}

/**
 * A user operation the bundler still has no receipt for after this was
 * dropped: it never sent anything, and its record goes. Base and Fuse make a
 * block every few seconds; half an hour without one is not a slow transfer.
 */
export const PENDING_QR_PAY_USER_OP_TTL_MS = 30 * 60 * 1000;

interface PendingQrPayFundingState {
  /** By paymentId. */
  fundings: Record<string, PendingQrPayFunding>;
  remember: (funding: PendingQrPayFunding) => void;
  forget: (paymentId: string) => void;
}

const STORAGE_KEY = 'pending-qr-pay-funding-storage';

export const usePendingQrPayFundingStore = create<PendingQrPayFundingState>()(
  persist(
    set => ({
      fundings: {},
      remember: funding =>
        set(state => ({ fundings: { ...state.fundings, [funding.paymentId]: funding } })),
      forget: paymentId =>
        set(state => {
          if (!state.fundings[paymentId]) return {};
          const { [paymentId]: _gone, ...rest } = state.fundings;
          return { fundings: rest };
        }),
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => mmkvStorage(STORAGE_KEY)),
      partialize: state => ({ fundings: state.fundings }),
    },
  ),
);
