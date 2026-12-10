import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import mmkvStorage from '@/lib/mmvkStorage';

/**
 * A Scan to Pay transfer that has landed on chain but that the backend hasn't
 * accepted yet.
 *
 * The backend only pays a merchant once it is told the transfer's hash, and an
 * unreported payment expires with the user's USDC sitting in the collection
 * wallet. The report is one request after the receipt, but the app can be
 * closed, or the request lost, in between. This record is written the moment
 * the hash is known, before the report, and is what lets the next launch (or
 * the next foreground) finish it. It goes once the backend has the hash, or
 * refuses it for good.
 */
export interface PendingQrPayFunding {
  paymentId: string;
  txHash: string;
  /** Whose payment it is: only that account's session can report it. */
  userId: string;
  chainId: number;
  /** ms since epoch. */
  sentAt: number;
}

/** After this the record is dropped: support has it by then from the Activity row. */
export const PENDING_QR_PAY_FUNDING_TTL_MS = 7 * 24 * 60 * 60 * 1000;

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
