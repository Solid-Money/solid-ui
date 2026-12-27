import React, { useEffect, useState } from 'react';
import { Control } from 'react-hook-form';
import { ActivityIndicator, View } from 'react-native';
import Toast from 'react-native-toast-message';
import { Image } from 'expo-image';
import { Address } from 'viem';
import { useShallow } from 'zustand/react/shallow';

import Key from '@/assets/images/key';
import Wallet from '@/assets/images/wallet';
import NeedHelp from '@/components/NeedHelp';
import SendTokenIcon from '@/components/Send/SendTokenIcon';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { getBridgeChain } from '@/constants/bridge';
import { SEND_MODAL } from '@/constants/modals';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { useActivity } from '@/hooks/useActivity';
import { AddressBookFormData, useAddressBook } from '@/hooks/useAddressBook';
import { useAddressPoisoningConfig } from '@/hooks/useAddressPoisoningConfig';
import { useIsContract } from '@/hooks/useIsContract';
import { useRecipientSafety } from '@/hooks/useRecipientSafety';
import useSend from '@/hooks/useSend';
import { useTotp } from '@/hooks/useTotp';
import { formatAddress } from '@/lib/addressPoisoning';
import { track } from '@/lib/analytics';
import { sanitizeTechnicalMessage, showFailureSheet } from '@/lib/errors';
import getTokenIcon from '@/lib/getTokenIcon';
import {
  BRIDGE_PAYMASTER_RECIPIENT_ERROR,
  isBridgePaymasterAddress,
} from '@/lib/protocolAddresses';
import { Status, TokenType } from '@/lib/types';
import { cn, eclipseAddress, formatNumber } from '@/lib/utils';
import { sendNetworkName, sendNetworkNotice, sendTokenSymbol } from '@/lib/utils/sendTokenDisplay';
import { getChain } from '@/lib/wagmi';
import { useSendStore } from '@/store/useSendStore';

import ContractAddressWarning from './ContractAddressWarning';
import RecipientSafetyNotice from './RecipientSafetyNotice';
import SaveContact from './SaveContact';
import { formatTokenFiatValue, useSoEurPricingFor } from './tokenFiatValue';

const SendReview: React.FC = () => {
  const {
    selectedToken,
    amount,
    address,
    name,
    recipientSource,
    setTransaction,
    setModal,
    setName,
  } = useSendStore(
    useShallow(state => ({
      selectedToken: state.selectedToken,
      amount: state.amount,
      address: state.address,
      name: state.name,
      recipientSource: state.recipientSource,
      setTransaction: state.setTransaction,
      setModal: state.setModal,
      setName: state.setName,
    })),
  );
  const { activities, isLoading: isActivityLoading, refetchAll } = useActivity();
  const poisoningConfig = useAddressPoisoningConfig();
  const recipientSafety = useRecipientSafety(address, activities, isActivityLoading);
  // Ticked for this address only: a new recipient asks again.
  const [lookalikeConfirmed, setLookalikeConfirmed] = useState(false);
  useEffect(() => setLookalikeConfirmed(false), [address]);
  // Send waits for the lookalike check, then for the box when the check asks for it.
  const isRecipientUnconfirmed =
    recipientSafety.isChecking || (recipientSafety.requiresConfirmation && !lookalikeConfirmed);

  const { send, sendStatus, totpModal } = useSend({
    tokenAddress: selectedToken?.contractAddress as any,
    tokenDecimals: selectedToken?.contractDecimals || 18,
    tokenSymbol: selectedToken?.contractTickerSymbol || 'TOKEN',
    chainId: selectedToken?.chainId || 1,
    tokenType: selectedToken?.type || TokenType.ERC20,
  });

  // Dollars from the token's quote; soEURC, which has none, in the main currency.
  const soEurPricing = useSoEurPricingFor([selectedToken]);

  const { isContract } = useIsContract({
    address: address as Address | undefined,
    chainId: selectedToken?.chainId,
    enabled: !!address && !!selectedToken?.chainId,
  });

  const {
    control: nameControl,
    watch: watchName,
    handleAddContact,
    errors: nameErrors,
    hasSkipped2fa,
  } = useAddressBook({
    defaultAddress: address || '',
    defaultName: name || '',
    optionalName: true,
    onSuccess: () => {
      // Prevent navigation
    },
  });

  const { isVerified: isTotpVerified } = useTotp();

  const isSendLoading = sendStatus === Status.PENDING;
  const isBridgePaymasterRecipient = isBridgePaymasterAddress(address);
  const showSkip2fa = isTotpVerified && !hasSkipped2fa;
  const isContact = !name || showSkip2fa;

  const getButtonText = () => {
    if (isSendLoading) return 'Sending';
    if (recipientSafety.isChecking) return 'Checking address';
    return 'Send';
  };

  const handleSend = async () => {
    if (!selectedToken || !amount || !address) return;
    if (isRecipientUnconfirmed) return;

    // A name typed before the recipient was found to be a lookalike stays in the form after
    // Save contact hides: never save one, or it would count as known and lose its warning.
    const nameValue = watchName('name');
    const skip2fa = watchName('skip2fa');
    if (recipientSafety.canSaveContact && ((nameValue && nameValue.trim()) || skip2fa)) {
      try {
        await handleAddContact();
        setName(nameValue?.trim() || '');
      } catch (error) {
        console.error('Failed to add to contacts:', error);
      }
    }

    try {
      track(TRACKING_EVENTS.SEND_PAGE_TRANSACTION_INITIATED, {
        token_symbol: selectedToken.contractTickerSymbol,
        // What the user saw: the chain's own symbol (USDC.e, not USDC).
        display_symbol: sendTokenSymbol(selectedToken),
        token_address: selectedToken.contractAddress,
        chain_id: selectedToken.chainId,
        amount: amount.toString(),
        to_address: address,
        source: 'send_modal',
        recipient_source: recipientSource,
        is_new_recipient: !recipientSafety.isKnown,
        is_lookalike_recipient: !!recipientSafety.imitates,
      });

      const transaction = await send(amount.toString(), address as Address);
      setTransaction({
        amount: Number(amount),
        address: address as Address,
      });

      track(TRACKING_EVENTS.SEND_PAGE_TRANSACTION_COMPLETED, {
        token_symbol: selectedToken.contractTickerSymbol,
        amount: amount.toString(),
        transaction_hash: transaction.transactionHash,
        source: 'send_modal',
      });

      refetchAll();

      setModal(SEND_MODAL.OPEN_TRANSACTION_STATUS);

      Toast.show({
        type: 'success',
        text1: 'Send transaction completed',
        // What the review showed: the chain's own symbol (USDC.e, not USDC).
        text2: `${amount} ${sendTokenSymbol(selectedToken)}`,
        props: {
          badgeText: 'Onchain',
          link: `${getChain(selectedToken?.chainId)?.blockExplorers?.default.url}/tx/${transaction.transactionHash}`,
          linkText: eclipseAddress(transaction.transactionHash),
          image: getTokenIcon({
            logoUrl: selectedToken?.logoUrl,
            tokenSymbol: selectedToken?.contractTickerSymbol,
            size: 24,
          }),
        },
      });
    } catch (error) {
      console.error('Send failed:', error);
      track(TRACKING_EVENTS.SEND_PAGE_TRANSACTION_FAILED, {
        token_symbol: selectedToken?.contractTickerSymbol,
        amount: amount.toString(),
        // Sanitized: a failed user operation's message carries the bundler URL,
        // API key included.
        error: sanitizeTechnicalMessage(error),
        source: 'send_modal',
      });
      void showFailureSheet(error, {
        action: 'send',
        details: {
          amount: amount.toString(),
          token: selectedToken ? sendTokenSymbol(selectedToken) : undefined,
          network: getChain(selectedToken?.chainId)?.name,
        },
      });
    }
  };

  if (!selectedToken || !amount || !address) {
    return (
      <View className="items-center">
        <Text className="max-w-64 text-center text-base font-medium">
          Missing or invalid information. Please go back and fill all fields.
        </Text>
      </View>
    );
  }

  const rows = [
    {
      label: 'Amount',
      value: (
        <View className="items-end">
          <View className="flex-row items-center gap-2">
            <SendTokenIcon token={selectedToken} size={20} />
            <Text className="text-base font-semibold">
              {formatNumber(Number(amount))} {sendTokenSymbol(selectedToken)}
            </Text>
          </View>
          <Text className="text-sm opacity-50">
            {formatTokenFiatValue(selectedToken, Number(amount), soEurPricing)}
          </Text>
        </View>
      ),
    },
    {
      label: 'Network',
      value: (
        <View className="flex-row items-center gap-2">
          <Image
            source={getBridgeChain(selectedToken.chainId).icon}
            style={{ width: 20, height: 20 }}
          />
          <Text className="text-base font-semibold">
            {getBridgeChain(selectedToken.chainId).name}
          </Text>
        </View>
      ),
    },
    {
      label: 'From',
      value: (
        <View className="flex-row items-center gap-2">
          <Wallet rotate={180} />
          <Text className="text-base font-semibold">Wallet</Text>
        </View>
      ),
    },
    {
      label: 'To',
      value: <Text className="text-right text-xs font-semibold">{address}</Text>,
    },
  ];

  return (
    <View className="flex-1 justify-between gap-8">
      <View className="flex-1 gap-5">
        <View className="items-center">
          <Text className="text-2xl font-semibold">
            <Text className="opacity-50">Send</Text> {formatNumber(Number(amount))}{' '}
            {sendTokenSymbol(selectedToken)}
          </Text>
          <Text className="text-2xl font-semibold">
            <Text className="opacity-50">on</Text> {sendNetworkName(selectedToken.chainId)}{' '}
            <Text className="opacity-50">to</Text> {name || formatAddress(address, poisoningConfig)}
          </Text>
        </View>

        <Text className="text-center text-sm opacity-60">{sendNetworkNotice(selectedToken)}</Text>

        {isBridgePaymasterRecipient ? (
          <Text className="text-center text-sm text-red-500">
            {BRIDGE_PAYMASTER_RECIPIENT_ERROR}
          </Text>
        ) : (
          isContract && (
            <ContractAddressWarning chainName={getBridgeChain(selectedToken?.chainId || 1).name} />
          )
        )}

        {!isBridgePaymasterRecipient && (
          <RecipientSafetyNotice
            address={address}
            safety={recipientSafety}
            config={poisoningConfig}
            confirmed={lookalikeConfirmed}
            onConfirmedChange={setLookalikeConfirmed}
            flow="send"
          />
        )}

        {isContact && recipientSafety.canSaveContact && (
          <SaveContact
            control={nameControl as Control<AddressBookFormData>}
            errors={nameErrors}
            showSkip2fa={showSkip2fa}
            name={name}
          />
        )}

        <View className="rounded-2xl bg-card">
          {rows.map((row, index) => (
            <View
              key={index}
              className={cn(
                'flex-row items-center justify-between gap-1 border-b border-foreground/10 p-5',
                rows.length - 1 === index && 'border-b-0',
              )}
            >
              <Text className="text-base font-medium opacity-70">{row.label}</Text>
              {row.value}
            </View>
          ))}
        </View>
      </View>

      <Button
        variant="brand"
        className="h-12 rounded-xl"
        onPress={handleSend}
        disabled={isSendLoading || isBridgePaymasterRecipient || isRecipientUnconfirmed}
      >
        <Key />
        <Text className="text-base font-bold">{getButtonText()}</Text>
        {isSendLoading && <ActivityIndicator color="black" />}
      </Button>

      <NeedHelp />
      {totpModal}
    </View>
  );
};

export default SendReview;
