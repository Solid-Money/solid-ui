/**
 * QrPayScan — web stub.
 *
 * The scanner is native only, and the Send drawer hides the Scan to Pay tile
 * on web. Should the step be reached anyway (a link, a stale state), it says
 * where to scan instead of showing an empty drawer.
 */

import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useQrPayStore } from '@/store/useQrPayStore';
import { useSendStore } from '@/store/useSendStore';

const QrPayScan = () => {
  const setModal = useSendStore(state => state.setModal);
  return (
    <View className="items-center gap-4 py-6">
      <Text className="text-center text-xl font-semibold">Scan with the Solid app</Text>
      <Text className="text-center text-base text-muted-foreground">
        Scan to Pay uses your phone’s camera. Open Solid on your phone and tap Send, then Scan to
        pay.
      </Text>
      <Button
        variant="secondary"
        className="h-12 w-full rounded-2xl"
        onPress={() => {
          useQrPayStore.getState().reset();
          setModal(useSendStore.getState().recipientModal);
        }}
      >
        <Text className="text-base font-semibold">Back</Text>
      </Button>
    </View>
  );
};

export default QrPayScan;
