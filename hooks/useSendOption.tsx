import { useCallback, useState } from 'react';
import { Pressable, PressableProps, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useShallow } from 'zustand/react/shallow';

import AddressBook from '@/components/Send/AddressBook';
import { CashoutAmount } from '@/components/Send/Cashout/CashoutAmount';
import { CashoutBridgeStatus } from '@/components/Send/Cashout/CashoutBridgeStatus';
import { CashoutCurrencySelector } from '@/components/Send/Cashout/CashoutCurrencySelector';
import { CashoutDetailsForm } from '@/components/Send/Cashout/CashoutDetailsForm';
import { CashoutKycStep } from '@/components/Send/Cashout/CashoutKycStep';
import { CashoutMethodSelector } from '@/components/Send/Cashout/CashoutMethodSelector';
import { CashoutReview } from '@/components/Send/Cashout/CashoutReview';
import { CashoutStatus } from '@/components/Send/Cashout/CashoutStatus';
import CrossChainForm from '@/components/Send/CrossChain/CrossChainForm';
import CrossChainNetworks from '@/components/Send/CrossChain/CrossChainNetworks';
import CrossChainReview from '@/components/Send/CrossChain/CrossChainReview';
import CrossChainStatus from '@/components/Send/CrossChain/CrossChainStatus';
import { QrPayAmount } from '@/components/Send/QrPay/QrPayAmount';
import { QrPayReview } from '@/components/Send/QrPay/QrPayReview';
import QrPayScan from '@/components/Send/QrPay/QrPayScan';
import { QrPayStatus } from '@/components/Send/QrPay/QrPayStatus';
import { SendBankTransfer } from '@/components/Send/SendBankTransfer';
import SendForm from '@/components/Send/SendForm';
import SendOptions from '@/components/Send/SendOptions';
import SendQRScanner from '@/components/Send/SendQRScanner';
import SendReview from '@/components/Send/SendReview';
import SendSearch from '@/components/Send/SendSearch';
import TokenSelector from '@/components/Send/TokenSelector';
import TransactionStatus from '@/components/TransactionStatus';
import { buttonVariants } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { SEND_MODAL } from '@/constants/modals';
import { path } from '@/constants/path';
import { useDimension } from '@/hooks/useDimension';
import { useUiRefresh } from '@/hooks/useFeatureAccess';
import {
  useTransfiCashoutConfig,
  useTransfiCashoutPaymentMethods,
} from '@/hooks/useTransfiCashout';
import { getBuyCryptoTitle } from '@/lib/buyCryptoFlow';
import { skipsCashoutMethodStep } from '@/lib/cashoutMethods';
import getTokenIcon from '@/lib/getTokenIcon';
import { SendModal } from '@/lib/types';
import { hasUnsavedCashoutData, useCashoutStore } from '@/store/useCashoutStore';
import { hasUnsavedQrPayData, useQrPayStore } from '@/store/useQrPayStore';
import { hasUnsavedSendData, useSendStore } from '@/store/useSendStore';

import useResponsiveModal from './useResponsiveModal';

export interface SendOptionProps {
  buttonText?: string;
  trigger?: React.ReactNode;
  modal?: SendModal;
}

const useSendOption = ({
  buttonText = 'Send',
  trigger,
  modal = SEND_MODAL.OPEN_SEND_OPTIONS,
}: SendOptionProps = {}) => {
  const [showDiscardDialog, setShowDiscardDialog] = useState(false);
  const [isBankTransferFormOpen, setIsBankTransferFormOpen] = useState(false);
  const { isScreenMedium } = useDimension();
  const uiRefresh = useUiRefresh();

  // Use useShallow for object selection to prevent unnecessary re-renders
  const {
    currentModal,
    previousModal,
    transaction,
    selectedToken,
    isCrossChain,
    setModal,
    resetAll,
  } = useSendStore(
    useShallow(state => ({
      currentModal: state.currentModal ?? SEND_MODAL.CLOSE,
      previousModal: state.previousModal ?? SEND_MODAL.CLOSE,
      transaction: state.transaction,
      selectedToken: state.selectedToken,
      isCrossChain: state.isCrossChain,
      setModal: state.setModal,
      resetAll: state.resetAll,
    })),
  );
  const router = useRouter();
  const { triggerElement } = useResponsiveModal();

  const isSearch = currentModal.name === SEND_MODAL.OPEN_SEND_SEARCH.name;
  const isOptions = currentModal.name === SEND_MODAL.OPEN_SEND_OPTIONS.name;
  const isBankTransfer = currentModal.name === SEND_MODAL.OPEN_BANK_TRANSFER.name;
  const entryModal = useSendStore(state => state.entryModal);
  const isForm = currentModal.name === SEND_MODAL.OPEN_FORM.name;
  const isTokenSelector = currentModal.name === SEND_MODAL.OPEN_TOKEN_SELECTOR.name;
  const isReview = currentModal.name === SEND_MODAL.OPEN_REVIEW.name;
  const isTransactionStatus = currentModal.name === SEND_MODAL.OPEN_TRANSACTION_STATUS.name;
  const isAddressBook = currentModal.name === SEND_MODAL.OPEN_ADDRESS_BOOK.name;
  const isQRScanner = currentModal.name === SEND_MODAL.OPEN_QR_SCANNER.name;
  const isCrossChainNetwork = currentModal.name === SEND_MODAL.OPEN_CROSS_CHAIN_NETWORK.name;
  const isCrossChainForm = currentModal.name === SEND_MODAL.OPEN_CROSS_CHAIN_FORM.name;
  const isCrossChainReview = currentModal.name === SEND_MODAL.OPEN_CROSS_CHAIN_REVIEW.name;
  const isCrossChainStatus = currentModal.name === SEND_MODAL.OPEN_CROSS_CHAIN_STATUS.name;
  const isCrossChainStep =
    isCrossChainNetwork || isCrossChainForm || isCrossChainReview || isCrossChainStatus;
  // The token selector is shared; in the cross-chain flow it returns to the
  // cross-chain amount step.
  const isCrossChainTokenSelector = isTokenSelector && isCrossChain;
  const isClose = currentModal.name === SEND_MODAL.CLOSE.name;
  const isCashoutKyc = currentModal.name === SEND_MODAL.OPEN_CASHOUT_KYC.name;
  const isCashoutCurrency = currentModal.name === SEND_MODAL.OPEN_CASHOUT_CURRENCY.name;
  const isCashoutMethod = currentModal.name === SEND_MODAL.OPEN_CASHOUT_METHOD.name;
  const isCashoutDetails = currentModal.name === SEND_MODAL.OPEN_CASHOUT_DETAILS.name;
  const fillCashoutDetails = uiRefresh && !isScreenMedium && isCashoutDetails;
  const cashoutManagesScroll = (!isScreenMedium && isCashoutCurrency) || fillCashoutDetails;
  const isCashoutAmount = currentModal.name === SEND_MODAL.OPEN_CASHOUT_AMOUNT.name;
  const isCashoutReview = currentModal.name === SEND_MODAL.OPEN_CASHOUT_REVIEW.name;
  const isCashoutBridge = currentModal.name === SEND_MODAL.OPEN_CASHOUT_BRIDGE.name;
  const isCashoutStatus = currentModal.name === SEND_MODAL.OPEN_CASHOUT_STATUS.name;
  const isCashout =
    isCashoutKyc ||
    isCashoutCurrency ||
    isCashoutMethod ||
    isCashoutDetails ||
    isCashoutAmount ||
    isCashoutReview ||
    isCashoutBridge ||
    isCashoutStatus;
  const isQrPayScan = currentModal.name === SEND_MODAL.OPEN_QR_PAY_SCAN.name;
  const isQrPayAmount = currentModal.name === SEND_MODAL.OPEN_QR_PAY_AMOUNT.name;
  const isQrPayReview = currentModal.name === SEND_MODAL.OPEN_QR_PAY_REVIEW.name;
  const isQrPayStatus = currentModal.name === SEND_MODAL.OPEN_QR_PAY_STATUS.name;
  const isQrPay = isQrPayAmount || isQrPayReview || isQrPayStatus;
  // Either camera: both render fullscreen through their own Modal.
  const isCamera = isQRScanner || isQrPayScan;

  const resetCashout = useCashoutStore(state => state.reset);
  const resetQrPay = useQrPayStore(state => state.reset);
  const qrPayKycActive = useQrPayStore(state => state.kycActive);
  const cashoutKycModal = useCashoutStore(state => state.kycModal);
  const cashoutCurrency = useCashoutStore(state => state.currency);
  const cashoutPaymentCode = useCashoutStore(state => state.paymentCode);
  const { data: cashoutMethods } = useTransfiCashoutPaymentMethods(
    isCashoutDetails ? cashoutCurrency : undefined,
  );
  // Cached by the currency step; only read here, to know where Back goes.
  const { data: cashoutConfig } = useTransfiCashoutConfig(isCashoutDetails);
  const cashoutMethodName = cashoutMethods?.find(
    method => method.paymentCode === cashoutPaymentCode,
  )?.paymentName;

  // The drawer's reset also clears a cash-out or Scan to Pay in progress: the
  // flows share the drawer, and a half-typed IBAN must not greet the next send.
  const resetDrawer = useCallback(() => {
    resetAll();
    resetCashout();
    resetQrPay();
  }, [resetAll, resetCashout, resetQrPay]);
  const shouldAnimate = previousModal.name !== SEND_MODAL.CLOSE.name;
  const isForward = currentModal.number > previousModal.number;

  const handleTransactionStatusPress = useCallback(() => {
    const trackingId = useSendStore.getState().transaction.trackingId;
    if (trackingId && isTransactionStatus) {
      router.navigate(`/activity/${trackingId}`, { dangerouslySingular: true });
    } else {
      router.push(path.ACTIVITY);
    }
    setModal(SEND_MODAL.CLOSE);
  }, [router, setModal, isTransactionStatus]);

  const Trigger = ({ children, ...props }: PressableProps & { children?: React.ReactNode }) => {
    return (
      <Pressable
        {...props}
        className="flex-1"
        onPress={e => {
          if (props?.onPress) {
            props.onPress(e);
          } else {
            handleOpenChange(true);
          }
        }}
      >
        {triggerElement(children)}
      </Pressable>
    );
  };

  const getTrigger = useCallback(
    (props?: PressableProps) => {
      if (trigger) {
        return <Trigger {...props}>{trigger}</Trigger>;
      }

      return (
        <Trigger {...props}>
          <View
            className={buttonVariants({
              variant: 'brand',
              className: 'h-12 rounded-xl pr-6',
            })}
          >
            <Text className="text-base font-bold text-primary-foreground">{buttonText}</Text>
          </View>
        </Trigger>
      );
    },
    [trigger, buttonText],
  );

  const getContent = () => {
    if (isOptions) return <SendOptions />;
    if (isBankTransfer)
      return <SendBankTransfer onTransferOpenChange={setIsBankTransferFormOpen} />;
    if (isCashoutKyc) return <CashoutKycStep />;
    if (isCashoutCurrency) return <CashoutCurrencySelector />;
    if (isCashoutMethod) return <CashoutMethodSelector />;
    if (isCashoutDetails) return <CashoutDetailsForm fillAvailableHeight={fillCashoutDetails} />;
    if (isCashoutAmount) return <CashoutAmount />;
    if (isCashoutReview) return <CashoutReview />;
    if (isCashoutBridge) return <CashoutBridgeStatus />;
    if (isCashoutStatus) return <CashoutStatus />;
    if (isQrPayScan) return <QrPayScan />;
    if (isQrPayAmount) return <QrPayAmount />;
    if (isQrPayReview) return <QrPayReview />;
    if (isQrPayStatus) return <QrPayStatus />;
    if (isCrossChainNetwork) return <CrossChainNetworks />;
    if (isCrossChainForm) return <CrossChainForm />;
    if (isCrossChainReview) return <CrossChainReview />;
    if (isCrossChainStatus) return <CrossChainStatus />;

    if (isTransactionStatus) {
      return (
        <TransactionStatus
          amount={transaction.amount ?? 0}
          address={transaction.address}
          onPress={handleTransactionStatusPress}
          icon={getTokenIcon({
            logoUrl: selectedToken?.logoUrl,
            tokenSymbol: selectedToken?.contractTickerSymbol,
          })}
          token={selectedToken?.contractTickerSymbol || 'TOKEN'}
        />
      );
    }

    if (isReview) {
      return <SendReview />;
    }

    if (isTokenSelector) {
      return <TokenSelector />;
    }

    if (isForm) {
      return <SendForm onNext={() => setModal(SEND_MODAL.OPEN_REVIEW)} />;
    }

    if (isAddressBook) {
      return <AddressBook />;
    }

    if (isQRScanner) {
      return <SendQRScanner />;
    }

    return <SendSearch />;
  };

  const getContentKey = () => {
    if (isOptions) return 'send-options';
    if (isBankTransfer) return 'send-bank-transfer';
    if (isCashoutKyc) return `cashout-kyc-${cashoutKycModal?.name ?? 'pending'}`;
    if (isCashoutCurrency) return 'cashout-currency';
    if (isCashoutMethod) return 'cashout-method';
    if (isCashoutDetails) return 'cashout-details';
    if (isCashoutAmount) return 'cashout-amount';
    if (isCashoutReview) return 'cashout-review';
    if (isCashoutBridge) return 'cashout-bridge';
    if (isCashoutStatus) return 'cashout-status';
    if (isQrPayScan) return 'qr-pay-scan';
    if (isQrPayAmount) return 'qr-pay-amount';
    if (isQrPayReview) return 'qr-pay-review';
    if (isQrPayStatus) return 'qr-pay-status';
    if (isCrossChainNetwork) return 'cross-chain-network';
    if (isCrossChainForm) return 'cross-chain-form';
    if (isCrossChainReview) return 'cross-chain-review';
    if (isCrossChainStatus) return 'cross-chain-status';
    if (isTransactionStatus) return 'transaction-status';
    if (isReview) return 'review';
    if (isTokenSelector) return 'token-selector';
    if (isForm) return 'form';
    if (isAddressBook) return 'address-book';
    if (isQRScanner) return 'qr-scanner';
    return 'send-search';
  };

  const getTitle = () => {
    if (isBankTransfer) return 'Bank transfer';
    if (isCashoutKyc) {
      const fallback = qrPayKycActive ? 'Scan to pay' : 'Cash out';
      return cashoutKycModal ? (getBuyCryptoTitle(cashoutKycModal) ?? fallback) : 'Verifying';
    }
    if (isCashoutCurrency || isCashoutMethod) return 'Cash out';
    if (isCashoutDetails) return cashoutMethodName ?? 'Account details';
    if (isCashoutAmount) return 'Amount';
    if (isCashoutReview) return 'Review';
    if (isCashoutBridge || isCashoutStatus) return undefined;
    if (isQrPayAmount) return 'Amount';
    if (isQrPayReview) return 'Review';
    if (isQrPayScan || isQrPayStatus) return undefined;
    if (isCrossChainNetwork) return 'Receive on';
    if (isCrossChainForm) return 'Send';
    if (isCrossChainReview) return 'Review';
    if (isCrossChainStatus) return undefined;
    if (isTransactionStatus) return undefined;
    if (isReview) return 'Review';
    if (isTokenSelector) return 'Select token';
    if (isForm) return 'Send';
    if (isAddressBook) return 'Contacts';
    if (isQRScanner) return undefined; // Fullscreen camera, no title needed
    return 'Send';
  };

  const getContentClassName = () => {
    // Fullscreen camera view: remove padding, margins, and size constraints
    if (isCamera) return '!p-0 !mt-0 !min-h-screen !max-w-none !rounded-none';
    if (isBankTransfer && isBankTransferFormOpen) return 'p-0';
    if (isOptions) return 'rounded-t-[30px] md:rounded-twice';
    return '';
  };

  const getContainerClassName = () => {
    if (isCamera) return 'flex-1'; // Fill available space for camera view
    if (cashoutManagesScroll) return 'flex-1';
    if (isBankTransfer) return 'flex-1 md:min-h-[36rem]';
    if (isOptions) return 'gap-4 md:min-h-[36rem]';
    if (isSearch) return 'gap-4 min-h-[40rem]';
    if (isReview) return 'min-h-[30rem]';
    if (isCashout || isQrPay) return 'min-h-[30rem]';
    if (isCrossChainForm) return 'min-h-[36rem]';
    if (isCrossChainReview || isCrossChainStatus) return 'min-h-[30rem]';
    return '';
  };

  const getDisableScroll = () => {
    // These screens manage their own scrolling or need the available viewport.
    return isCamera || isBankTransfer || cashoutManagesScroll;
  };

  const handleOpenChange = useCallback(
    (value: boolean) => {
      if (value) {
        setModal(modal);
      } else {
        const currentModalName = useSendStore.getState().currentModal.name;
        // Skip discard prompt if transaction has already been initiated
        if (
          currentModalName === SEND_MODAL.OPEN_TRANSACTION_STATUS.name ||
          currentModalName === SEND_MODAL.OPEN_CROSS_CHAIN_STATUS.name ||
          currentModalName === SEND_MODAL.OPEN_CASHOUT_BRIDGE.name ||
          currentModalName === SEND_MODAL.OPEN_CASHOUT_STATUS.name ||
          currentModalName === SEND_MODAL.OPEN_QR_PAY_STATUS.name
        ) {
          resetDrawer();
        } else if (hasUnsavedSendData() || hasUnsavedCashoutData() || hasUnsavedQrPayData()) {
          setShowDiscardDialog(true);
        } else {
          resetDrawer();
        }
      }
    },
    [modal, setModal, resetDrawer],
  );

  const handleDiscardConfirm = useCallback(() => {
    setShowDiscardDialog(false);
    resetDrawer();
  }, [resetDrawer]);

  const handleDiscardCancel = useCallback(() => {
    setShowDiscardDialog(false);
  }, []);

  const clearRecipientSearch = () => {
    const state = useSendStore.getState();
    state.setAddress('');
    state.setName('');
    state.setSearchQuery('');
  };

  const handleBackPress = () => {
    const recipientModal = useSendStore.getState().recipientModal;
    if (isBankTransfer || isSearch) {
      clearRecipientSearch();
      setModal(SEND_MODAL.OPEN_SEND_OPTIONS);
      return;
    }
    if (isCashoutKyc || isCashoutCurrency) {
      setModal(recipientModal);
      return;
    }
    if (isCashoutMethod) return setModal(SEND_MODAL.OPEN_CASHOUT_CURRENCY);
    if (isCashoutDetails) {
      // A currency with one method never showed the method step.
      return setModal(
        skipsCashoutMethodStep(cashoutConfig, cashoutCurrency)
          ? SEND_MODAL.OPEN_CASHOUT_CURRENCY
          : SEND_MODAL.OPEN_CASHOUT_METHOD,
      );
    }
    if (isCashoutAmount) return setModal(SEND_MODAL.OPEN_CASHOUT_DETAILS);
    if (isCashoutReview) return setModal(SEND_MODAL.OPEN_CASHOUT_AMOUNT);
    if (isQrPayAmount) return setModal(SEND_MODAL.OPEN_QR_PAY_SCAN);
    if (isQrPayReview) {
      // A code that fixes the amount never showed the amount step.
      return setModal(
        useQrPayStore.getState().decode?.fixedAmount
          ? SEND_MODAL.OPEN_QR_PAY_SCAN
          : SEND_MODAL.OPEN_QR_PAY_AMOUNT,
      );
    }

    if (isCrossChainNetwork) {
      if (useSendStore.getState().crossChainEntry === 'token') {
        // Entered by picking the token on the regular form: back to the picker,
        // out of the bridge flow, so any token can be chosen again.
        useSendStore.getState().setIsCrossChain(false);
        setModal(SEND_MODAL.OPEN_TOKEN_SELECTOR);
      } else {
        setModal(recipientModal);
      }
    } else if (isCrossChainForm) {
      setModal(SEND_MODAL.OPEN_CROSS_CHAIN_NETWORK);
    } else if (isCrossChainReview) {
      setModal(SEND_MODAL.OPEN_CROSS_CHAIN_FORM);
    } else if (isCrossChainTokenSelector) {
      setModal(SEND_MODAL.OPEN_CROSS_CHAIN_FORM);
    } else if (isReview) {
      setModal(SEND_MODAL.OPEN_FORM);
    } else if (isTokenSelector) {
      setModal(SEND_MODAL.OPEN_FORM);
    } else if (isForm) {
      if (recipientModal.name === SEND_MODAL.OPEN_SEND_OPTIONS.name) clearRecipientSearch();
      setModal(recipientModal);
    } else if (isAddressBook) {
      if (recipientModal.name !== SEND_MODAL.OPEN_SEND_SEARCH.name) clearRecipientSearch();
      setModal(recipientModal);
    } else if (isQRScanner) {
      setModal(recipientModal);
    } else {
      setModal(SEND_MODAL.CLOSE);
    }
  };

  const shouldOpen = !isClose;

  // QR scanner has its own header with close button, so don't show modal back button
  const showBackButton =
    isBankTransfer ||
    (isSearch && entryModal.name === SEND_MODAL.OPEN_SEND_OPTIONS.name) ||
    isForm ||
    isTokenSelector ||
    isReview ||
    isAddressBook ||
    isCrossChainNetwork ||
    isCrossChainForm ||
    isCrossChainReview ||
    (isCashout && !isCashoutBridge && !isCashoutStatus) ||
    isQrPayAmount ||
    isQrPayReview;
  // The cross-chain screens use the compact 40px header controls.
  const compactHeader = isBankTransfer || isCrossChainStep || isCrossChainTokenSelector;

  return {
    customHeaderLayout: isBankTransfer,
    fillViewportHeight: isOptions || isBankTransfer || cashoutManagesScroll,
    hideHeader: isBankTransfer && isBankTransferFormOpen,
    shouldOpen,
    showBackButton,
    compactHeader,
    shouldAnimate,
    isForward,
    getTrigger,
    getContent,
    getContentKey,
    getTitle,
    getContentClassName,
    getContainerClassName,
    getDisableScroll,
    handleOpenChange,
    handleBackPress,
    showDiscardDialog,
    handleDiscardConfirm,
    handleDiscardCancel,
  };
};

export default useSendOption;
