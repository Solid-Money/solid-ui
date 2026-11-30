import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import mmkvStorage from '@/lib/mmvkStorage';

/** A turn-on batch about to be, or already, sent: its EntryPoint nonce and when it was recorded. */
export interface InFlightBatch {
  nonce: string;
  recordedAt: number;
}

interface StocksConsentState {
  /** Safe address (lowercase) → the terms version it accepted. */
  accepted: Record<string, string>;
  markAccepted: (safeAddress: string, termsVersion: string) => void;
  /**
   * Safe address (lowercase) → the EntryPoint nonce of a turn-on batch the bundler accepted but
   * whose outcome never came back. While its nonce is unused it can still land, so no second
   * batch is sent.
   */
  inFlight: Record<string, InFlightBatch>;
  setInFlight: (safeAddress: string, batch: InFlightBatch) => void;
  /** Clears only the record for `nonce`: a newer batch's record is left alone. */
  clearInFlight: (safeAddress: string, nonce: string) => void;
}

const STOCKS_CONSENT_STORAGE_KEY = 'stocks-consent-storage';

/**
 * Which Safes have accepted the Stocks terms on this device, and which version.
 *
 * Only for a Safe with no v2 card account to move: for those the chain has nothing to read back
 * except the `acceptTerms` event. A card that has to move is always read from the chain, so
 * losing this store costs at most the consent screen again, never a skipped move. The durable
 * record is the event the passkey signed.
 */
export const useStocksConsentStore = create<StocksConsentState>()(
  persist(
    set => ({
      accepted: {},
      markAccepted: (safeAddress: string, termsVersion: string) =>
        set(state => ({
          accepted: { ...state.accepted, [safeAddress.toLowerCase()]: termsVersion },
        })),
      inFlight: {},
      setInFlight: (safeAddress: string, batch: InFlightBatch) =>
        set(state => ({ inFlight: { ...state.inFlight, [safeAddress.toLowerCase()]: batch } })),
      clearInFlight: (safeAddress: string, nonce: string) =>
        set(state => {
          const key = safeAddress.toLowerCase();
          if (state.inFlight[key]?.nonce !== nonce) return state;
          const inFlight = { ...state.inFlight };
          delete inFlight[key];
          return { inFlight };
        }),
    }),
    {
      name: STOCKS_CONSENT_STORAGE_KEY,
      storage: createJSONStorage(() => mmkvStorage(STOCKS_CONSENT_STORAGE_KEY)),
    },
  ),
);
