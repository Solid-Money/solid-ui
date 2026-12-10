import { useCallback, useState } from 'react';

import {
  BuyCryptoNavigate,
  TransfiKycFlow,
} from '@/components/BuyCrypto/Transfi/BuyCryptoNavigation';
import { DEPOSIT_MODAL } from '@/constants/modals';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { useBuyCryptoKycRoute } from '@/hooks/useBuyCryptoKycRoute';
import { track } from '@/lib/analytics';
import { getTransfiStatus } from '@/lib/api';
import { EXPO_PUBLIC_TRANSFI_SKIP_KYC } from '@/lib/config';
import { unsupportedCountryError } from '@/lib/transfiErrors';
import { withRefreshToken } from '@/lib/utils';
import { useDepositStore } from '@/store/useDepositStore';
import { useTransfiStore } from '@/store/useTransfiStore';

/**
 * Entry handler for the "Buy crypto" (TransFi) deposit option. Resolves the
 * user's gating status and routes to the right first step:
 *  - ready     → amount/quote screen
 *  - can_share → KYC consent (forward the existing verification to TransFi)
 *  - pending   → KYC pending
 *  - rejected  → KYC pending (renders the rejection state)
 *  - needs_kyc → identity flow (kycFlow = 'transfi'), then returns here
 *
 * Users who already verified with either provider never reach needs_kyc — the
 * backend reports can_share for a Sumsub applicant and for an approved Didit
 * session alike. Only genuinely unverified users are routed to a provider.
 *
 * Either of those can carry `unsupportedCountry`: TransFi doesn't serve the
 * country the profile would be opened under. Then the user is told so here,
 * before agreeing to a share or verifying, both of which could only be refused.
 */
export const useBuyCryptoEntry = (
  navigateOverride?: BuyCryptoNavigate,
  kycFlow?: TransfiKycFlow,
  /**
   * Whether the screen that pressed is still there. Asked once the status
   * check returns, and by the verification route: an answer that comes back
   * after it closed leads nowhere.
   */
  isActive?: () => boolean,
) => {
  const globalNavigate = useDepositStore(state => state.setModal);
  const setModal = navigateOverride ?? globalNavigate;
  const routeToKyc = useBuyCryptoKycRoute(setModal, kycFlow, isActive);
  const setError = useTransfiStore(state => state.setError);
  const [isChecking, setIsChecking] = useState(false);

  const handleBuyCryptoPress = useCallback(async () => {
    if (isChecking) return;
    // Cash-out runs the same gate; it is not a deposit method being chosen.
    if (kycFlow !== 'transfi_cashout') {
      track(TRACKING_EVENTS.DEPOSIT_METHOD_SELECTED, { deposit_method: 'buy_crypto' });
    }

    // Sandbox override: skip the status check and the KYC flow entirely.
    if (EXPO_PUBLIC_TRANSFI_SKIP_KYC) {
      setModal(DEPOSIT_MODAL.OPEN_BUY_CRYPTO_AMOUNT);
      return;
    }

    setIsChecking(true);
    try {
      const status = await withRefreshToken(() => getTransfiStatus());
      if (isActive && !isActive()) return;
      if (status?.unsupportedCountry) {
        setError(unsupportedCountryError(status.unsupportedCountry, kycFlow === 'transfi_cashout'));
        setModal(DEPOSIT_MODAL.OPEN_BUY_CRYPTO_ERROR);
        return;
      }
      switch (status?.status) {
        case 'ready':
          setModal(DEPOSIT_MODAL.OPEN_BUY_CRYPTO_AMOUNT);
          break;
        case 'can_share':
          setModal(DEPOSIT_MODAL.OPEN_BUY_CRYPTO_KYC_CONSENT);
          break;
        case 'pending':
        case 'rejected':
          setModal(DEPOSIT_MODAL.OPEN_BUY_CRYPTO_KYC_PENDING);
          break;
        case 'needs_kyc':
        default:
          await routeToKyc(status?.kycProvider);
          break;
      }
    } catch (err) {
      // Surface the failure (missing route / auth / network) instead of
      // silently sending the user to KYC, then fall back to the identity flow.
      console.error('TransFi status check failed:', err);
      if (isActive && !isActive()) return;
      await routeToKyc();
    } finally {
      setIsChecking(false);
    }
  }, [isActive, isChecking, kycFlow, routeToKyc, setError, setModal]);

  return { handleBuyCryptoPress, isChecking };
};

export default useBuyCryptoEntry;
