/**
 * QrPayScan — Scan to Pay's camera, inside the Send drawer.
 *
 * Fullscreen through React Native's Modal, like the recipient scanner, so the
 * drawer's padding doesn't box the camera in. Everything that happens over the
 * camera — "Reading code…", a code that can't be paid — is drawn inside that
 * Modal too: the app's own sheets would open underneath it.
 */

import React, { useCallback, useEffect } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useCameraPermissions } from 'expo-camera';
import { AlertCircle } from 'lucide-react-native';

import QRScannerCamera from '@/components/QRScanner/QRScannerCamera.native';
import QRScannerPermission from '@/components/QRScanner/QRScannerPermission.native';
import { RailChips, RailFlag } from '@/components/Send/QrPay/QrPayRail';
import { useQrPayCodeReader } from '@/components/Send/QrPay/useQrPayCodeReader';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { useQRScanner } from '@/hooks/useQRScanner';
import { track } from '@/lib/analytics';
import { QR_PAY_RAIL_NAMES } from '@/lib/qr/emvco';
import { QR_PAY_RAILS_LINE } from '@/lib/transfiErrors';
import { useQrPayStore } from '@/store/useQrPayStore';
import { useQRScannerStore } from '@/store/useQRScannerStore';
import { useSendStore } from '@/store/useSendStore';

const QrPayScan: React.FC = () => {
  const [permission, requestPermission] = useCameraPermissions();
  const setModal = useSendStore(state => state.setModal);
  const { state, readCode, chooseCurrency, retry, scanAgain, cancel } = useQrPayCodeReader();

  const { handleBarcodeScan, flashEnabled, toggleFlash } = useQRScanner({
    mode: 'merchant',
    autoNavigate: false,
    onMerchantCode: code => void readCode(code),
  });

  const handleClose = useCallback(() => {
    cancel();
    useQrPayStore.getState().reset();
    setModal(useSendStore.getState().recipientModal);
  }, [cancel, setModal]);

  const handleScanAgain = useCallback(() => {
    // The same code inside the duplicate window would otherwise be ignored.
    useQRScannerStore.getState().reset();
    scanAgain();
  }, [scanAgain]);

  // A code read by the recipient scanner, waiting behind the KYC gate. Taken
  // out of the store as it is read, so this runs it once.
  useEffect(() => {
    const pending = useQrPayStore.getState().pendingCode;
    if (!pending) return;
    useQrPayStore.getState().setPendingCode(null);
    void readCode(pending);
  }, [readCode]);

  useEffect(() => {
    track(TRACKING_EVENTS.QR_SCANNER_OPENED, { mode: 'merchant', context: 'modal' });
    return () => {
      track(TRACKING_EVENTS.QR_SCANNER_CLOSED, { mode: 'merchant', context: 'modal' });
    };
  }, []);

  const renderOverlay = () => {
    if (state.kind === 'reading') {
      return (
        <View style={styles.center} pointerEvents="none">
          <View className="flex-row items-center gap-2 rounded-full bg-black/60 px-4 py-2">
            <ActivityIndicator size="small" color="#94F27F" />
            <Text className="text-sm font-semibold text-white">Reading code…</Text>
          </View>
        </View>
      );
    }
    if (state.kind === 'choose_currency') {
      return (
        <Sheet>
          <Text className="text-center text-lg font-bold">Which rail is this test code for?</Text>
          <Text className="text-center text-sm text-muted-foreground">
            Sandbox codes don’t name a currency.
          </Text>
          <View className="gap-2">
            {state.currencies.map(currency => (
              <Button
                key={currency}
                variant="secondary"
                className="h-12 rounded-2xl"
                onPress={() => chooseCurrency(currency)}
              >
                <View className="flex-row items-center gap-2">
                  <RailFlag currency={currency} />
                  <Text className="text-base font-semibold">
                    {QR_PAY_RAIL_NAMES[currency] ?? currency} · {currency}
                  </Text>
                </View>
              </Button>
            ))}
          </View>
          <Button variant="ghost" className="h-12 rounded-2xl" onPress={handleScanAgain}>
            <Text className="text-base font-semibold">Cancel</Text>
          </Button>
        </Sheet>
      );
    }
    if (state.kind === 'problem') {
      const { problem } = state;
      return (
        <Sheet>
          <View className="items-center gap-3">
            <View className="h-12 w-12 items-center justify-center rounded-full bg-white/5">
              <AlertCircle size={26} color="#FFD151" />
            </View>
            <Text className="text-center text-lg font-bold">{problem.title}</Text>
            <Text className="text-center text-sm text-muted-foreground">{problem.body}</Text>
          </View>
          <View className="gap-2.5">
            <Button
              variant="brand"
              className="h-12 rounded-xl"
              onPress={problem.primary === 'try_again' ? retry : handleScanAgain}
            >
              <Text className="text-base font-bold text-black">
                {problem.primary === 'try_again' ? 'Try again' : 'Scan again'}
              </Text>
            </Button>
            <Button variant="secondary" className="h-12 rounded-2xl" onPress={handleClose}>
              <Text className="text-base font-semibold">Close</Text>
            </Button>
          </View>
        </Sheet>
      );
    }
    return null;
  };

  const renderContent = () => {
    if (!permission) {
      return (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#94F27F" />
          <Text className="mt-4 text-center text-base text-white/70">Initializing camera...</Text>
        </View>
      );
    }
    if (!permission.granted) {
      return (
        <QRScannerPermission
          canAskAgain={permission.canAskAgain}
          onRequestPermission={requestPermission}
          onClose={handleClose}
        />
      );
    }
    return (
      <QRScannerCamera
        title="Scan to pay"
        helperText={`Point at a ${QR_PAY_RAILS_LINE.replace(' and ', ' or ')} code`}
        flashEnabled={flashEnabled}
        // Held still while a code is read or its problem is shown.
        onBarcodeScanned={state.kind === 'scanning' ? handleBarcodeScan : () => undefined}
        onToggleFlash={toggleFlash}
        onClose={handleClose}
        footerAccessory={<RailChips />}
      >
        {renderOverlay()}
      </QRScannerCamera>
    );
  };

  return (
    <Modal
      visible
      animationType="fade"
      presentationStyle="fullScreen"
      statusBarTranslucent
      onRequestClose={handleClose}
    >
      <View style={styles.container}>{renderContent()}</View>
    </Modal>
  );
};

/** A bottom sheet over the camera, with a shade behind it. */
const Sheet = ({ children }: { children: React.ReactNode }) => (
  <View style={StyleSheet.absoluteFill}>
    <Pressable style={styles.shade} accessible={false} />
    <View className="absolute bottom-0 left-0 right-0 gap-5 rounded-t-3xl bg-[#171718] px-5 pb-10 pt-6">
      {children}
    </View>
  </View>
);

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'black',
  },
  center: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
  },
  shade: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
});

export default QrPayScan;
