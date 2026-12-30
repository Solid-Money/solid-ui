import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { path } from '@/constants/path';
import { USER } from '@/lib/config';
import mmkvStorage from '@/lib/mmvkStorage';

export type SignupStep = 'email' | 'otp' | 'username' | 'passkey' | 'creating' | 'complete';

interface SignupFlowState {
  // Current step in the signup flow
  step: SignupStep;

  // User input data
  email: string;
  username: string;
  marketingConsent: boolean;
  referralCode: string;
  /** Begun from an AI API key, at `/ai-api-3/account`, which it goes back to. */
  fromAiKey: boolean;

  // OTP verification data
  otpId: string;
  /**
   * What the code for `otpId` gets encrypted to before it is sent. Absent for
   * the App Store reviewer account and from a backend that predates encrypted
   * codes, where the code goes as typed.
   */
  otpEncryptionTargetBundle?: string;
  verificationToken: string;

  // Passkey data (from WebAuthn creation before account creation)
  challenge: string;
  attestation: any;
  credentialId: string;

  // Error handling
  error: string | null;
  isLoading: boolean;

  // Rate limiting
  rateLimitError: string | null;
  lastOtpSentAt: number | null;

  // Hydration tracking to prevent race conditions
  _hasHydrated: boolean;
}

interface SignupFlowActions {
  // Step navigation
  setStep: (step: SignupStep) => void;
  goBack: () => void;

  // Data setters
  setEmail: (email: string) => void;
  setUsername: (username: string) => void;
  setMarketingConsent: (consent: boolean) => void;
  setReferralCode: (code: string) => void;
  setFromAiKey: (fromAiKey: boolean) => void;
  /** A new code: its id and what it gets encrypted to, always replaced together. */
  setOtpId: (otpId: string, otpEncryptionTargetBundle?: string) => void;
  setVerificationToken: (token: string) => void;
  setPasskeyData: (data: { challenge: string; attestation: any; credentialId: string }) => void;

  // Error handling
  setError: (error: string | null) => void;
  setIsLoading: (isLoading: boolean) => void;
  setRateLimitError: (error: string | null) => void;
  setLastOtpSentAt: (timestamp: number | null) => void;

  // Hydration tracking
  setHasHydrated: (state: boolean) => void;

  // Reset the entire flow
  reset: () => void;
}

const initialState: SignupFlowState = {
  step: 'email',
  email: '',
  username: '',
  marketingConsent: false,
  referralCode: '',
  fromAiKey: false,
  otpId: '',
  otpEncryptionTargetBundle: undefined,
  verificationToken: '',
  challenge: '',
  attestation: null,
  credentialId: '',
  error: null,
  isLoading: false,
  rateLimitError: null,
  lastOtpSentAt: null,
  _hasHydrated: false,
};

export const useSignupFlowStore = create<SignupFlowState & SignupFlowActions>()(
  persist(
    set => ({
      ...initialState,

      setHasHydrated: (state: boolean) => set({ _hasHydrated: state }),

      setStep: step => set({ step, error: null }),

      goBack: () =>
        set(state => {
          const stepOrder: SignupStep[] = [
            'email',
            'otp',
            'username',
            'passkey',
            'creating',
            'complete',
          ];
          const currentIndex = stepOrder.indexOf(state.step);
          if (currentIndex > 0) {
            return { step: stepOrder[currentIndex - 1], error: null };
          }
          return state;
        }),

      setEmail: email => set({ email }),
      setUsername: username => set({ username }),
      setMarketingConsent: marketingConsent => set({ marketingConsent }),
      setReferralCode: referralCode => set({ referralCode }),
      setFromAiKey: fromAiKey => set({ fromAiKey }),
      setOtpId: (otpId, otpEncryptionTargetBundle) => set({ otpId, otpEncryptionTargetBundle }),
      setVerificationToken: verificationToken => set({ verificationToken }),
      setPasskeyData: ({ challenge, attestation, credentialId }) =>
        set({ challenge, attestation, credentialId }),

      setError: error => set({ error }),
      setIsLoading: isLoading => set({ isLoading }),
      setRateLimitError: rateLimitError => set({ rateLimitError }),
      setLastOtpSentAt: lastOtpSentAt => set({ lastOtpSentAt }),

      reset: () =>
        set(state => ({
          ...initialState,
          _hasHydrated: true,
          // Preserve referralCode captured at root level (attribution hook)
          // This prevents accidental loss during flow resets
          referralCode: state.referralCode || initialState.referralCode,
        })),
    }),
    {
      name: `${USER.storageKey}_signup_flow`,
      storage: createJSONStorage(() => mmkvStorage(`${USER.storageKey}_signup_flow`)),
      // Only persist certain fields to allow resuming if app closes during signup
      partialize: state => ({
        email: state.email,
        // Persisted so the handle survives an app restart between the username
        // step and account creation, rather than sending the user back to
        // choose again.
        username: state.username,
        marketingConsent: state.marketingConsent,
        referralCode: state.referralCode,
        fromAiKey: state.fromAiKey,
        otpId: state.otpId,
        // Kept with the id so a code typed after an app restart can still be
        // encrypted. A signed public key: nothing secret is stored.
        otpEncryptionTargetBundle: state.otpEncryptionTargetBundle,
        step: state.step,
        lastOtpSentAt: state.lastOtpSentAt,
      }),
      onRehydrateStorage: () => state => {
        state?.setHasHydrated(true);
      },
    },
  ),
);

/**
 * Where to begin again when a step has lost what came before it: the verified
 * email isn't stored, so a reload does that.
 */
export const signupStart = () =>
  useSignupFlowStore.getState().fromAiKey ? path.AI_KEY_ACCOUNT : path.SIGNUP_EMAIL;
