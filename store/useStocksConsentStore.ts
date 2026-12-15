import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import mmkvStorage from '@/lib/mmvkStorage';

interface StocksConsentState {
  /** Safe address (lowercase) → the terms version it accepted. */
  accepted: Record<string, string>;
  markAccepted: (safeAddress: string, termsVersion: string) => void;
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
    }),
    {
      name: STOCKS_CONSENT_STORAGE_KEY,
      storage: createJSONStorage(() => mmkvStorage(STOCKS_CONSENT_STORAGE_KEY)),
    },
  ),
);
