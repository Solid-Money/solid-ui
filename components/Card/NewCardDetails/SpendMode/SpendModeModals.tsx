import { useCallback, useEffect, useState } from 'react';
import { BackHandler, Platform } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useIsFocused } from '@react-navigation/native';

import SpendModeHelpModal from '@/components/Card/NewCardDetails/SpendMode/SpendModeHelpModal';
import SpendModeSheet from '@/components/Card/NewCardDetails/SpendMode/SpendModeSheet';
import WirexCardFundModal from '@/components/Card/WirexCardFundModal';
import { CREDIT_SOURCE_SPEND_MODE } from '@/constants/path';
import { useCardDetails } from '@/hooks/useCardDetails';
import { useCardProvider } from '@/hooks/useCardProvider';
import { useCustomer } from '@/hooks/useCustomer';
import { CardStatus } from '@/lib/types';
import {
  canAddFundsToCard,
  canDepositToCard,
  isCustomerFundsRestricted,
} from '@/lib/utils/cardHelpers';
import { useCardPaneStore } from '@/store/useCardPaneStore';
import { useSpendModeHelpStore } from '@/store/useSpendModeHelpStore';
import { useUserStore } from '@/store/useUserStore';

import type { CardAssetsMode } from '@/components/Card/CardAssets/cardAssetLists';
import type { SpendModeFigures } from '@/components/Card/NewCardDetails/SpendMode/useSpendModeFigures';

/** Shared selector and its follow-up flows, presented above Home or card details. */
const SpendModeModals = ({
  figures,
}: {
  figures: Pick<SpendModeFigures, 'mode' | 'canChangeMode'>;
}) => {
  const isOpen = useCardPaneStore(state => state.isSpendModeOpen);
  const isFocused = useIsFocused();
  const openSpendMode = useCardPaneStore(state => state.openSpendMode);
  const closeSpendMode = useCardPaneStore(state => state.closeSpendMode);
  const previewToRestore = useCardPaneStore(state => state.spendModePreview);
  const setPreviewToRestore = useCardPaneStore(state => state.setSpendModePreview);
  const selectedUserId = useUserStore(state => state.users.find(user => user.selected)?.userId);
  const hasShownHelp = useSpendModeHelpStore(
    state => !selectedUserId || Boolean(state.shownByUserId[selectedUserId]),
  );
  const markHelpShown = useSpendModeHelpStore(state => state.markShown);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isFundOpen, setIsFundOpen] = useState(false);
  const { data: cardDetails } = useCardDetails();
  const { data: customer } = useCustomer();
  const { provider } = useCardProvider();
  const canAddFunds =
    canAddFundsToCard({
      isCardFrozen: cardDetails?.status === CardStatus.FROZEN,
      isCustomerRestricted: isCustomerFundsRestricted(customer?.status),
      provider,
    }) && !canDepositToCard(provider);

  useEffect(() => {
    if (!isOpen || !figures.canChangeMode) {
      setIsHelpOpen(false);
      if (isOpen) closeSpendMode();
      return;
    }
    // Introduce the selector once per account/device; the help button stays available.
    if (selectedUserId && !hasShownHelp) {
      markHelpShown(selectedUserId);
      setIsHelpOpen(true);
    }
  }, [isOpen, figures.canChangeMode, selectedUserId, hasShownHelp, markHelpShown, closeSpendMode]);

  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'android' || !isOpen) return;
      // The selector owns Back while its Home screen is focused.
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        closeSpendMode();
        return true;
      });
      return () => subscription.remove();
    }, [isOpen, closeSpendMode]),
  );

  const onOpenChange = useCallback(
    (open: boolean) => (open ? openSpendMode() : closeSpendMode()),
    [openSpendMode, closeSpendMode],
  );
  const openFunds = useCallback(() => {
    // Close the selector first so finishing the funding flow returns to its origin.
    closeSpendMode();
    setIsFundOpen(true);
  }, [closeSpendMode]);
  const openCreditDetails = useCallback(() => {
    setPreviewToRestore('credit');
    router.push({ pathname: '/card/credit', params: { source: CREDIT_SOURCE_SPEND_MODE } });
  }, [setPreviewToRestore]);

  const openCardAssets = useCallback(
    (mode: CardAssetsMode) => {
      setPreviewToRestore(mode);
      router.push({ pathname: '/card/assets', params: { mode } });
    },
    [setPreviewToRestore],
  );

  return (
    <>
      <SpendModeSheet
        isOpen={isOpen && figures.canChangeMode}
        isSuspended={!isFocused}
        onOpenChange={onOpenChange}
        activeMode={figures.mode}
        initialMode={previewToRestore ?? figures.mode}
        onHelpPress={() => setIsHelpOpen(true)}
        onViewCreditDetails={openCreditDetails}
        onAddFunds={canAddFunds ? openFunds : undefined}
        onViewCardAssets={openCardAssets}
      />
      <SpendModeHelpModal
        isOpen={isOpen && isFocused && isHelpOpen}
        onClose={() => setIsHelpOpen(false)}
      />
      <WirexCardFundModal isOpen={isFundOpen} onOpenChange={setIsFundOpen} />
    </>
  );
};

export default SpendModeModals;
