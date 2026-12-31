import React, { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useShallow } from 'zustand/react/shallow';

import MoveToBaseForm from '@/components/Card/CardAssets/MoveToBaseForm';
import ExchangeDisclaimer from '@/components/Compliance/ExchangeDisclaimer';
import GeoRestrictionNotice from '@/components/Compliance/GeoRestrictionNotice';
import NeedHelp from '@/components/NeedHelp';
import ResponsiveModal from '@/components/ResponsiveModal';
import BuyFuseScreen from '@/components/Swap/BuyFuseScreen';
import SwapFlow, { SWAP_FLOW_STATES } from '@/components/Swap/flow/SwapFlow';
import LifiSwapButton from '@/components/Swap/lifi/LifiSwapButton';
import LifiSwapPair from '@/components/Swap/lifi/LifiSwapPair';
import LifiSwapParams from '@/components/Swap/lifi/LifiSwapParams';
import LifiSwapStatusView from '@/components/Swap/lifi/LifiSwapStatusView';
import LifiSwapStatusWatcher from '@/components/Swap/lifi/LifiSwapStatusWatcher';
import SwapButton from '@/components/Swap/SwapButton';
import SwapPair from '@/components/Swap/SwapPair';
import SwapParams from '@/components/Swap/SwapParams';
import TransactionStatus from '@/components/TransactionStatus';
import { SWAP_MODAL } from '@/constants/modals';
import { path } from '@/constants/path';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { LifiSwapInfoProvider } from '@/hooks/swap/useLifiSwapInfo';
import { useNewSwapFlow } from '@/hooks/swap/useNewSwapFlow';
import useGeoCompliance from '@/hooks/useGeoCompliance';
import { track } from '@/lib/analytics';
import getTokenIcon from '@/lib/getTokenIcon';
import { useLifiSwapStore } from '@/store/lifiSwapStore';
import { DerivedSwapInfoProvider, useIsLifiSwap, useSwapState } from '@/store/swapStore';
import { useComplianceStore } from '@/store/useComplianceStore';

/**
 * Global swap modal provider that renders a single ResponsiveModal instance.
 * This prevents multiple overlays from stacking when multiple SwapModal
 * components are mounted across different screens.
 *
 * Add this component once at the app root level.
 * Use SwapTrigger or setModal() from useSwapState to open the modal.
 */
const SwapModalProvider = () => {
  const router = useRouter();
  const { isSwapAvailable } = useGeoCompliance();

  const { hasAcceptedSwapDisclaimer, acceptDisclaimer } = useComplianceStore(
    useShallow(state => ({
      hasAcceptedSwapDisclaimer: state.hasAcceptedDisclaimer('swap'),
      acceptDisclaimer: state.acceptDisclaimer,
    })),
  );

  const {
    currentModal,
    previousModal,
    transaction,
    buyFuseTier,
    buyFuseUpgrade,
    setModal,
    resetForm,
  } = useSwapState(
    useShallow(state => ({
      currentModal: state.currentModal ?? SWAP_MODAL.CLOSE,
      previousModal: state.previousModal ?? SWAP_MODAL.CLOSE,
      transaction: state.transaction,
      buyFuseTier: state.buyFuseTier,
      buyFuseUpgrade: state.buyFuseUpgrade,
      setModal: state.actions.setModal,
      resetForm: state.actions.resetForm,
    })),
  );

  const isLifiSwap = useIsLifiSwap();
  const liveNewSwapFlow = useNewSwapFlow();
  const isTransactionStatus = currentModal.name === SWAP_MODAL.OPEN_TRANSACTION_STATUS.name;
  const isLifiStatus = currentModal.name === SWAP_MODAL.OPEN_LIFI_STATUS.name;
  const isBuyFuse = currentModal.name === SWAP_MODAL.OPEN_BUY_FUSE.name;
  const isMoveToBase = currentModal.name === SWAP_MODAL.OPEN_MOVE_TO_BASE.name;
  const isCardMoveStatus = useLifiSwapStore(
    state =>
      isLifiStatus &&
      !!state.activeClientTxId &&
      state.swaps[state.activeClientTxId]?.purpose === 'card_assets',
  );
  const [isConfirmingMove, setIsConfirmingMove] = useState(false);
  const isClose = currentModal.name === SWAP_MODAL.CLOSE.name;
  // Which form a swap uses is settled when the modal opens and kept until it
  // closes, so a whitelist answer arriving mid-swap doesn't replace the form
  // (and its guard against a second submission) under the user.
  const [openedOnNewFlow, setOpenedOnNewFlow] = useState<boolean | null>(null);
  if (isClose ? openedOnNewFlow !== null : openedOnNewFlow === null) {
    setOpenedOnNewFlow(isClose ? null : liveNewSwapFlow);
  }
  const newSwapFlow = openedOnNewFlow ?? liveNewSwapFlow;
  const isNewFlow = newSwapFlow && SWAP_FLOW_STATES.includes(currentModal.name);
  const isFlowSubScreen =
    isNewFlow &&
    [SWAP_MODAL.OPEN_PAY_PICKER.name, SWAP_MODAL.OPEN_GET_PICKER.name].includes(currentModal.name);
  const isFlowOutcome =
    currentModal.name === SWAP_MODAL.OPEN_SWAPPED.name ||
    currentModal.name === SWAP_MODAL.OPEN_ON_ITS_WAY.name;
  // The form, pickers and review share one frame, even while the list is loading.
  const usePickerLayout =
    isNewFlow && !isFlowOutcome && isSwapAvailable && hasAcceptedSwapDisclaimer;
  const isBuyFuseContent = isBuyFuse && isSwapAvailable && hasAcceptedSwapDisclaimer;
  const isMoveToBaseContent = isMoveToBase && isSwapAvailable && hasAcceptedSwapDisclaimer;
  const scrollViewRef = useRef<ScrollView>(null);

  const handleOpenChange = useCallback(
    (value: boolean) => {
      if (value) {
        // Every button opens the form through `openSwap`, which records where
        // from; only the modal's own (unused) trigger lands here.
        track(TRACKING_EVENTS.SWAP_MODAL_VIEWED, {
          entry_point: 'unknown',
          previous_modal: previousModal.name,
        });
        setModal(SWAP_MODAL.OPEN_FORM);
      } else {
        if (isMoveToBase && isConfirmingMove) return;
        if (isFlowSubScreen) {
          setModal(SWAP_MODAL.OPEN_FORM);
          return;
        }
        // Leaving a finished swap isn't abandoning one; it also clears the
        // amount the outcome screens kept on screen.
        if (isFlowOutcome) {
          resetForm();
        } else {
          track(TRACKING_EVENTS.SWAP_MODAL_ABANDONED, {
            last_modal: currentModal?.name,
            previous_modal: previousModal.name,
          });
        }
        setModal(SWAP_MODAL.CLOSE);
      }
    },
    [
      setModal,
      resetForm,
      currentModal,
      previousModal,
      isFlowOutcome,
      isFlowSubScreen,
      isMoveToBase,
      isConfirmingMove,
    ],
  );

  const closeMove = useCallback(() => handleOpenChange(false), [handleOpenChange]);

  const handleTransactionStatusPress = useCallback(() => {
    setModal(SWAP_MODAL.CLOSE);
    if (!isCardMoveStatus) router.push(path.ACTIVITY);
  }, [router, setModal, isCardMoveStatus]);

  const title = useMemo(() => {
    if (isTransactionStatus || isLifiStatus || isFlowOutcome) return undefined;
    if (isNewFlow) {
      if (currentModal.name === SWAP_MODAL.OPEN_PAY_PICKER.name) return 'You pay';
      if (currentModal.name === SWAP_MODAL.OPEN_GET_PICKER.name) return 'You get';
    }
    if (isMoveToBase) return 'Move ETH to Base';
    return isBuyFuse ? 'Buy FUSE' : 'Swap';
  }, [
    isBuyFuse,
    isTransactionStatus,
    isLifiStatus,
    isFlowOutcome,
    isNewFlow,
    isMoveToBase,
    currentModal.name,
  ]);

  const screenKey = useMemo(() => {
    // Confirm swap is a sheet over the form, which stays put underneath it.
    if (isNewFlow) {
      const screen =
        currentModal.name === SWAP_MODAL.OPEN_REVIEW.name
          ? SWAP_MODAL.OPEN_FORM.name
          : currentModal.name;
      return `swap-flow-${screen}`;
    }
    if (isTransactionStatus) return 'transaction-status';
    if (isLifiStatus) return 'lifi-status';
    if (isMoveToBase) return 'move-to-base';
    if (isBuyFuse) return 'buy-fuse';
    return isLifiSwap ? 'swap-form-lifi' : 'swap-form';
  }, [
    isBuyFuse,
    isTransactionStatus,
    isLifiStatus,
    isLifiSwap,
    isNewFlow,
    isMoveToBase,
    currentModal.name,
  ]);

  useLayoutEffect(() => {
    if (usePickerLayout) scrollViewRef.current?.scrollTo({ y: 0, animated: false });
  }, [screenKey, usePickerLayout]);

  const handleAcceptSwapDisclaimer = useCallback(() => {
    acceptDisclaimer('swap');
  }, [acceptDisclaimer]);

  const content = useMemo(() => {
    if (!isSwapAvailable) {
      return <GeoRestrictionNotice feature="swap" />;
    }

    if (!hasAcceptedSwapDisclaimer) {
      return <ExchangeDisclaimer feature="swap" onAccept={handleAcceptSwapDisclaimer} />;
    }

    if (isBuyFuse) {
      return (
        <DerivedSwapInfoProvider>
          <BuyFuseScreen requestedTier={buyFuseTier} upgradeContext={buyFuseUpgrade} />
        </DerivedSwapInfoProvider>
      );
    }

    if (isTransactionStatus) {
      return (
        <TransactionStatus
          amount={transaction.amount ?? 0}
          address={transaction.address}
          onPress={handleTransactionStatusPress}
          title="Transaction completed"
          description="Your transaction has been successfully processed and confirmed."
          status="Completed"
          token={transaction.inputCurrencySymbol ?? 'Token'}
          icon={getTokenIcon({
            tokenSymbol: transaction.inputCurrencySymbol,
            size: 24,
          })}
        />
      );
    }

    if (isLifiStatus) {
      return <LifiSwapStatusView onDone={handleTransactionStatusPress} />;
    }

    if (isMoveToBase) {
      return (
        <LifiSwapInfoProvider>
          <MoveToBaseForm
            isConfirming={isConfirmingMove}
            onConfirmingChange={setIsConfirmingMove}
            onClose={closeMove}
          />
        </LifiSwapInfoProvider>
      );
    }

    if (isNewFlow) return <SwapFlow name={currentModal.name} />;

    // Fuse to Fuse is quoted and routed on Algebra; a pair that touches any
    // other chain goes through LI.FI.
    if (isLifiSwap) {
      return (
        <LifiSwapInfoProvider>
          <View className="flex flex-col gap-4 md:gap-6">
            <LifiSwapPair />
            <LifiSwapParams />
            <View className="mt-2">
              <LifiSwapButton />
            </View>
            <View className="items-center pt-2">
              <NeedHelp />
            </View>
          </View>
        </LifiSwapInfoProvider>
      );
    }

    return (
      <DerivedSwapInfoProvider>
        <View className="flex flex-col gap-4 md:gap-6">
          <SwapPair />
          <SwapParams />
          <View className="mt-2">
            <SwapButton />
          </View>
          <View className="items-center pt-2">
            <NeedHelp />
          </View>
        </View>
      </DerivedSwapInfoProvider>
    );
  }, [
    isLifiStatus,
    isMoveToBase,
    isConfirmingMove,
    closeMove,
    isNewFlow,
    currentModal.name,
    isLifiSwap,
    isSwapAvailable,
    hasAcceptedSwapDisclaimer,
    handleAcceptSwapDisclaimer,
    isBuyFuse,
    buyFuseTier,
    buyFuseUpgrade,
    isTransactionStatus,
    transaction,
    handleTransactionStatusPress,
  ]);

  return (
    <>
      <LifiSwapStatusWatcher />
      <ResponsiveModal
        currentModal={currentModal}
        previousModal={previousModal}
        isOpen={!isClose}
        onOpenChange={handleOpenChange}
        trigger={null}
        title={title}
        mobilePresentation={isMoveToBase || isCardMoveStatus ? 'drawer' : undefined}
        hideHeader={isMoveToBaseContent}
        contentClassName={
          isMoveToBase || isCardMoveStatus
            ? `max-h-[94vh] rounded-t-[40px] bg-[#1C1C1C] md:max-w-[480px] md:px-6 md:pt-6${isMoveToBaseContent ? ' h-[680px]' : ''}`
            : undefined
        }
        titleClassName="items-center w-full"
        titleTextClassName={
          usePickerLayout ? 'text-[24px] leading-[34px] native:text-[24px]' : undefined
        }
        containerClassName={usePickerLayout ? 'w-full max-w-md gap-4' : 'w-full max-w-md'}
        showBackButton={isBuyFuse || isFlowSubScreen}
        showCloseButton={!isFlowSubScreen}
        compactControls={usePickerLayout}
        onBackPress={
          isBuyFuse
            ? () => handleOpenChange(false)
            : isFlowSubScreen
              ? () => setModal(SWAP_MODAL.OPEN_FORM)
              : undefined
        }
        // Keep the header, scroll view and query providers mounted across picker steps.
        contentKey={usePickerLayout ? 'swap-flow' : screenKey}
        shouldAnimate={usePickerLayout ? false : undefined}
        fillViewportHeight={usePickerLayout || isMoveToBaseContent}
        wideScreenHeight={usePickerLayout ? 640 : undefined}
        scrollViewRef={usePickerLayout ? scrollViewRef : undefined}
        disableScroll={isBuyFuseContent || isMoveToBaseContent}
      >
        {content}
      </ResponsiveModal>
    </>
  );
};

export default SwapModalProvider;
