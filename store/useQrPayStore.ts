import { create } from 'zustand';

import type { QRMerchantPayment } from '@/lib/qr/types';
import type { QrPayDecodeResult, QrPayPayment, QrPayQuote } from '@/lib/types';

/** Where Scan to Pay was opened from, for analytics. */
export type QrPayEntry = 'tile' | 'recipient_scan';

/**
 * Scan to Pay state for the Send drawer. Not persisted: a decode and its
 * quotes live minutes on the server, and a payment's instructions belong to
 * the one attempt they were opened for. The one thing that must outlive the
 * app — a transfer sent but not yet reported — is kept apart, in
 * usePendingQrPayFundingStore.
 */
interface QrPayState {
  entry: QrPayEntry;
  /**
   * A code read by the Send recipient scanner, waiting for the KYC gate to
   * let the user in; the scan step decodes it instead of opening the camera.
   */
  pendingCode: QRMerchantPayment | null;
  /** The KYC screens were entered from Scan to Pay, so a ready user returns to the scanner. */
  kycActive: boolean;
  decode: QrPayDecodeResult | null;
  /** What the merchant receives, as typed (static codes) or as the code fixes it (dynamic). */
  localAmount: string;
  /** The quote on Review: the price the user agrees to. */
  quote: QrPayQuote | null;
  /**
   * One per payment attempt: made when Pay is pressed, reused by every retry
   * of that press so the server opens one payment, and dropped when the quote
   * changes — a new price is a new payment.
   */
  idempotencyKey?: string;
  /** The chain chosen for this attempt's payment. */
  chainId?: number;
  /** The coin chosen for this attempt's payment, "USDC" or "USDT". */
  tokenSymbol?: string;
  payment: QrPayPayment | null;
  /** The on-chain hash of the payment's transfer, once it has a receipt. */
  fundingTxHash?: string;
  /**
   * A send failed in a way that doesn't say whether the coins left. Pay stays
   * off for this code until it is scanned again or the drawer is closed: a
   * second press could send the money twice. A new price or amount doesn't
   * clear it.
   */
  unconfirmedSend: boolean;
  setEntry: (entry: QrPayEntry) => void;
  setPendingCode: (code: QRMerchantPayment | null) => void;
  setKycActive: (active: boolean) => void;
  /** A new code: everything priced or opened for the last one is dropped. */
  setDecode: (decode: QrPayDecodeResult) => void;
  setLocalAmount: (amount: string) => void;
  setQuote: (quote: QrPayQuote | null) => void;
  setAttempt: (attempt: { idempotencyKey: string; chainId: number; tokenSymbol: string }) => void;
  setPayment: (payment: QrPayPayment | null) => void;
  setFundingTxHash: (hash: string) => void;
  setUnconfirmedSend: () => void;
  /**
   * Back to the camera for another code, keeping where the flow started and
   * that the KYC screens lead back to it.
   */
  restart: () => void;
  reset: () => void;
}

const ATTEMPT = {
  quote: null,
  idempotencyKey: undefined,
  chainId: undefined,
  tokenSymbol: undefined,
  payment: null,
  fundingTxHash: undefined,
};

const INITIAL = {
  entry: 'tile' as QrPayEntry,
  pendingCode: null,
  kycActive: false,
  decode: null,
  localAmount: '',
  unconfirmedSend: false,
  ...ATTEMPT,
};

export const useQrPayStore = create<QrPayState>()(set => ({
  ...INITIAL,
  setEntry: entry => set({ entry }),
  setPendingCode: pendingCode => set({ pendingCode }),
  setKycActive: kycActive => set({ kycActive }),
  setDecode: decode =>
    set({ decode, localAmount: decode.fixedAmount ?? '', unconfirmedSend: false, ...ATTEMPT }),
  setLocalAmount: localAmount =>
    set(state => (state.localAmount === localAmount ? {} : { localAmount, ...ATTEMPT })),
  // A different price is a different payment: the key and anything opened
  // under it belong to the old one.
  setQuote: quote =>
    set(state =>
      state.quote?.quoteId === quote?.quoteId
        ? { quote }
        : {
            quote,
            idempotencyKey: undefined,
            chainId: undefined,
            tokenSymbol: undefined,
            payment: null,
          },
    ),
  setAttempt: ({ idempotencyKey, chainId, tokenSymbol }) =>
    set({ idempotencyKey, chainId, tokenSymbol }),
  setPayment: payment => set({ payment }),
  setFundingTxHash: fundingTxHash => set({ fundingTxHash }),
  setUnconfirmedSend: () => set({ unconfirmedSend: true }),
  restart: () => set(state => ({ ...INITIAL, entry: state.entry, kycActive: state.kycActive })),
  reset: () => set(INITIAL),
}));

/** Whether closing the drawer would throw away something the user typed. */
export const hasUnsavedQrPayData = (): boolean => {
  const state = useQrPayStore.getState();
  // Once the transfer is out there is nothing left to lose by closing.
  if (state.fundingTxHash) return false;
  return Boolean(state.decode && !state.decode.fixedAmount && state.localAmount);
};
