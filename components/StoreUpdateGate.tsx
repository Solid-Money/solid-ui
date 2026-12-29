import { useEffect, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { APP_STORE_URL, PLAY_STORE_URL } from '@/constants/appStores';
import { useStoreUpdateRequired } from '@/hooks/useStoreUpdateRequired';
import { useStoreUpdateGateStore } from '@/store/useStoreUpdateGateStore';

/**
 * Covers the whole app with "Update Solid" when this build is older than the
 * minimum version an admin set (see `lib/appVersion`). Unlike `OtaUpdateGate`
 * there is no way past it: the fix this build lacks can only come from the
 * store, and the minimum is only set once that version is live there.
 *
 * Mount once, last in the root tree so it sits above every screen, sheet and
 * the OTA gate, and only on native. A native `Modal` would still show above
 * it, so it says it is up (`useStoreUpdateGateStore`) and the hosts that open
 * one on their own stay closed.
 */
export default function StoreUpdateGate() {
  const { required, platform } = useStoreUpdateRequired();
  const setBlocking = useStoreUpdateGateStore(state => state.setBlocking);
  const [openFailed, setOpenFailed] = useState(false);

  useEffect(() => {
    setBlocking(required);
    return () => setBlocking(false);
  }, [required, setBlocking]);

  if (!required) return null;

  const storeName = platform === 'android' ? 'Google Play' : 'the App Store';
  // Rejects when no app can open the link or the person backs out of the
  // chooser: say so and keep the gate, so Update can be pressed again.
  const openStore = async () => {
    setOpenFailed(false);
    try {
      await Linking.openURL(platform === 'android' ? PLAY_STORE_URL : APP_STORE_URL);
    } catch {
      setOpenFailed(true);
    }
  };

  return (
    <View style={StyleSheet.absoluteFill} className="z-50 bg-background">
      <SafeAreaView edges={['bottom']} className="flex-1">
        <View className="min-h-0 flex-1">
          <View className="min-h-0 shrink" style={{ width: '100%', aspectRatio: 375 / 480 }}>
            <Image
              source={require('@/assets/images/app-update-hero.png')}
              style={StyleSheet.absoluteFill}
              contentFit="contain"
              contentPosition="top"
            />
          </View>

          <View className="-mt-1.5 shrink-0 items-center gap-4 px-7">
            <View className="flex-row items-center gap-[7px] rounded-full bg-brand/15 py-1.5 pl-2.5 pr-3">
              <View className="h-1.5 w-1.5 rounded-full bg-brand" />
              <Text className="text-xs font-semibold uppercase leading-4 tracking-[0.72px] text-brand">
                Update required
              </Text>
            </View>
            <Text className="max-w-[319px] text-center text-[30px] font-medium leading-[30px] tracking-[-0.9px]">
              Update Solid to continue
            </Text>
            <Text className="max-w-[300px] text-center text-base leading-5 text-white/70">
              {`This version is no longer supported. Get the latest from ${storeName} to keep earning, spending and moving. Your funds are safe.`}
            </Text>
          </View>
        </View>

        <View className="gap-2 px-[18px] pb-4 pt-10">
          {openFailed && (
            <Text className="text-center text-sm text-red-400">
              {`Couldn't open ${storeName}. Try again, or open it yourself and search for Solid.`}
            </Text>
          )}
          <Button
            variant="brand"
            className="h-12 w-full rounded-full"
            onPress={() => void openStore()}
          >
            <Text className="text-base font-semibold">Update</Text>
          </Button>
        </View>
      </SafeAreaView>
    </View>
  );
}
