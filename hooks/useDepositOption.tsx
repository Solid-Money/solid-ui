import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, PressableProps, View } from 'react-native';
import { Href, usePathname, useRouter } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useShallow } from 'zustand/react/shallow';

import Trash from '@/assets/images/trash';
import { BankTransferModalContent } from '@/components/BankTransfer/BankTransferModalContent';
import { KycModalContent } from '@/components/BankTransfer/KycModalContent';
import BuyCrypto from '@/components/BuyCrypto';
import { OnramperWidget } from '@/components/BuyCrypto/OnramperWidget/OnramperWidget';
import { TransfiAmount } from '@/components/BuyCrypto/Transfi/TransfiAmount';
import { TransfiCurrencySelector } from '@/components/BuyCrypto/Transfi/TransfiCurrencySelector';
import { TransfiError } from '@/components/BuyCrypto/Transfi/TransfiError';
import { TransfiKycConsent } from '@/components/BuyCrypto/Transfi/TransfiKycConsent';
import { TransfiKycPending } from '@/components/BuyCrypto/Transfi/TransfiKycPending';
import { TransfiOrderStatus } from '@/components/BuyCrypto/Transfi/TransfiOrderStatus';
import { TransfiPayment } from '@/components/BuyCrypto/Transfi/TransfiPayment';
import { TransfiPaymentMethodSelector } from '@/components/BuyCrypto/Transfi/TransfiPaymentMethodSelector';
import { TransfiProfileForm } from '@/components/BuyCrypto/Transfi/TransfiProfileForm';
import DepositEmailModal from '@/components/DepositEmailModal';
import DepositNetworks from '@/components/DepositNetwork/DepositNetworks';
import AddFundsToWalletForm from '@/components/DepositOption/AddFundsToWalletForm';
import DepositBuyCryptoOptions from '@/components/DepositOption/DepositBuyCryptoOptions';
import DepositCashOptions from '@/components/DepositOption/DepositCashOptions';
import DepositCryptoOptions from '@/components/DepositOption/DepositCryptoOptions';
import DepositDirectlyAddress from '@/components/DepositOption/DepositDirectlyAddress';
import DepositDirectlyNetworks from '@/components/DepositOption/DepositDirectlyNetworks';
import DepositDirectlyRhinoAddress from '@/components/DepositOption/DepositDirectlyRhinoAddress';
import DepositDirectlyTokens from '@/components/DepositOption/DepositDirectlyTokens';
import DepositExternalWalletOptions from '@/components/DepositOption/DepositExternalWalletOptions';
import DepositOptions from '@/components/DepositOption/DepositOptions';
import DepositTypeSelection from '@/components/DepositOption/DepositTypeSelection';
import DepositUsdOptions from '@/components/DepositOption/DepositUsdOptions';
import DepositWalletConnector from '@/components/DepositOption/DepositWalletConnector';
import { VirtualAccountApplyModal } from '@/components/DepositOption/VirtualAccountDetails/VirtualAccountApplyModal';
import { VirtualAccountDetailsModal } from '@/components/DepositOption/VirtualAccountDetails/VirtualAccountDetailsModal';
import { VirtualAccountTosModal } from '@/components/DepositOption/VirtualAccountDetails/VirtualAccountTosModal';
import WalletDepositAddress from '@/components/DepositOption/WalletDepositAddress';
import { getWalletDepositCoinName } from '@/components/DepositOption/WalletDepositAddress/constants';
import WalletDepositCoinTokens from '@/components/DepositOption/WalletDepositAddress/WalletDepositCoinTokens';
import WalletDepositTokens from '@/components/DepositOption/WalletDepositAddress/WalletDepositTokens';
import { DepositTokenSelector, DepositToVaultForm } from '@/components/DepositToVault';
import SavingsDepositTokenSelector from '@/components/DepositToVault/SavingsDepositTokenSelector';
import { OrchestraAmount } from '@/components/Orchestra/OrchestraAmount';
import { OrchestraError as OrchestraErrorScreen } from '@/components/Orchestra/OrchestraError';
import { OrchestraInvoice } from '@/components/Orchestra/OrchestraInvoice';
import { OrchestraOrderStatus } from '@/components/Orchestra/OrchestraOrderStatus';
import SavingsFundScreen from '@/components/Savings/SavingsFund/SavingsFundScreen';
import TransactionStatus from '@/components/TransactionStatus';
import { Button, buttonVariants } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { WalletTopUpAmount } from '@/components/WalletTopUp/WalletTopUpAmount';
import { WalletTopUpRegionUnavailable } from '@/components/WalletTopUp/WalletTopUpRegionUnavailable';
import { WalletTopUpReview } from '@/components/WalletTopUp/WalletTopUpReview';
import { WalletTopUpStatus } from '@/components/WalletTopUp/WalletTopUpStatus';
import { WirexBankAccountPane } from '@/components/WirexBankAccount/WirexBankAccountPane';
import { DEPOSIT_MODAL } from '@/constants/modals';
import { path } from '@/constants/path';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { VAULTS } from '@/constants/vaults';
import { useDimension } from '@/hooks/useDimension';
import { useDirectDepositSession } from '@/hooks/useDirectDepositSession';
import useUser from '@/hooks/useUser';
import { useVirtualAccountProvider } from '@/hooks/useVirtualAccountProvider';
import { track } from '@/lib/analytics';
import getTokenIcon from '@/lib/getTokenIcon';
import { DepositModal, VaultType } from '@/lib/types';
import {
  getAllowedTokensForChain,
  getDefaultDepositSelection,
  getVaultDepositConfig,
} from '@/lib/vaults';
import { getDepositTokenBackTarget } from '@/lib/walletDepositFlow';
import {
  canGoBackFromWalletTopUp,
  getWalletTopUpBackTarget,
  getWalletTopUpTitle,
  isWalletTopUpModal,
  isWalletTopUpRegionModal,
} from '@/lib/walletTopUp';
import { useDepositStore } from '@/store/useDepositStore';
import { useOrchestraStore } from '@/store/useOrchestraStore';
import { useSavingStore } from '@/store/useSavingStore';
import { useWalletTopUpStore } from '@/store/useWalletTopUpStore';

import useResponsiveModal from './useResponsiveModal';

export interface DepositOptionProps {
  buttonText?: string;
  trigger?: React.ReactNode;
  modal?: DepositModal;
}

const useDepositOption = ({
  buttonText = 'Add funds',
  trigger,
  modal = DEPOSIT_MODAL.OPEN_DEPOSIT_TYPE,
}: DepositOptionProps = {}) => {
  const { user } = useUser();
  const depositConfig = getVaultDepositConfig();
  const {
    currentModal,
    previousModal,
    transaction,
    setModal,
    srcChainId,
    principalToken,
    bankTransfer,
    directDepositSession,
    rhinoDeposit,
    sessionStartTime,
    setSessionStartTime,
    clearSessionStartTime,
    setSrcChainId,
    setPrincipalToken,
    setDirectDepositSession,
    resetDepositFlow,
    depositFromSolid,
    setDepositFromSolid,
    externalWallet,
  } = useDepositStore(
    useShallow(state => ({
      currentModal: state.currentModal ?? DEPOSIT_MODAL.CLOSE,
      previousModal: state.previousModal ?? DEPOSIT_MODAL.CLOSE,
      transaction: state.transaction,
      setModal: state.setModal,
      srcChainId: state.srcChainId,
      principalToken: state.principalToken,
      bankTransfer: state.bankTransfer,
      directDepositSession: state.directDepositSession,
      rhinoDeposit: state.rhinoDeposit,
      sessionStartTime: state.sessionStartTime,
      setSessionStartTime: state.setSessionStartTime,
      clearSessionStartTime: state.clearSessionStartTime,
      setSrcChainId: state.setSrcChainId,
      setPrincipalToken: state.setPrincipalToken,
      setDirectDepositSession: state.setDirectDepositSession,
      resetDepositFlow: state.resetDepositFlow,
      depositFromSolid: state.depositFromSolid,
      setDepositFromSolid: state.setDepositFromSolid,
      externalWallet: state.externalWallet,
    })),
  );
  // A flow that opened the address to fund the Safe itself (the AI API) starts
  // on the address, so there is no step before it to go back to.
  const isSafeFunding = useDepositStore(state => !!state.walletDeposit.toSafe);
  // The coin whose tokens its own screen lists, which titles it ("Bitcoin").
  const depositCoinName = useDepositStore(state =>
    getWalletDepositCoinName(state.walletDeposit.coin),
  );
  // External-wallet connection is mirrored into the store by the desktop-only
  // ThirdwebConnectionBridge; on mobile it stays disconnected (thirdweb is
  // desktop-only). Reading from the store avoids calling thirdweb hooks here,
  // so this always-mounted hook never crashes when the provider is absent.
  const { address, status } = externalWallet;
  const pathname = usePathname();
  const router = useRouter();
  const { deleteDirectDepositSession } = useDirectDepositSession();
  const { provider: virtualAccountProvider } = useVirtualAccountProvider();
  const [isDeleting, setIsDeleting] = useState(false);
  const { triggerElement } = useResponsiveModal();
  const { isDesktop } = useDimension();
  const isForm = currentModal.name === DEPOSIT_MODAL.OPEN_FORM.name;
  const isFormAndAddress = Boolean(
    isForm && (address || (depositFromSolid && !!user?.safeAddress)),
  );
  const isBuyCrypto = currentModal.name === DEPOSIT_MODAL.OPEN_BUY_CRYPTO.name;
  const isTransactionStatus = currentModal.name === DEPOSIT_MODAL.OPEN_TRANSACTION_STATUS.name;
  const isNetworks = currentModal.name === DEPOSIT_MODAL.OPEN_NETWORKS.name;
  const isEmailGate = currentModal.name === DEPOSIT_MODAL.OPEN_EMAIL_GATE.name;
  const isBankTransferAmount = currentModal.name === DEPOSIT_MODAL.OPEN_BANK_TRANSFER_AMOUNT.name;
  const isBankTransferPayment = currentModal.name === DEPOSIT_MODAL.OPEN_BANK_TRANSFER_PAYMENT.name;
  const isBankTransferPreview = currentModal.name === DEPOSIT_MODAL.OPEN_BANK_TRANSFER_PREVIEW.name;
  const isBankTransferKycInfo =
    currentModal.name === DEPOSIT_MODAL.OPEN_BANK_TRANSFER_KYC_INFO.name;
  const isBankTransferKycFrame =
    currentModal.name === DEPOSIT_MODAL.OPEN_BANK_TRANSFER_KYC_FRAME.name;
  const isBankTransferKyc = isBankTransferKycInfo || isBankTransferKycFrame;
  const isBankTransfer =
    isBankTransferAmount || isBankTransferPayment || isBankTransferPreview || isBankTransferKyc;
  const isExternalWalletOptions =
    currentModal.name === DEPOSIT_MODAL.OPEN_EXTERNAL_WALLET_OPTIONS.name;
  const isBuyCryptoOptions = currentModal.name === DEPOSIT_MODAL.OPEN_BUY_CRYPTO_OPTIONS.name;
  const isBuyCryptoKycConsent =
    currentModal.name === DEPOSIT_MODAL.OPEN_BUY_CRYPTO_KYC_CONSENT.name;
  const isBuyCryptoKycPending =
    currentModal.name === DEPOSIT_MODAL.OPEN_BUY_CRYPTO_KYC_PENDING.name;
  const isBuyCryptoAmount = currentModal.name === DEPOSIT_MODAL.OPEN_BUY_CRYPTO_AMOUNT.name;
  const isBuyCryptoCurrency = currentModal.name === DEPOSIT_MODAL.OPEN_BUY_CRYPTO_CURRENCY.name;
  const isBuyCryptoPaymentMethod =
    currentModal.name === DEPOSIT_MODAL.OPEN_BUY_CRYPTO_PAYMENT_METHOD.name;
  const isBuyCryptoPayment = currentModal.name === DEPOSIT_MODAL.OPEN_BUY_CRYPTO_PAYMENT.name;
  const isBuyCryptoStatus = currentModal.name === DEPOSIT_MODAL.OPEN_BUY_CRYPTO_STATUS.name;
  const isBuyCryptoProfile = currentModal.name === DEPOSIT_MODAL.OPEN_BUY_CRYPTO_PROFILE.name;
  const isBuyCryptoError = currentModal.name === DEPOSIT_MODAL.OPEN_BUY_CRYPTO_ERROR.name;
  const isOnramperWidget = currentModal.name === DEPOSIT_MODAL.OPEN_ONRAMPER_WIDGET.name;
  const isDepositUsdMethod = currentModal.name === DEPOSIT_MODAL.OPEN_DEPOSIT_USD_METHOD.name;
  const isOrchestraAmount = currentModal.name === DEPOSIT_MODAL.OPEN_ORCHESTRA_AMOUNT.name;
  const isOrchestraInvoice = currentModal.name === DEPOSIT_MODAL.OPEN_ORCHESTRA_INVOICE.name;
  const isOrchestraStatus = currentModal.name === DEPOSIT_MODAL.OPEN_ORCHESTRA_STATUS.name;
  const isOrchestraError = currentModal.name === DEPOSIT_MODAL.OPEN_ORCHESTRA_ERROR.name;
  // Apple Pay / Google Pay through Wirex: amount, review with the checkout, status.
  const isWalletTopUp = isWalletTopUpModal(currentModal);
  const isWalletTopUpAmount = currentModal.name === DEPOSIT_MODAL.OPEN_WALLET_TOPUP_AMOUNT.name;
  const isWalletTopUpReview = currentModal.name === DEPOSIT_MODAL.OPEN_WALLET_TOPUP_REVIEW.name;
  const isWalletTopUpStatus = currentModal.name === DEPOSIT_MODAL.OPEN_WALLET_TOPUP_STATUS.name;
  // "Not in your region" for a country Wirex does not serve: full-bleed, like
  // the virtual account's own region screen.
  const isWalletTopUpRegion = isWalletTopUpRegionModal(currentModal);
  const walletTopUpMethod = useWalletTopUpStore(state => state.method);
  const isPublicAddress = currentModal.name === DEPOSIT_MODAL.OPEN_PUBLIC_ADDRESS.name;
  const isDepositDirectly = currentModal.name === DEPOSIT_MODAL.OPEN_DEPOSIT_DIRECTLY.name;
  const isDepositDirectlyAddress =
    currentModal.name === DEPOSIT_MODAL.OPEN_DEPOSIT_DIRECTLY_ADDRESS.name;
  const isDepositDirectlyTokens =
    currentModal.name === DEPOSIT_MODAL.OPEN_DEPOSIT_DIRECTLY_TOKENS.name;
  // "Deposit directly" on a chain rhino.fi serves: its address, not a session's.
  const isDepositDirectlyRhinoAddress = isDepositDirectlyAddress && !!rhinoDeposit;
  const isTokenSelector = currentModal.name === DEPOSIT_MODAL.OPEN_TOKEN_SELECTOR.name;
  const isVirtualAccountDetails =
    currentModal.name === DEPOSIT_MODAL.OPEN_VIRTUAL_ACCOUNT_DETAILS.name;
  const isVirtualAccountTos = currentModal.name === DEPOSIT_MODAL.OPEN_VIRTUAL_ACCOUNT_TOS.name;
  const isVirtualAccountApply = currentModal.name === DEPOSIT_MODAL.OPEN_VIRTUAL_ACCOUNT_APPLY.name;
  // Token picked in the savings direct-deposit flow; titles echo it.
  const selectedSavingsToken = directDepositSession.selectedToken ?? 'USDC';
  const isSavingsFund = currentModal.name === DEPOSIT_MODAL.OPEN_SAVINGS_FUND.name;
  const isSavingsFundNetworks = currentModal.name === DEPOSIT_MODAL.OPEN_SAVINGS_FUND_NETWORKS.name;
  const isSavingsFundAddress = currentModal.name === DEPOSIT_MODAL.OPEN_SAVINGS_FUND_ADDRESS.name;
  const isSavingsFundFlow = isSavingsFund || isSavingsFundNetworks || isSavingsFundAddress;
  const isDepositTypeSelection = currentModal.name === DEPOSIT_MODAL.OPEN_DEPOSIT_TYPE.name;
  const isDepositCrypto = currentModal.name === DEPOSIT_MODAL.OPEN_DEPOSIT_CRYPTO.name;
  const isDepositCash = currentModal.name === DEPOSIT_MODAL.OPEN_DEPOSIT_CASH.name;
  const isDepositToken = currentModal.name === DEPOSIT_MODAL.OPEN_DEPOSIT_TOKEN.name;
  const isDepositCoin = currentModal.name === DEPOSIT_MODAL.OPEN_DEPOSIT_COIN.name;
  const isOptions = currentModal.name === DEPOSIT_MODAL.OPEN_OPTIONS.name;
  const isWalletConnector = currentModal.name === DEPOSIT_MODAL.OPEN_CONNECT_WALLET.name;
  const isClose = currentModal.name === DEPOSIT_MODAL.CLOSE.name;
  const shouldAnimate = previousModal.name !== DEPOSIT_MODAL.CLOSE.name;
  const isForward = currentModal.number > previousModal.number;

  const handleTransactionStatusPress = useCallback(() => {
    const trackingId = useDepositStore.getState().transaction.trackingId;
    if (trackingId && isTransactionStatus) {
      router.navigate(`/activity/${trackingId}`, { dangerouslySingular: true });
    } else {
      router.push(path.ACTIVITY);
    }
    setModal(DEPOSIT_MODAL.CLOSE);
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

  const getTrigger = (props?: PressableProps) => {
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
          <View className="flex-row items-center gap-1">
            <Plus color="black" />
            <Text className="text-base font-bold text-primary-foreground">{buttonText}</Text>
          </View>
        </View>
      </Trigger>
    );
  };

  const getContent = () => {
    if (isTransactionStatus) {
      const isDepositToSavings = depositFromSolid;
      return (
        <TransactionStatus
          title={isDepositToSavings ? 'Deposit initiated' : 'Transfer sent'}
          description={
            isDepositToSavings
              ? 'Your deposit is being processed. This may take a few minutes.'
              : 'Your transfer has been sent. Funds will appear in your wallet shortly.'
          }
          amount={transaction.amount ?? 0}
          onPress={handleTransactionStatusPress}
          icon={getTokenIcon({ tokenSymbol: principalToken })}
          token={principalToken}
        />
      );
    }

    if (isEmailGate) {
      return <DepositEmailModal />;
    }

    if (isFormAndAddress) {
      if (depositFromSolid) {
        return <DepositToVaultForm />;
      }
      // A connected external wallet funds the Solid wallet here, for every vault;
      // the vault form's external-wallet branches (useDepositFromEOA*) are not
      // reached. TODO(soEURC): route an external-wallet EURC deposit for the EUR
      // vault to DepositToVaultForm (useDepositFromEOAEur), which the backend's
      // `/deposit` now takes as `vault: 'eur'` — Add Funds does not offer EURC.
      // Until then an external wallet reaches soEURC by sending EURC on Base to
      // the vault's savings deposit address (SavingsFund).
      return <AddFundsToWalletForm />;
    }

    if (isBuyCrypto) {
      return <BuyCrypto />;
    }

    if (isNetworks) {
      return <DepositNetworks />;
    }

    if (isBankTransferKyc) {
      return <KycModalContent />;
    }

    if (isBankTransfer) {
      return <BankTransferModalContent />;
    }

    if (isExternalWalletOptions) {
      return <DepositExternalWalletOptions />;
    }

    if (isBuyCryptoOptions) {
      return <DepositBuyCryptoOptions />;
    }

    if (isBuyCryptoKycConsent) {
      return <TransfiKycConsent />;
    }

    if (isBuyCryptoKycPending) {
      return <TransfiKycPending />;
    }

    if (isBuyCryptoAmount) {
      return <TransfiAmount />;
    }

    if (isBuyCryptoCurrency) {
      return <TransfiCurrencySelector />;
    }

    if (isBuyCryptoPaymentMethod) {
      return <TransfiPaymentMethodSelector />;
    }

    if (isBuyCryptoPayment) {
      return <TransfiPayment />;
    }

    if (isBuyCryptoStatus) {
      return <TransfiOrderStatus />;
    }

    if (isBuyCryptoProfile) {
      return <TransfiProfileForm />;
    }

    if (isBuyCryptoError) {
      return <TransfiError />;
    }

    if (isOnramperWidget) {
      return <OnramperWidget onOutcome={() => setModal(DEPOSIT_MODAL.OPEN_DEPOSIT_USD_METHOD)} />;
    }

    if (isDepositUsdMethod) {
      return <DepositUsdOptions />;
    }

    if (isOrchestraAmount) {
      return <OrchestraAmount />;
    }

    if (isOrchestraInvoice) {
      return <OrchestraInvoice />;
    }

    if (isOrchestraStatus) {
      return <OrchestraOrderStatus />;
    }

    if (isOrchestraError) {
      return <OrchestraErrorScreen />;
    }

    if (isWalletTopUpAmount) {
      return <WalletTopUpAmount />;
    }

    if (isWalletTopUpReview) {
      return <WalletTopUpReview />;
    }

    if (isWalletTopUpStatus) {
      return <WalletTopUpStatus />;
    }

    if (isWalletTopUpRegion) {
      return <WalletTopUpRegionUnavailable onBack={handleBackPress} />;
    }

    if (isPublicAddress) {
      return <WalletDepositAddress />;
    }

    if (isSavingsFund) {
      return <SavingsFundScreen step="options" />;
    }

    if (isSavingsFundNetworks) {
      return <SavingsFundScreen step="networks" />;
    }

    if (isSavingsFundAddress) {
      return <SavingsFundScreen step="address" />;
    }

    if (isDepositDirectly) {
      return <DepositDirectlyNetworks />;
    }

    if (isDepositDirectlyAddress) {
      return rhinoDeposit ? (
        <DepositDirectlyRhinoAddress selection={rhinoDeposit} />
      ) : (
        <DepositDirectlyAddress />
      );
    }

    if (isDepositDirectlyTokens) {
      return <DepositDirectlyTokens />;
    }

    if (isVirtualAccountApply) {
      return <VirtualAccountApplyModal onClose={() => setModal(DEPOSIT_MODAL.CLOSE)} />;
    }

    if (isVirtualAccountTos) {
      return <VirtualAccountTosModal />;
    }

    if (isVirtualAccountDetails) {
      // Which provider issued the account decides which screen shows it. The
      // Wirex pane owns its own activation and send flows, so it needs no
      // onRetry route back through the Rain ToS step.
      if (virtualAccountProvider === 'wirex') {
        return <WirexBankAccountPane />;
      }

      return (
        <VirtualAccountDetailsModal
          onRetry={() => setModal(DEPOSIT_MODAL.OPEN_VIRTUAL_ACCOUNT_TOS)}
        />
      );
    }

    if (isTokenSelector) {
      if (depositFromSolid) {
        return <SavingsDepositTokenSelector />;
      }
      return <DepositTokenSelector />;
    }

    if (isOptions) {
      return <DepositOptions />;
    }

    if (isWalletConnector) {
      return <DepositWalletConnector />;
    }

    if (isDepositCrypto) {
      return <DepositCryptoOptions />;
    }

    if (isDepositCash) {
      return <DepositCashOptions />;
    }

    if (isDepositToken) {
      return <WalletDepositTokens />;
    }

    if (isDepositCoin) {
      return <WalletDepositCoinTokens />;
    }

    return <DepositTypeSelection onClose={() => handleOpenChange(false)} />;
  };

  const getContentKey = () => {
    if (isTransactionStatus) return 'transaction-status';
    if (isEmailGate) return 'email-gate';
    if (isFormAndAddress) return 'deposit-form';
    if (isBuyCrypto) return 'buy-crypto';
    if (isNetworks) return 'networks';
    if (isBankTransferKycInfo) return 'bank-transfer-kyc-info';
    if (isBankTransferKycFrame) return 'bank-transfer-kyc-frame';
    if (isBankTransferAmount) return 'bank-transfer-amount';
    if (isBankTransferPayment) return 'bank-transfer-payment';
    if (isBankTransferPreview) return 'bank-transfer-preview';
    if (isExternalWalletOptions) return 'external-wallet-options';
    if (isBuyCryptoOptions) return 'buy-crypto-options';
    if (isBuyCryptoKycConsent) return 'buy-crypto-kyc-consent';
    if (isBuyCryptoKycPending) return 'buy-crypto-kyc-pending';
    if (isBuyCryptoAmount) return 'buy-crypto-amount';
    if (isBuyCryptoCurrency) return 'buy-crypto-currency';
    if (isBuyCryptoPaymentMethod) return 'buy-crypto-payment-method';
    if (isBuyCryptoPayment) return 'buy-crypto-payment';
    if (isBuyCryptoStatus) return 'buy-crypto-status';
    if (isBuyCryptoProfile) return 'buy-crypto-profile';
    if (isBuyCryptoError) return 'buy-crypto-error';
    if (isOnramperWidget) return 'onramper-widget';
    if (isDepositUsdMethod) return 'deposit-usd-method';
    if (isOrchestraAmount) return 'orchestra-amount';
    if (isOrchestraInvoice) return 'orchestra-invoice';
    if (isOrchestraStatus) return 'orchestra-status';
    if (isOrchestraError) return 'orchestra-error';
    if (isWalletTopUpAmount) return 'wallet-topup-amount';
    if (isWalletTopUpReview) return 'wallet-topup-review';
    if (isWalletTopUpStatus) return 'wallet-topup-status';
    if (isWalletTopUpRegion) return 'wallet-topup-region';
    if (isPublicAddress) return 'public-address';
    if (isSavingsFund) return 'savings-fund-options';
    if (isSavingsFundNetworks) return 'savings-fund-networks';
    if (isSavingsFundAddress) return 'savings-fund-address';
    if (isDepositDirectly) return 'deposit-directly-networks';
    if (isDepositDirectlyAddress) return 'deposit-directly-address';
    if (isDepositDirectlyTokens) return 'deposit-directly-tokens';
    if (isTokenSelector) return 'token-selector';
    if (isVirtualAccountDetails) return 'virtual-account-details';
    if (isVirtualAccountTos) return 'virtual-account-tos';
    if (isVirtualAccountApply) return 'virtual-account-apply';
    if (isOptions) return 'deposit-options';
    if (isWalletConnector) return 'deposit-wallet-connector';
    if (isDepositCrypto) return 'deposit-crypto-options';
    if (isDepositCash) return 'deposit-cash-options';
    if (isDepositToken) return 'deposit-token';
    if (isDepositCoin) return 'deposit-coin';
    return 'deposit-type-selection';
  };

  const getTitle = () => {
    // Virtual account details renders its own flag + title in the content, so the
    // header keeps only the back/close buttons (Figma 21445:3186).
    if (isDepositDirectlyRhinoAddress) return `Deposit ${rhinoDeposit.tokenSymbol}`;
    if (isTransactionStatus || isEmailGate || isDepositDirectlyAddress || isVirtualAccountDetails)
      return undefined;
    if (isSavingsFund) return 'Deposit to savings';
    if (isSavingsFundNetworks) return selectedSavingsToken;
    if (isSavingsFundAddress) return `Deposit ${selectedSavingsToken}`;
    if (isBankTransferKycInfo) return 'Identity Verification';
    if (isBankTransferKycFrame) return 'Identity Verification';
    if (isBankTransferAmount) return 'Amount to buy';
    if (isBankTransferPayment) return 'Choose payment method';
    if (isBankTransferPreview) return 'Transfer Details';
    if (isExternalWalletOptions) return 'Deposit from external wallet';
    if (isBuyCryptoOptions) return 'Buy crypto';
    if (isBuyCryptoKycConsent) return 'Verify to continue';
    if (isBuyCryptoKycPending) return 'Verifying';
    if (isBuyCryptoAmount) return 'Buy USDC';
    if (isBuyCryptoCurrency) return 'Select currency';
    if (isBuyCryptoPaymentMethod) return 'Payment method';
    if (isBuyCryptoPayment) return 'Complete payment';
    if (isBuyCryptoStatus) return 'Order status';
    if (isBuyCryptoProfile) return 'Complete your details';
    // The error screen carries its own headline and icon; a second title above
    // it would say the same thing twice.
    if (isBuyCryptoError) return undefined;
    if (isOnramperWidget) return 'Buy crypto';
    if (isDepositUsdMethod) return 'Deposit US Dollars';
    if (isOrchestraAmount) return 'Cash App';
    if (isOrchestraInvoice) return 'Pay with Cash App';
    if (isOrchestraStatus) return 'Deposit status';
    // Same reasoning as the TransFi error screen above.
    if (isOrchestraError) return undefined;
    // The wallet's name on the amount step, "Review" over the checkout; the
    // status step carries its own headline.
    if (isWalletTopUp) return getWalletTopUpTitle(currentModal, walletTopUpMethod);
    if (isPublicAddress) return 'Deposit address';
    if (isDepositDirectly) return 'Choose network';
    if (isDepositDirectlyTokens) return 'Choose token';
    if (isTokenSelector && depositFromSolid) return 'Deposit';
    if (isTokenSelector) return 'Select a token';
    if (isVirtualAccountApply) return 'Bank transfer';
    if (isVirtualAccountTos) return 'Bank Deposit';
    if ((isNetworks || isFormAndAddress) && depositFromSolid) return 'Deposit';
    if (isFormAndAddress && !depositFromSolid) return 'Add funds';
    // The chooser is a drawer with no header of its own — it carries its grab
    // handle and centred title in the content (see DepositTypeSelection).
    if (isDepositTypeSelection) return undefined;
    if (isDepositCrypto) return 'Receive crypto';
    if (isDepositCash) return 'Deposit with cash';
    if (isDepositToken) return 'Select token';
    if (isDepositCoin) return depositCoinName ?? 'Select token';
    if (isWalletConnector) return 'Connect wallet';
    return 'Add funds';
  };

  const getContentClassName = () => {
    if (isVirtualAccountApply || isWalletTopUpRegion) {
      return 'mt-0 overflow-hidden bg-[#111] px-0 pb-0 pt-0 md:h-[90vh] md:w-screen md:max-w-lg md:!px-0 md:!pt-0';
    }

    if (isPublicAddress) {
      return 'md:max-w-[480px]';
    }

    // The chooser and its two branches are designed at phone
    // width. 480px keeps the desktop card in proportion without squeezing it: at
    // the 420px the card flow uses, the 40px desktop inset left less room for
    // content than a phone has, and rows wrapped tighter on the wider screen.
    // `md:pb-6` sits under the scroll area's own md:pb-10: these screens end on a
    // card or a button, and on desktop that landed too close to the modal's edge.
    if (
      isDepositTypeSelection ||
      isDepositCrypto ||
      isDepositCash ||
      isDepositToken ||
      isDepositCoin ||
      isDepositUsdMethod
    ) {
      return 'md:max-w-[480px] md:pb-6';
    }

    if (isBuyCrypto) {
      return 'w-[470px] h-[80vh] md:h-[85vh]';
    }
    // The TransFi payment page opens in its own tab, so this step is now a
    // short hand-off screen rather than an embedded frame.
    if (
      isBuyCryptoAmount ||
      isBuyCryptoCurrency ||
      isBuyCryptoPaymentMethod ||
      isBuyCryptoKycConsent ||
      isBuyCryptoKycPending ||
      isBuyCryptoPayment ||
      isBuyCryptoStatus ||
      isBuyCryptoProfile ||
      isBuyCryptoError ||
      isOrchestraAmount ||
      isOrchestraInvoice ||
      isOrchestraStatus ||
      isOrchestraError ||
      isWalletTopUp
    ) {
      return 'w-[470px] max-h-[90vh]';
    }
    if (isBankTransferKycFrame) {
      return 'w-[800px] h-[85vh] max-w-[95vw]';
    }
    if (isBankTransfer) {
      return 'w-[450px] max-h-[85vh]';
    }
    if (isEmailGate) {
      return 'pb-4 md:pb-4';
    }
    if (isDepositDirectlyAddress) {
      return 'w-[450px] max-h-[95vh] md:pb-4';
    }
    if (isSavingsFundFlow) {
      // Designed at phone width; 450px keeps the desktop card in proportion.
      return 'md:max-w-[450px]';
    }
    return '';
  };

  const getContainerClassName = () => {
    if (isVirtualAccountApply || isWalletTopUpRegion) {
      return 'gap-0';
    }

    // Details renders its own title, so it only needs the header buttons' own gap.
    if (isVirtualAccountDetails) {
      return 'gap-3';
    }

    // The chooser is a short, self-contained choice screen with no header. Let it
    // size to its content instead of inheriting the legacy deposit flow height.
    if (isDepositTypeSelection) {
      return '';
    }

    // Add Funds form (Step 1) needs min-height since it's shorter than the deposit options screen
    if (isFormAndAddress && !depositFromSolid) {
      return 'min-h-[40rem]';
    }

    if (
      !isFormAndAddress &&
      !isBuyCrypto &&
      !isTransactionStatus &&
      !isEmailGate &&
      !isNetworks &&
      !isBankTransfer &&
      !isDepositDirectly &&
      !isDepositDirectlyAddress &&
      !isSavingsFundFlow &&
      // The redesigned wallet deposit screens are as tall as their content — a
      // two-row list padded out to 40rem is mostly empty card.
      !isDepositCrypto &&
      !isDepositCash &&
      !isDepositToken &&
      !isDepositCoin &&
      !isDepositUsdMethod &&
      !isPublicAddress
    ) {
      return 'min-h-[40rem]';
    }

    return '';
  };

  // Helper: Map modal to deposit method for analytics
  const getDepositMethodFromModal = (modal: DepositModal): string | null => {
    const modalName = modal?.name;
    if (!modalName) return null;

    // Wallet deposit method
    if (
      modalName === DEPOSIT_MODAL.OPEN_NETWORKS.name ||
      modalName === DEPOSIT_MODAL.OPEN_FORM.name ||
      modalName === DEPOSIT_MODAL.OPEN_TOKEN_SELECTOR.name
    ) {
      return 'wallet';
    }

    // Direct deposit method
    if (
      modalName === DEPOSIT_MODAL.OPEN_DEPOSIT_DIRECTLY.name ||
      modalName === DEPOSIT_MODAL.OPEN_DEPOSIT_DIRECTLY_TOKENS.name ||
      modalName === DEPOSIT_MODAL.OPEN_DEPOSIT_DIRECTLY_ADDRESS.name
    ) {
      return 'deposit_directly';
    }

    // Credit card method
    if (modalName === DEPOSIT_MODAL.OPEN_BUY_CRYPTO.name) {
      return 'credit_card';
    }

    // Apple Pay / Google Pay through Wirex
    if (isWalletTopUpModal(modal)) {
      return 'wallet_topup';
    }

    // Bank transfer method
    if (
      modalName === DEPOSIT_MODAL.OPEN_BANK_TRANSFER_AMOUNT.name ||
      modalName === DEPOSIT_MODAL.OPEN_BANK_TRANSFER_PAYMENT.name ||
      modalName === DEPOSIT_MODAL.OPEN_BANK_TRANSFER_PREVIEW.name ||
      modalName === DEPOSIT_MODAL.OPEN_BANK_TRANSFER_KYC_INFO.name ||
      modalName === DEPOSIT_MODAL.OPEN_BANK_TRANSFER_KYC_FRAME.name
    ) {
      return 'bank_transfer';
    }

    return null;
  };

  // Helper: Map modal to specific abandonment event
  const getAbandonmentEventFromModal = (modal: DepositModal): string => {
    const modalName = modal?.name;
    if (!modalName) return TRACKING_EVENTS.DEPOSIT_OPTIONS_ABANDONED;

    // Wallet method abandonment
    if (modalName === DEPOSIT_MODAL.OPEN_NETWORKS.name) {
      return TRACKING_EVENTS.DEPOSIT_WALLET_NETWORK_ABANDONED;
    }
    if (modalName === DEPOSIT_MODAL.OPEN_FORM.name) {
      return TRACKING_EVENTS.DEPOSIT_WALLET_FORM_ABANDONED;
    }

    // Bank transfer abandonment
    if (modalName === DEPOSIT_MODAL.OPEN_BANK_TRANSFER_AMOUNT.name) {
      return TRACKING_EVENTS.DEPOSIT_BANK_AMOUNT_ABANDONED;
    }
    if (
      modalName === DEPOSIT_MODAL.OPEN_BANK_TRANSFER_PREVIEW.name ||
      modalName === DEPOSIT_MODAL.OPEN_BANK_TRANSFER_KYC_INFO.name ||
      modalName === DEPOSIT_MODAL.OPEN_BANK_TRANSFER_KYC_FRAME.name
    ) {
      return TRACKING_EVENTS.DEPOSIT_BANK_INSTRUCTIONS_ABANDONED;
    }

    // Default to general abandonment
    return TRACKING_EVENTS.DEPOSIT_OPTIONS_ABANDONED;
  };

  const handleOpenChange = (value: boolean) => {
    if (!value && isFormAndAddress && status === 'connecting') {
      return;
    }

    if (value) {
      const { chainId: defaultChainId, principalToken: defaultToken } =
        getDefaultDepositSelection();
      const supportedChains = depositConfig.supportedChains;
      // When srcChainId is 0 (unset), don't auto-sync so user sees options/networks to pick
      const nextChainId =
        srcChainId && supportedChains.includes(srcChainId) ? srcChainId : defaultChainId;
      const allowedTokens = getAllowedTokensForChain(nextChainId);
      const nextToken = allowedTokens.includes(principalToken) ? principalToken : defaultToken;

      if (srcChainId && nextChainId !== srcChainId) {
        setSrcChainId(nextChainId);
      }
      if (nextToken !== principalToken) {
        setPrincipalToken(nextToken);
      }

      const directChainId =
        directDepositSession.chainId && supportedChains.includes(directDepositSession.chainId)
          ? directDepositSession.chainId
          : defaultChainId;
      const directAllowedTokens = getAllowedTokensForChain(directChainId);
      const directToken =
        directDepositSession.selectedToken &&
        directAllowedTokens.includes(directDepositSession.selectedToken)
          ? directDepositSession.selectedToken
          : directAllowedTokens[0];

      if (directChainId !== directDepositSession.chainId) {
        setDirectDepositSession({ chainId: directChainId });
      }
      if (directToken && directToken !== directDepositSession.selectedToken) {
        setDirectDepositSession({ selectedToken: directToken });
      }

      // Set session start time when modal opens (if not already set)
      if (!sessionStartTime) {
        setSessionStartTime(Date.now());
      }

      // When srcChainId is 0 (unset), keep OPEN_OPTIONS so user picks method then chain
      if (user && !user.email) {
        setModal(DEPOSIT_MODAL.OPEN_EMAIL_GATE);
      } else if (modal.name === DEPOSIT_MODAL.OPEN_SAVINGS_FUND.name) {
        // The card's minimum-deposit step, which still funds savings by sending
        // new money in: hold it on the token list rather than the form a
        // connected wallet or a stale chain selection would otherwise jump to.
        // The savings screens themselves now open OPEN_FORM directly.
        setModal(DEPOSIT_MODAL.OPEN_SAVINGS_FUND);
      } else if (depositFromSolid && user?.safeAddress) {
        // Savings deposit: open form directly — token selector is inline
        setModal(DEPOSIT_MODAL.OPEN_FORM);
      } else if ((address || (depositFromSolid && user?.safeAddress)) && srcChainId) {
        setModal(DEPOSIT_MODAL.OPEN_FORM);
      } else {
        setModal(modal);
      }
    } else {
      // Calculate time spent in deposit flow
      const timeSpent = sessionStartTime ? Math.floor((Date.now() - sessionStartTime) / 1000) : 0;

      // Get deposit method and appropriate abandonment event
      const depositMethod = getDepositMethodFromModal(currentModal);
      const abandonmentEvent = getAbandonmentEventFromModal(currentModal);

      // Track method-specific abandonment with enhanced properties
      track(abandonmentEvent, {
        last_step: currentModal.name,
        previous_step: previousModal.name,
        deposit_method: depositMethod,
        time_on_step: timeSpent,
        has_wallet_connected: !!address,
        has_selected_chain: !!srcChainId,
        is_first_deposit: !user?.isDeposited,
      });

      const { onDismiss } = useDepositStore.getState();
      resetDepositFlow();
      // Drops a quote's checkout token along with everything else of the top-up.
      useWalletTopUpStore.getState().reset();
      onDismiss?.();
    }
  };

  const handleBackPress = () => {
    if (isFormAndAddress && depositFromSolid) {
      // The savings deposit form is the entry point, so there is no earlier step
      // to return to. Back leads to the vault being deposited into instead —
      // reached from its own screen or from Home, it lands in the same place.
      const vaultType = VAULTS[useSavingStore.getState().selectedVault]?.type ?? VaultType.USDC;
      setModal(DEPOSIT_MODAL.CLOSE);
      resetDepositFlow();
      clearSessionStartTime();
      // The BTC detail in Earn is already underneath the modal.
      if (pathname !== path.EARN_BTC_YIELD || vaultType !== VaultType.BTC) {
        router.navigate({ pathname: '/savings', params: { vault: vaultType } } as Href);
      }
    } else if (isFormAndAddress) {
      setModal(DEPOSIT_MODAL.OPEN_NETWORKS);
    } else if (isBankTransferKycFrame) {
      const { kyc } = useDepositStore.getState();

      // New customers go: Payment Method → Info Form → KYC Frame
      // Existing customers skip info form: Payment Method → KYC Frame
      // Back navigation should respect which path the user took
      if (kyc.enteredViaInfoForm) {
        setModal(DEPOSIT_MODAL.OPEN_BANK_TRANSFER_KYC_INFO);
      } else {
        setModal(DEPOSIT_MODAL.OPEN_BANK_TRANSFER_PAYMENT);
      }
    } else if (isBankTransferKycInfo) {
      setModal(DEPOSIT_MODAL.OPEN_BANK_TRANSFER_PAYMENT);
    } else if (isBankTransferAmount) {
      setModal(DEPOSIT_MODAL.OPEN_DEPOSIT_CASH);
    } else if (isBankTransferPayment) {
      setModal(DEPOSIT_MODAL.OPEN_BANK_TRANSFER_AMOUNT);
    } else if (isBankTransferPreview) {
      setModal(DEPOSIT_MODAL.OPEN_BANK_TRANSFER_PAYMENT);
    } else if (isExternalWalletOptions) {
      setModal(DEPOSIT_MODAL.OPEN_OPTIONS);
    } else if (isBuyCryptoOptions) {
      setModal(DEPOSIT_MODAL.OPEN_OPTIONS);
    } else if (isWalletConnector) {
      setModal(DEPOSIT_MODAL.OPEN_DEPOSIT_CRYPTO);
    } else if (isBuyCryptoKycConsent || isBuyCryptoKycPending || isBuyCryptoAmount) {
      // The onramp is only ever entered by picking a currency on the cash screen.
      setModal(DEPOSIT_MODAL.OPEN_DEPOSIT_CASH);
    } else if (isOnramperWidget) {
      // Entered from the USD methods' "Apple Pay" row.
      setModal(DEPOSIT_MODAL.OPEN_DEPOSIT_USD_METHOD);
    } else if (isBuyCryptoCurrency || isBuyCryptoPaymentMethod) {
      setModal(DEPOSIT_MODAL.OPEN_BUY_CRYPTO_AMOUNT);
    } else if (isBuyCryptoPayment) {
      setModal(DEPOSIT_MODAL.OPEN_BUY_CRYPTO_AMOUNT);
    } else if (isBuyCryptoProfile) {
      setModal(DEPOSIT_MODAL.OPEN_BUY_CRYPTO_ERROR);
    } else if (isBuyCryptoError) {
      // The failure is what sent them here; going back to the step that raised
      // it would only reproduce it. Leave the flow instead.
      setModal(DEPOSIT_MODAL.CLOSE);
      resetDepositFlow();
      clearSessionStartTime();
    } else if (isBuyCryptoStatus) {
      // Payment already initiated — closing is the only sensible back action.
      setModal(DEPOSIT_MODAL.CLOSE);
      resetDepositFlow();
      clearSessionStartTime();
    } else if (isDepositUsdMethod) {
      setModal(DEPOSIT_MODAL.OPEN_DEPOSIT_CASH);
    } else if (isOrchestraAmount) {
      // Entered from the USD method chooser, which is itself only reachable
      // from the cash list.
      setModal(DEPOSIT_MODAL.OPEN_DEPOSIT_USD_METHOD);
    } else if (isOrchestraInvoice) {
      // The invoice is already allocated, but going back only abandons it — the
      // amount screen mints a new order rather than reusing this one.
      setModal(DEPOSIT_MODAL.OPEN_ORCHESTRA_AMOUNT);
    } else if (isWalletTopUp) {
      const target = getWalletTopUpBackTarget(currentModal);
      if (target === 'entry') {
        setModal(DEPOSIT_MODAL.OPEN_DEPOSIT_TYPE);
      } else if (target === 'close') {
        // The card may already be charged; the activity feed follows it from here.
        useWalletTopUpStore.getState().reset();
        setModal(DEPOSIT_MODAL.CLOSE);
        resetDepositFlow();
        clearSessionStartTime();
      } else {
        // Back to the amount: this quote and its checkout token are done with.
        useWalletTopUpStore.getState().clearQuote();
        setModal(target);
      }
    } else if (isOrchestraStatus || isOrchestraError) {
      // An invoice may already be paid, and the failure is what sent them to the
      // error screen — neither has a step worth returning to.
      useOrchestraStore.getState().reset();
      setModal(DEPOSIT_MODAL.CLOSE);
      resetDepositFlow();
      clearSessionStartTime();
    } else if (isPublicAddress && isSafeFunding) {
      // Opened straight on the address with its chain and currency fixed. The
      // token list behind it would let another pairing keep the Safe's address,
      // so leaving is the only way back.
      setModal(DEPOSIT_MODAL.CLOSE);
      resetDepositFlow();
      clearSessionStartTime();
    } else if (isPublicAddress) {
      // Reached through the token list from the crypto branch, or through a
      // coin's screen from there, and directly from the savings flow's own
      // external-wallet list — each step back to where it came from.
      setModal(
        previousModal.name === DEPOSIT_MODAL.OPEN_EXTERNAL_WALLET_OPTIONS.name
          ? DEPOSIT_MODAL.OPEN_EXTERNAL_WALLET_OPTIONS
          : previousModal.name === DEPOSIT_MODAL.OPEN_DEPOSIT_COIN.name
            ? DEPOSIT_MODAL.OPEN_DEPOSIT_COIN
            : DEPOSIT_MODAL.OPEN_DEPOSIT_TOKEN,
      );
    } else if (isDepositCoin) {
      // Up to the list of coins, whichever way it was reached: from the address's
      // pill, that is where another coin is chosen. `isChangingToken` stays, so
      // back from there still returns to the address.
      setModal(DEPOSIT_MODAL.OPEN_DEPOSIT_TOKEN);
    } else if (isDepositToken) {
      const { walletDeposit, setWalletDeposit } = useDepositStore.getState();
      setWalletDeposit({ isChangingToken: false });
      setModal(getDepositTokenBackTarget(!!walletDeposit.isChangingToken, isDesktop));
    } else if (isSavingsFundAddress) {
      setModal(DEPOSIT_MODAL.OPEN_SAVINGS_FUND_NETWORKS);
    } else if (isSavingsFundNetworks) {
      setModal(DEPOSIT_MODAL.OPEN_SAVINGS_FUND);
    } else if (isDepositDirectly) {
      setModal(DEPOSIT_MODAL.OPEN_OPTIONS);
    } else if (isDepositDirectlyAddress) {
      // Go back to token selection if multiple tokens available, otherwise to network selection
      const { directDepositSession } = useDepositStore.getState();
      const chainId = directDepositSession.chainId;
      const allowedTokens = chainId ? getAllowedTokensForChain(chainId) : [];
      const hasMultipleTokens = allowedTokens.length > 1;

      if (hasMultipleTokens) {
        setModal(DEPOSIT_MODAL.OPEN_DEPOSIT_DIRECTLY_TOKENS);
      } else {
        setModal(DEPOSIT_MODAL.OPEN_DEPOSIT_DIRECTLY);
      }
    } else if (isDepositDirectlyTokens) {
      setModal(DEPOSIT_MODAL.OPEN_DEPOSIT_DIRECTLY);
    } else if (isTokenSelector && depositFromSolid) {
      // Token selector was opened from the deposit form — go back to form
      setModal(DEPOSIT_MODAL.OPEN_FORM);
    } else if (isTokenSelector) {
      setModal(DEPOSIT_MODAL.OPEN_FORM);
    } else if (isBuyCrypto) {
      setModal(DEPOSIT_MODAL.OPEN_DEPOSIT_CASH);
    } else if (isNetworks) {
      setDepositFromSolid(false);
      setModal(DEPOSIT_MODAL.OPEN_DEPOSIT_CRYPTO);
    } else if (isVirtualAccountApply) {
      setModal(DEPOSIT_MODAL.OPEN_DEPOSIT_CASH);
    } else if (isOptions) {
      setModal(DEPOSIT_MODAL.OPEN_DEPOSIT_TYPE);
    } else {
      setModal(DEPOSIT_MODAL.OPEN_DEPOSIT_TYPE);
    }
  };

  const handleDeleteDeposit = useCallback(async () => {
    const { directDepositSession } = useDepositStore.getState();
    let { clientTxId, sessionId } = directDepositSession;
    if (!clientTxId) {
      if (!sessionId) return;
      clientTxId = `direct_deposit_${sessionId}`;
    }

    try {
      setIsDeleting(true);
      await deleteDirectDepositSession(clientTxId);
      setModal(DEPOSIT_MODAL.CLOSE);
    } catch (error) {
      console.error('Failed to delete deposit session:', error);
    } finally {
      setIsDeleting(false);
    }
  }, [deleteDirectDepositSession, setModal]);

  const actionButton = useMemo(() => {
    if (
      isDepositDirectlyAddress &&
      !rhinoDeposit &&
      (directDepositSession.status === 'pending' || !directDepositSession.status)
    ) {
      return (
        <Button
          variant="ghost"
          size="icon"
          className="items-center justify-center rounded-full bg-popover p-0 web:transition-colors web:hover:bg-muted"
          onPress={handleDeleteDeposit}
          disabled={isDeleting}
        >
          {isDeleting ? <ActivityIndicator size="small" color="white" /> : <Trash />}
        </Button>
      );
    }
    return undefined;
  }, [
    isDepositDirectlyAddress,
    rhinoDeposit,
    directDepositSession.status,
    handleDeleteDeposit,
    isDeleting,
  ]);

  /**
   * The steps that only exist because an external wallet is connected: the chain
   * list, the amount form and its token selector all read that connection.
   *
   * Listed rather than excluded, because everything else in this modal — the
   * chooser and its branches, the deposit address, bank transfer, the onramp,
   * savings — stands on its own. Naming what depends on the connection keeps a
   * disconnected desktop session (the default, since nobody has connected a
   * wallet yet) from throwing the user back to the start of an unrelated flow.
   */
  const dependsOnConnectedWallet = !depositFromSolid && (isNetworks || isForm || isTokenSelector);

  useEffect(() => {
    if (status === 'disconnected' && dependsOnConnectedWallet) {
      setModal(DEPOSIT_MODAL.OPEN_DEPOSIT_TYPE);
    }
  }, [status, dependsOnConnectedWallet, setModal]);

  useEffect(() => {
    return () => {
      setModal(DEPOSIT_MODAL.CLOSE);
    };
  }, [setModal]);

  // Open the modal for all states except when explicitly closed
  const shouldOpen = !isClose;

  const showBackButton =
    isFormAndAddress ||
    isBuyCrypto ||
    isNetworks ||
    isOptions ||
    isBankTransferAmount ||
    isBankTransferPayment ||
    (isBankTransferPreview && !bankTransfer.fromActivity) ||
    isBankTransferKycInfo ||
    isBankTransferKycFrame ||
    isExternalWalletOptions ||
    isBuyCryptoOptions ||
    isWalletConnector ||
    isBuyCryptoAmount ||
    isBuyCryptoCurrency ||
    isBuyCryptoPaymentMethod ||
    (isPublicAddress && !isSafeFunding) ||
    isDepositCrypto ||
    isDepositCash ||
    isDepositToken ||
    isDepositCoin ||
    isSavingsFundNetworks ||
    isSavingsFundAddress ||
    isDepositDirectly ||
    isDepositDirectlyAddress ||
    isDepositDirectlyTokens ||
    isTokenSelector ||
    isVirtualAccountApply ||
    (isWalletTopUp && canGoBackFromWalletTopUp(currentModal));

  const needsWalletProvider =
    isWalletConnector || isNetworks || (isFormAndAddress && !depositFromSolid) || isTokenSelector;

  // These screens own their scroll areas so controls and fades can stay fixed.
  const disableScroll =
    (Platform.OS !== 'web' && isDepositDirectlyAddress && !isDepositDirectlyRhinoAddress) ||
    isWalletConnector ||
    isPublicAddress ||
    isVirtualAccountDetails ||
    isVirtualAccountApply ||
    isWalletTopUpRegion;
  const fillViewportHeight =
    isPublicAddress || isVirtualAccountDetails || isVirtualAccountApply || isWalletTopUpRegion;
  // The chooser draws its own grab handle and centred title, and offers "Close"
  // as a button, so it needs none of the modal's back/close chrome. The region
  // screens draw their own back button and headline.
  const hideHeader = isVirtualAccountApply || isWalletTopUpRegion || isDepositTypeSelection;

  return {
    shouldOpen,
    showBackButton,
    compactHeader:
      isDepositCrypto || isDepositCash || isDepositToken || isDepositCoin || isPublicAddress,
    // Short enough to sit at the bottom of a phone screen rather than take it
    // over; desktop shows it as the usual centred modal either way.
    mobilePresentation: isDepositTypeSelection ? ('drawer' as const) : ('sheet' as const),
    needsWalletProvider,
    disableScroll,
    fillViewportHeight,
    wideScreenHeight: isPublicAddress ? 720 : undefined,
    hideHeader,
    actionButton,
    shouldAnimate,
    isForward,
    getTrigger,
    getContent,
    getContentKey,
    getTitle,
    getContentClassName,
    getContainerClassName,
    handleOpenChange,
    handleBackPress,
  };
};

export default useDepositOption;
