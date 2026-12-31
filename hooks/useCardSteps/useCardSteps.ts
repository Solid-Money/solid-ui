import { useCallback, useEffect, useMemo } from 'react';
import Toast from 'react-native-toast-message';
import { useRouter } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useShallow } from 'zustand/react/shallow';

import { path, wirexCountrySelectionPath } from '@/constants/path';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { useBalances } from '@/hooks/useBalances';
import { CARD_STATUS_QUERY_KEY } from '@/hooks/useCardStatus';
import { useCustomer, useKycLinkFromBridge } from '@/hooks/useCustomer';
import { useOpenDepositFlow } from '@/hooks/useOpenDepositFlow';
import { useProspectiveCardIssuer } from '@/hooks/useProspectiveCardIssuer';
import { track } from '@/lib/analytics';
import { resumeRainKycForward } from '@/lib/api';
import { EXPO_PUBLIC_CARD_ISSUER } from '@/lib/config';
import { isSafeServerMessage, showErrorToast } from '@/lib/errors';
import { resolveKycProvider } from '@/lib/kycProviderRouting';
import { redirectToRainVerification } from '@/lib/rainVerification';
import { CardProvider, CardStatusResponse, KycProvider, KycStatus } from '@/lib/types';
import {
  canReplaceClosedCard,
  dormantClosureMessage,
  hasMetSavingsDeposit,
  requiresCardDeposit,
  withRefreshToken,
} from '@/lib/utils';
import { blocksCardActivation } from '@/lib/utils/cardActivationRetry';
import { useCountryStore } from '@/store/useCountryStore';
import { useDepositStore } from '@/store/useDepositStore';
import { useKycStore } from '@/store/useKycStore';
import { openSupportDrawer } from '@/store/useSupportDrawerStore';

// Import helpers
import { computeKycStatus, computeUiKycStatus, useProcessingWindow } from './kycStatusHelpers';
import { resolveRainKycAction } from './rainKycAction';
import { openCardSavingsDeposit } from './savingsDepositEntry';
import { buildCardSteps, useCardActivation, useStepNavigation } from './stepHelpers';

// Re-export types
export type { Step } from './types';

/**
 * Hook that manages the card activation flow steps
 * Now uses cards endorsement status as the source of truth for step display
 */
export function useCardSteps(
  initialKycStatus?: KycStatus,
  cardStatusResponse?: CardStatusResponse | null,
) {
  const router = useRouter();
  const {
    kycLinkId,
    processingUntil,
    setProcessingUntil,
    clearProcessingUntil,
    setKycFlow,
    setKycProvider,
  } = useKycStore(
    useShallow(state => ({
      kycLinkId: state.kycLinkId,
      processingUntil: state.processingUntil,
      setProcessingUntil: state.setProcessingUntil,
      clearProcessingUntil: state.clearProcessingUntil,
      setKycFlow: state.setKycFlow,
      setKycProvider: state.setKycProvider,
    })),
  );
  // Consider Rain when the API returns rainApplicationStatus (provider may be
  // omitted). An external verification link is Rain-only too, so treat it as
  // the same evidence: if the response carries a resubmission link, the Rain
  // step handler must be wired even when the status field is missing —
  // otherwise the step falls back to restarting Didit and the link is
  // unreachable.
  const cardIssuer =
    cardStatusResponse?.rainApplicationStatus != null ||
    cardStatusResponse?.applicationExternalVerificationLink != null
      ? CardProvider.RAIN
      : (cardStatusResponse?.provider ?? EXPO_PUBLIC_CARD_ISSUER ?? null);

  // Get customer data with cards endorsement
  const { data: customer } = useCustomer();
  const cardsEndorsement = useMemo(
    () => customer?.endorsements?.find(e => e.name === 'cards'),
    [customer?.endorsements],
  );

  // Get KYC link status (still needed for redirect flow)
  const { data: kycLink } = useKycLinkFromBridge(kycLinkId || undefined);

  // Compute KYC status (for processing window logic)
  const kycStatus = useMemo(
    () => computeKycStatus(kycLink?.kyc_status, initialKycStatus),
    [kycLink?.kyc_status, initialKycStatus],
  );

  // Manage processing window
  useProcessingWindow(
    initialKycStatus,
    kycStatus,
    processingUntil,
    setProcessingUntil,
    clearProcessingUntil,
    kycLink,
  );

  // Compute UI KYC status with processing window override (for tracking)
  const uiKycStatus = useMemo(
    () => computeUiKycStatus(processingUntil, kycLink?.kyc_status as KycStatus, kycStatus),
    [processingUntil, kycLink?.kyc_status, kycStatus],
  );

  // Card activation state and handlers
  const { cardActivated, activatingCard, syncCardActivationState, pushCardDetails, pushCardReady } =
    useCardActivation(router);

  // Opens the deposit-to-savings (soUSD) flow used by the minimum-deposit
  // steps. The global DepositModalProvider is mounted app-wide, so this works
  // from the card activation screen without mounting a modal locally.
  //
  // See openCardSavingsDeposit: this is the savings direct-deposit flow (token →
  // network → per-session address, polled for the transfer), replacing the
  // legacy static-Safe-address route.
  const openDepositFlow = useOpenDepositFlow();
  const openSavingsDepositModal = useCallback(
    () => openCardSavingsDeposit(useDepositStore.getState(), openDepositFlow),
    [openDepositFlow],
  );

  // Whether to show the minimum-deposit steps at all.
  //
  // `/cards/status.depositRequired` is the answer — it comes from the same
  // server-side rule that enforces the gate. It only exists once a card customer
  // does, though, and the screen has to decide before that; so for that window
  // we ask the routing endpoint which issuer would serve this user. Deliberately
  // NOT decided from the client's country: on this side that is an IP guess, and
  // deciding a money gate on one is how the previous gate ended up optional
  // behind a VPN.
  const { issuer: prospectiveIssuer } = useProspectiveCardIssuer({
    enabled: cardStatusResponse?.depositRequired == null,
  });
  const depositRequired = requiresCardDeposit({
    depositRequired: cardStatusResponse?.depositRequired,
    issuer: cardStatusResponse?.provider ?? prospectiveIssuer,
  });

  // The minimum-deposit step completes from the savings (soUSD) balance, not
  // card collateral — the card doesn't exist yet when the deposit happens. The
  // bar comes from the backend so it can move without an app release.
  const { totalSoUSD } = useBalances();
  const savingsDepositMet = hasMetSavingsDeposit(
    totalSoUSD,
    cardStatusResponse?.minimumDepositUsd ?? undefined,
  );

  /**
   * Submits an application that was parked because the applicant stopped
   * holding their deposit — the "hold" step's action.
   *
   * The balance shown here is a client-side read and is only what decides
   * whether the button is offered. The server re-reads the position on-chain as
   * it submits, so a stale or optimistic local balance cannot get an unfunded
   * application through; it can only produce the `deposit_required` answer
   * handled below.
   */
  const queryClient = useQueryClient();
  const { mutate: runSubmitPendingApplication, isPending: isSubmittingPendingApplication } =
    useMutation({
      mutationFn: () => withRefreshToken(() => resumeRainKycForward()),
      onSuccess: result => {
        track(TRACKING_EVENTS.CARD_KYC_FLOW_TRIGGERED, {
          action: 'deposit_hold_resume',
          resumeStatus: result?.status,
          balanceUsd: result?.balanceUsd,
        });

        if (result?.status === 'deposit_required') {
          Toast.show({
            type: 'error',
            text1: 'Deposit not received yet',
            text2: isSafeServerMessage(result.reason)
              ? result.reason
              : `Keep at least $${result.minimumUsd} in savings, then try again.`,
            props: { badgeText: '' },
          });
        } else if (result?.status === 'failed' || result?.status === 'not_ready') {
          Toast.show({
            type: 'error',
            text1: 'Could not submit your application',
            text2: isSafeServerMessage(result.reason)
              ? result.reason
              : 'Try again shortly, or contact support.',
            props: { badgeText: '' },
          });
        }

        // Refetch either way: a successful submit clears the step, and a refusal
        // may still have moved the balance the server reported.
        void queryClient.invalidateQueries({ queryKey: [CARD_STATUS_QUERY_KEY] });
      },
      onError: error => {
        void showErrorToast(error, {
          action: 'kyc',
          title: 'Couldn’t submit your application',
        });
      },
    });
  // Wrapped so the step's press event isn't handed to `mutate` as its variables.
  const submitPendingApplication = useCallback(
    () => runSubmitPendingApplication(),
    [runSubmitPendingApplication],
  );

  // A closed card its holder can replace: the activate step stays open and
  // orders the new card, rather than reading as already done.
  const replacingClosedCard = canReplaceClosedCard(cardStatusResponse);
  // Why it was closed, when Solid closed it for going unused.
  const closedCardMessage = dormantClosureMessage(cardStatusResponse);

  // Sync card activation state with server
  useEffect(() => {
    syncCardActivationState(cardStatusResponse?.status, replacingClosedCard);
  }, [cardStatusResponse?.status, replacingClosedCard, syncCardActivationState]);

  // Handle the KYC flow initiation
  const handleProceedToKyc = useCallback(async () => {
    track(TRACKING_EVENTS.CARD_KYC_FLOW_TRIGGERED, {
      action: 'start',
      kycStatus: uiKycStatus,
      kycLinkId,
      hasProcessingWindow: Boolean(processingUntil),
      endorsementStatus: cardsEndorsement?.status,
      cardIssuer,
    });

    // EVERY card applicant routes here. The backend is authoritative for which
    // jurisdiction gets Sumsub (Wirex) and which gets Didit (Rain), and Wirex
    // wins the markets both issuers serve. Defaulting to Didit — and staying
    // there if the call fails — keeps the widely-available flow as the safe
    // fallback.
    //
    // This used to be the `cardIssuer !== BRIDGE` branch, with a bridge.xyz
    // fall-through behind it that ran a Persona inquiry. Both are retired: the
    // backend refuses a card KYC link on bridge.xyz and answers with the issuer
    // and identity provider the user's country routes to instead, so reaching
    // that fall-through could only produce "An error occurred while creating the
    // KYC link". It was already unreachable — `/cards/status` names `bridge` for
    // nobody, and `useCardProvider` maps a Bridge card to null rather than to
    // the issuer — so removing it changes nothing for any real user and leaves
    // one path through this action.
    //
    // The country is resolved inside `resolveKycProvider`, not read from this
    // closure: entry points run the country gate and then call this action in
    // the same tick, so a country captured at render time is still the pre-gate
    // one and a Wirex user would be sent to Didit on their first press.
    setKycFlow('card');
    const { kycProvider, countryCode } = await resolveKycProvider();
    setKycProvider(kycProvider);
    track(TRACKING_EVENTS.CARD_KYC_FLOW_TRIGGERED, {
      action: 'route',
      kycProvider,
      countryCode,
    });

    /**
     * No country at all — neither stored nor detectable. `resolveKycProvider`
     * answers Didit here because Didit is available everywhere, and that
     * fallback is how users in markets Wirex wins (Thailand, Brazil, the US)
     * ended up on Rain permanently: the Didit session creates a card customer
     * that defaults to Rain, and nothing ever rewrites it.
     *
     * Ask instead of guessing. This is the same screen the declared-country
     * check below sends to; it is split out only so the event says why.
     */
    if (!countryCode) {
      track(TRACKING_EVENTS.CARD_KYC_FLOW_TRIGGERED, {
        action: 'country_selection_required',
        kycProvider,
        reason: 'country_unresolved',
      });
      router.push(path.CARD_COUNTRY_SELECTION as any);
      return;
    }

    if (kycProvider === KycProvider.SUMSUB) {
      /**
       * A verification that has already been submitted must not be restarted.
       * Sumsub GREEN hands off to Wirex, which then adjudicates, so an
       * UNDER_REVIEW user is mid-hand-off — and if that forward stalled (a
       * Wirex outage; see the admin retry endpoint) they would sit here
       * pressing a button that opens a brand new session, hit the country
       * gate on it, and be told to confirm a country to redo work they had
       * already finished.
       *
       * `kycStatus`, not `uiKycStatus`: the latter can be an optimistic
       * post-submit window, while this needs the backend's own answer — and
       * for a Wirex user there is no Bridge kycLink, so it is exactly what
       * /cards/status reported.
       */
      if (kycStatus === KycStatus.UNDER_REVIEW) {
        track(TRACKING_EVENTS.CARD_KYC_FLOW_TRIGGERED, {
          action: 'already_under_review',
          kycProvider,
        });
        router.push(path.CARD_PENDING as any);
        return;
      }
    }

    /**
     * Every card verification, Didit included, starts from a country the user
     * declared themselves. This is the entry point the home setup step uses
     * (`useHomeSetupSteps` calls this action directly rather than
     * `startCardOnboarding`), so it is reached with no gate having run at all.
     *
     * Sumsub refuses an IP guess server-side, so that branch always needed
     * this. Didit used to skip it, and the IP answer then picked the issuer:
     * a Hong Kong resident whose IP resolved to Singapore was routed to Didit,
     * which created a Rain card customer that nothing rewrites, in a Didit
     * questionnaire that does not offer Hong Kong. The backend only refuses a
     * Didit card session for a country Wirex serves, and an IP in a Rain-only
     * market gives it nothing to refuse on.
     *
     * The selection screen writes `source: 'manual'` and re-enters the flow
     * via `/card/activate?countryConfirmed=true`, so this asks once.
     */
    if (useCountryStore.getState().countryInfo?.source !== 'manual') {
      track(TRACKING_EVENTS.CARD_KYC_FLOW_TRIGGERED, {
        action: 'country_selection_required',
        kycProvider,
        countryCode,
      });
      // A Wirex applicant confirms their country as step 1 of their own onboarding.
      router.push(
        (kycProvider === KycProvider.SUMSUB
          ? wirexCountrySelectionPath()
          : path.CARD_COUNTRY_SELECTION) as any,
      );
      return;
    }

    router.push((kycProvider === KycProvider.SUMSUB ? path.SUMSUB_KYC : path.KYC) as any);
  }, [
    router,
    kycLinkId,
    kycStatus,
    uiKycStatus,
    processingUntil,
    cardsEndorsement?.status,
    cardIssuer,
    setKycFlow,
    setKycProvider,
  ]);

  // Rain: KYC step button handler (redirect, contact support, or proceed to KYC)
  const handleRainKYCPress = useCallback(() => {
    const status = cardStatusResponse?.rainApplicationStatus;
    const link = cardStatusResponse?.applicationExternalVerificationLink;
    // Rain signs the link's params, so a link without them is not openable.
    const usableLink = link?.url && Object.keys(link.params ?? {}).length > 0 ? link : null;

    const reportUnavailableLink = () => {
      Toast.show({
        type: 'error',
        text1: 'Verification link unavailable',
        text2: 'Unable to open verification. Please try again later or contact support.',
        props: { badgeText: '' },
      });
      track(TRACKING_EVENTS.CARD_KYC_FLOW_TRIGGERED, {
        action: 'verification_link_missing',
        rainApplicationStatus: status,
        kycApplicationEstablished: cardStatusResponse?.kycApplicationEstablished,
        hasLink: Boolean(link),
        hasUrl: Boolean(link?.url),
        hasParams: Boolean(link?.params && Object.keys(link.params).length > 0),
      });
    };

    const action = resolveRainKycAction({
      rainApplicationStatus: status,
      hasUsableLink: Boolean(usableLink),
      kycApplicationEstablished: cardStatusResponse?.kycApplicationEstablished,
    });

    switch (action.type) {
      case 'support':
        openSupportDrawer();
        return;
      case 'external-link':
        // resolveRainKycAction only returns this when hasUsableLink was true.
        if (usableLink) redirectToRainVerification(usableLink);
        return;
      case 'start-kyc':
        handleProceedToKyc();
        return;
      case 'link-unavailable':
        reportUnavailableLink();
        return;
      case 'none':
        return;
    }
  }, [
    cardStatusResponse?.rainApplicationStatus,
    cardStatusResponse?.applicationExternalVerificationLink,
    cardStatusResponse?.kycApplicationEstablished,
    handleProceedToKyc,
  ]);

  // Build steps based on endorsement status (Bridge) or Rain KYC status
  const steps = useMemo(
    () =>
      buildCardSteps(
        cardsEndorsement,
        customer?.rejection_reasons,
        cardActivated,
        // A failure nothing on this screen can clear gates the activate step
        // exactly like the sticky block does: pressing "Activate card" on an
        // unsupported document country or an unreadable name can only reproduce
        // the same failure, and that retry loop is what the support tickets are
        // made of. Retryable failures — an issuer outage, a blip, provisioning
        // still running — leave the button alone on purpose: there, retrying is
        // the whole point, and disabling it is how the September 2026 i2C
        // outage kept stranding applicants after the issuer had already fixed
        // it. See `blocksCardActivation` for why the code is consulted and not
        // just the `terminal` flag.
        cardStatusResponse?.activationBlocked ||
          blocksCardActivation(cardStatusResponse?.activationFailure),
        handleProceedToKyc,
        pushCardReady,
        pushCardDetails,
        {
          cardIssuer,
          rainApplicationStatus: cardStatusResponse?.rainApplicationStatus,
          kycStatus: cardStatusResponse?.kycStatus,
          kycWarnings: cardStatusResponse?.kycWarnings,
          handleRainKYCPress: cardIssuer === CardProvider.RAIN ? handleRainKYCPress : undefined,
          depositRequired,
          minimumDepositUsd: cardStatusResponse?.minimumDepositUsd,
          cardCollateralDeposited: cardStatusResponse?.cardCollateralDeposited,
          savingsDepositMet,
          openSavingsDepositModal,
          rainForwardPendingDeposit: cardStatusResponse?.rainForwardPendingDeposit,
          submitPendingApplication,
          isSubmittingPendingApplication,
          replacingClosedCard,
          closedCardMessage,
        },
      ),
    [
      cardsEndorsement,
      customer?.rejection_reasons,
      cardActivated,
      cardStatusResponse?.activationBlocked,
      cardStatusResponse?.activationFailure,
      cardStatusResponse?.rainApplicationStatus,
      cardStatusResponse?.kycStatus,
      cardStatusResponse?.kycWarnings,
      depositRequired,
      cardStatusResponse?.minimumDepositUsd,
      cardStatusResponse?.cardCollateralDeposited,
      cardStatusResponse?.rainForwardPendingDeposit,
      savingsDepositMet,
      handleProceedToKyc,
      pushCardReady,
      pushCardDetails,
      cardIssuer,
      handleRainKYCPress,
      openSavingsDepositModal,
      submitPendingApplication,
      isSubmittingPendingApplication,
      replacingClosedCard,
      closedCardMessage,
    ],
  );

  // Step navigation
  const { activeStepId, isStepButtonEnabled, canToggleStep, toggleStep } = useStepNavigation(steps);

  return {
    steps,
    activeStepId,
    isStepButtonEnabled,
    toggleStep,
    canToggleStep,
    activatingCard,
    cardsEndorsement,
    // Exposed so the failure banner can offer the same action the activate
    // step does, rather than owning a second, divergent route to issuance.
    pushCardReady,
    // The KYC step's own action, for the Wirex onboarding screens: "Start verification" and
    // "Continue verification" run exactly what the step button does — the provider routing,
    // the under-review guard and the declared-country gate.
    startKyc: handleProceedToKyc,
  };
}
