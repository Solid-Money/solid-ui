import React, { useState } from 'react';
import { Control } from 'react-hook-form';
import { ActivityIndicator, Pressable, View } from 'react-native';
import Toast from 'react-native-toast-message';
import { Image } from 'expo-image';
import { Address } from 'viem';
import { useShallow } from 'zustand/react/shallow';

import Key from '@/assets/images/key';
import Wallet from '@/assets/images/wallet';
import NeedHelp from '@/components/NeedHelp';
import SendTokenIcon from '@/components/Send/SendTokenIcon';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Text } from '@/components/ui/text';
import { getBridgeChain } from '@/constants/bridge';
import { CHAIN_NAMES } from '@/constants/chains';
import { SEND_MODAL } from '@/constants/modals';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { useActivity } from '@/hooks/useActivity';
import { AddressBookFormData, useAddressBook } from '@/hooks/useAddressBook';
import { useIsContract } from '@/hooks/useIsContract';
import useSend from '@/hooks/useSend';
import { useTotp } from '@/hooks/useTotp';
import { track } from '@/lib/analytics';
import { sanitizeTechnicalMessage, showFailureSheet } from '@/lib/errors';
import getTokenIcon from '@/lib/getTokenIcon';
import { isProtocolAddress, PROTOCOL_ADDRESS_RECIPIENT_ERROR } from '@/lib/protocolAddresses';
import { getExpectedRecipientChainId } from '@/lib/sendRecipients';
import { Status, TokenType } from '@/lib/types';
import { cn, eclipseAddress, formatNumber } from '@/lib/utils';
import { sendNetworkName, sendNetworkNotice, sendTokenSymbol } from '@/lib/utils/sendTokenDisplay';
import { getChain } from '@/lib/wagmi';
import { useSendStore } from '@/store/useSendStore';

import ContractAddressWarning from './ContractAddressWarning';
import SaveContact from './SaveContact';
import { formatTokenFiatValue, useSoEurPricingFor } from './tokenFiatValue';

const chainName = (chainId: number) =>
  CHAIN_NAMES[chainId] ?? getChain(chainId)?.name ?? `chain ${chainId}`;

const SendReview: React.FC = () => {
  const {
    selectedToken,
    amount,
    address,
    name,
    recipientChainId,
    setTransaction,
    setModal,
    setName,
  } = useSendStore(
    useShallow(state => ({
      selectedToken: state.selectedToken,
      amount: state.amount,
      address: state.address,
      name: state.name,
      recipientChainId: state.recipientChainId,
      setTransaction: state.setTransaction,
      setModal: state.setModal,
      setName: state.setName,
    })),
  );
  const { activities, refetchAll, initialFetchStatus, retryInitialFetch } = useActivity();
  const {
    control: nameControl,
    watch: watchName,
    handleAddContact,
    errors: nameErrors,
    hasSkipped2fa,
    addressBookQuery: {
      data: addressBook,
      isError: isAddressBookError,
      isFetching: isAddressBookFetching,
      refetch: refetchAddressBook,
    },
  } = useAddressBook({
    defaultAddress: address || '',
    defaultName: name || '',
    optionalName: true,
    onSuccess: () => {
      // Prevent navigation
    },
  });
  // A regular send always executes on the token's chain. When this recipient is
  // known on another network (picked in the bridge flow, a saved contact's, or
  // the last send's), say so and make the user confirm before sending.
  const expectedChainId = getExpectedRecipientChainId(
    address,
    activities,
    addressBook ?? [],
    recipientChainId,
  );
  const isNetworkMismatch =
    !!selectedToken && !!expectedChainId && expectedChainId !== selectedToken.chainId;
  // Without the address book a saved contact's network is unknown, and an empty
  // list would read as "no expected network" and skip the check. Likewise the
  // last send's network needs the first history page: rows already on the
  // device can be stale (a send made elsewhere) or empty on a new device. A
  // picked network needs neither, and a saved contact's network outranks
  // history. Hold Send while what's needed loads; if it fails, offer a retry
  // and make the user confirm the network.
  const isAddressBookMissing = !recipientChainId && !addressBook;
  const savedContactChainId = address
    ? addressBook?.find(entry => entry.walletAddress.toLowerCase() === address.toLowerCase())
        ?.chainId
    : undefined;
  const isHistoryMissing =
    !recipientChainId && !savedContactChainId && initialFetchStatus !== 'success';
  const isAddressBookFailed = isAddressBookMissing && isAddressBookError;
  const isHistoryFailed = isHistoryMissing && initialFetchStatus === 'error';
  const isCheckingRecipient =
    (isAddressBookMissing && !isAddressBookError) ||
    (isHistoryMissing && initialFetchStatus === 'pending');
  const isRecipientCheckFailed = !isCheckingRecipient && (isAddressBookFailed || isHistoryFailed);
  const retryRecipientCheck = () => {
    if (isAddressBookFailed) void refetchAddressBook();
    if (isHistoryFailed) void retryInitialFetch();
  };
  const needsNetworkConfirmation = isNetworkMismatch || isRecipientCheckFailed;
  const [networkConfirmed, setNetworkConfirmed] = useState(false);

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

  const { isVerified: isTotpVerified } = useTotp();

  const isSendLoading = sendStatus === Status.PENDING;
  const isProtocolRecipient = isProtocolAddress(address);
  const showSkip2fa = isTotpVerified && !hasSkipped2fa;
  const isContact = !name || showSkip2fa;

  const getButtonText = () => {
    if (isSendLoading) return 'Sending';
    if (isCheckingRecipient) return 'Checking recipient';
    return 'Send';
  };

  const handleSend = async () => {
    if (!selectedToken || !amount || !address) return;
    if (isCheckingRecipient) return;
    if (needsNetworkConfirmation && !networkConfirmed) return;

    const nameValue = watchName('name');
    const skip2fa = watchName('skip2fa');
    if ((nameValue && nameValue.trim()) || skip2fa) {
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
        ...(isNetworkMismatch ? { expected_chain_id: expectedChainId } : {}),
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
            <Text className="opacity-50">to</Text> {name || eclipseAddress(address)}
          </Text>
        </View>

        {/* The mismatch and failed-check cards below already name the network. */}
        {!needsNetworkConfirmation && (
          <Text className="text-center text-sm opacity-60">{sendNetworkNotice(selectedToken)}</Text>
        )}

        {isProtocolRecipient ? (
          <Text className="text-center text-sm text-red-500">
            {PROTOCOL_ADDRESS_RECIPIENT_ERROR}
          </Text>
        ) : (
          isContract && (
            <ContractAddressWarning chainName={getBridgeChain(selectedToken?.chainId || 1).name} />
          )
        )}

        {isNetworkMismatch && expectedChainId ? (
          <View className="gap-3 rounded-2xl border border-red-500/30 bg-red-500/10 px-5 py-4">
            <Text className="text-base font-bold text-red-400">
              Check the network: this sends on {chainName(selectedToken.chainId)}
            </Text>
            <Text className="text-sm font-medium leading-5 text-red-300">
              {recipientChainId
                ? `You chose ${chainName(expectedChainId)} for this recipient`
                : `Your last send to this address was on ${chainName(expectedChainId)}`}
              , but this sends {sendTokenSymbol(selectedToken)} on{' '}
              {chainName(selectedToken.chainId)}. If the recipient can&apos;t receive on{' '}
              {chainName(selectedToken.chainId)} (exchange deposit addresses often can&apos;t), the
              funds can be lost.
            </Text>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: networkConfirmed }}
              onPress={() => setNetworkConfirmed(value => !value)}
              className="flex-row items-center gap-3"
            >
              <Checkbox checked={networkConfirmed} onCheckedChange={setNetworkConfirmed} />
              <Text className="flex-1 text-sm text-white">
                The recipient can receive {sendTokenSymbol(selectedToken)} on{' '}
                {chainName(selectedToken.chainId)}
              </Text>
            </Pressable>
          </View>
        ) : null}

        {isRecipientCheckFailed ? (
          <View className="gap-3 rounded-2xl border border-red-500/30 bg-red-500/10 px-5 py-4">
            <Text className="text-base font-bold text-red-400">
              Couldn&apos;t check this recipient&apos;s network
            </Text>
            <Text className="text-sm font-medium leading-5 text-red-300">
              {isAddressBookFailed && isHistoryFailed
                ? "Your contacts and recent activity didn't load"
                : isAddressBookFailed
                  ? "Your contacts didn't load"
                  : "Your recent activity didn't load"}
              , so we can&apos;t tell which network this address expects. This sends{' '}
              {sendTokenSymbol(selectedToken)} on {chainName(selectedToken.chainId)}.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={retryRecipientCheck}
              disabled={isAddressBookFetching}
              className="flex-row items-center gap-2 self-start"
            >
              <Text className="text-sm font-semibold text-white underline">
                {isAddressBookFetching ? 'Retrying' : 'Retry'}
              </Text>
              {isAddressBookFetching && <ActivityIndicator size="small" color="white" />}
            </Pressable>
            {!isNetworkMismatch && (
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: networkConfirmed }}
                onPress={() => setNetworkConfirmed(value => !value)}
                className="flex-row items-center gap-3"
              >
                <Checkbox checked={networkConfirmed} onCheckedChange={setNetworkConfirmed} />
                <Text className="flex-1 text-sm text-white">
                  The recipient can receive {sendTokenSymbol(selectedToken)} on{' '}
                  {chainName(selectedToken.chainId)}
                </Text>
              </Pressable>
            )}
          </View>
        ) : null}

        {isContact && (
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
        disabled={
          isSendLoading ||
          isCheckingRecipient ||
          isProtocolRecipient ||
          (needsNetworkConfirmation && !networkConfirmed)
        }
      >
        <Key />
        <Text className="text-base font-bold">{getButtonText()}</Text>
        {(isSendLoading || isCheckingRecipient) && <ActivityIndicator color="black" />}
      </Button>

      <NeedHelp />
      {totpModal}
    </View>
  );
};

export default SendReview;
