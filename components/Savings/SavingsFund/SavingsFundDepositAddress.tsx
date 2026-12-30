import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ImageSourcePropType, Pressable, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { ChevronDown, ChevronRight } from 'lucide-react-native';

// The fund-flow list primitives are shared with the card funding flow.
import CardFundGroup from '@/components/Card/CardFund/CardFundGroup';
import CardFundRow from '@/components/Card/CardFund/CardFundRow';
import CopyToClipboard from '@/components/CopyToClipboard';
import DepositFeeNotice from '@/components/DepositOption/DepositFeeNotice';
import UnsupportedExchangeWarning from '@/components/DepositOption/UnsupportedExchangeWarning';
import {
  getSavingsFundNetworks,
  getSavingsFundToken,
  SAVINGS_FUND_ESTIMATED_TIME,
  SAVINGS_FUND_LEARN_URL,
} from '@/components/Savings/SavingsFund/constants';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useCardProvider } from '@/hooks/useCardProvider';
import { useDetectedDirectDeposit } from '@/hooks/useDetectedDirectDeposit';
import { openHelpLink } from '@/lib/help/links';
import { DetectedDirectDepositResponse } from '@/lib/types';
import { eclipseAddress } from '@/lib/utils';

/** Design caps the QR at 259px; below that it tracks the card width. */
const QR_MAX_SIZE = 259;
const NETWORK_ICON_STYLE = { width: 36, height: 36, borderRadius: 18 };

type SavingsFundDepositAddressProps = {
  /** Deposit address for the selected token + chain. Undefined while loading. */
  address?: string;
  symbol: string;
  chainId: number;
  /** The address request failed — the screen offers a retry instead of a spinner. */
  hasError?: boolean;
  /** Re-runs the address request for the network already chosen. */
  onRetry?: () => void;
  /** Returns to network selection — the chevron on the network summary row. */
  onChangeNetwork: () => void;
  /**
   * Fired once the backend sees a transfer land on this address (as early as the
   * `received` step). The modal closes and hands the user to the activity screen.
   */
  onDepositDetected?: (clientTxId: string) => void;
};

/**
 * Step 3 of the savings funding flow — the deposit address, QR and network
 * summary, polling for the deposit so the user is handed to its progress screen
 * the moment the transfer is seen on chain.
 */
const SavingsFundDepositAddress = ({
  address,
  symbol,
  chainId,
  hasError,
  onRetry,
  onChangeNetwork,
  onDepositDetected,
}: SavingsFundDepositAddressProps) => {
  const [copied, setCopied] = useState(false);
  const [qrSize, setQrSize] = useState(QR_MAX_SIZE);

  const handleDetected = useCallback(
    (deposit: DetectedDirectDepositResponse) => {
      if (deposit.clientTxId) onDepositDetected?.(deposit.clientTxId);
    },
    [onDepositDetected],
  );

  // Polling only runs once there is an address to watch, so the status chip
  // below has to follow the same condition - it used to claim it was scanning
  // while no address existed and nothing was being polled.
  const isScanning = !!address;

  const { isDetected } = useDetectedDirectDeposit({
    enabled: isScanning,
    destinationType: 'PROTOCOL',
    onDetected: handleDetected,
  });

  const network = useMemo(
    () => getSavingsFundNetworks(symbol).find(item => item.chainId === chainId),
    [symbol, chainId],
  );
  const vaultToken = getSavingsFundToken(symbol).vaultToken;
  const { provider } = useCardProvider();

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  const handleCopy = useCallback(async () => {
    if (!address) return;
    await Clipboard.setStringAsync(address);
    setCopied(true);
  }, [address]);

  return (
    <View className="gap-y-4">
      <View className="items-center gap-y-3 rounded-[15px] bg-card px-4 py-6">
        <View className="flex-row items-center justify-center">
          <Text className="text-lg font-medium text-white">
            {address ? eclipseAddress(address, 7, 5) : '—'}
          </Text>
          {address ? (
            <CopyToClipboard
              text={address}
              className="h-8 w-8 bg-transparent web:hover:bg-transparent web:active:bg-transparent"
              iconClassName="text-white"
            />
          ) : null}
        </View>

        <View
          className="w-full items-center justify-center overflow-hidden rounded-xl"
          style={{ height: qrSize }}
          onLayout={event =>
            setQrSize(Math.min(Math.round(event.nativeEvent.layout.width), QR_MAX_SIZE))
          }
        >
          {address ? (
            <QRCode
              value={address}
              size={qrSize}
              color="white"
              backgroundColor="#1C1C1C"
              logo={network?.icon as ImageSourcePropType}
              logoSize={Math.round(qrSize * 0.22)}
              logoBorderRadius={Math.round(qrSize * 0.11)}
              logoBackgroundColor="transparent"
            />
          ) : hasError ? (
            <View className="items-center gap-y-3 px-6">
              <Text className="text-center text-sm text-white/70">
                Could not load the deposit address.
              </Text>
              <Button
                variant="secondary"
                className="h-10 rounded-full px-6"
                onPress={onRetry}
                disabled={!onRetry}
              >
                <Text className="text-sm font-semibold">Try again</Text>
              </Button>
            </View>
          ) : (
            <ActivityIndicator color="white" />
          )}
        </View>

        {isScanning ? (
          <View className="flex-row items-center gap-x-2 rounded-[18px] bg-[#333333] px-4 py-2">
            <Text className="text-sm leading-4 text-white">
              {isDetected ? 'Deposit detected' : 'Scanning for deposits'}
            </Text>
            <ActivityIndicator color="white" size="small" />
          </View>
        ) : null}
      </View>

      <Text className="text-center text-sm text-white/70">
        {`Send ${symbol} on ${network?.name ?? 'the selected network'} — it is deposited into savings as ${vaultToken}.`}
      </Text>

      <DepositFeeNotice
        product="savings"
        provider={provider}
        chainId={chainId}
        symbol={symbol}
        vaultToken={vaultToken}
      />

      <Pressable
        className="flex-row items-center justify-center gap-x-1 web:hover:opacity-70"
        onPress={() => openHelpLink(SAVINGS_FUND_LEARN_URL)}
      >
        <Text className="text-sm text-white">Learn about deposits</Text>
        <ChevronRight color="white" size={16} />
      </Pressable>

      <CardFundGroup>
        <CardFundRow
          icon={
            network?.icon ? (
              <Image source={network.icon} style={NETWORK_ICON_STYLE} contentFit="cover" />
            ) : (
              <View style={NETWORK_ICON_STYLE} />
            )
          }
          title={network?.name ?? ''}
          chips={[SAVINGS_FUND_ESTIMATED_TIME]}
          chipsPosition="inline"
          trailing={<ChevronDown color="white" size={20} />}
          onPress={onChangeNetwork}
        />
      </CardFundGroup>

      <Button
        variant="brand"
        className="h-12 w-full rounded-full"
        onPress={handleCopy}
        disabled={!address}
      >
        <Text className="text-base font-bold text-black">
          {copied ? 'Address copied' : 'Copy address'}
        </Text>
      </Button>

      <UnsupportedExchangeWarning />
    </View>
  );
};

export default SavingsFundDepositAddress;
