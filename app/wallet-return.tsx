import { Platform, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Redirect, useRouter } from 'expo-router';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { path } from '@/constants/path';

/**
 * Where Wirex's Google Pay checkout sends people back to: the "Return to the
 * app" link of its result screen (`lib/walletTopUpReturn.ts`).
 *
 * In the Android app the link never opens this screen: `redirectSystemPath`
 * keeps it for the top-up screen still open underneath, and a cold start from it
 * opens home. A browser lands here only when the link did not open the app (it
 * is not installed, or the link was opened somewhere else), so this page just
 * points back: the top-up's progress lives in the app, not in the link.
 */
export default function WalletReturn() {
  const router = useRouter();

  if (Platform.OS !== 'web') return <Redirect href={path.HOME} />;

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="flex-1 items-center justify-center gap-6 px-6">
        <View className="items-center gap-2">
          <Text className="text-center text-2xl font-bold text-primary">
            Back to Solid to finish
          </Text>
          <Text className="max-w-md text-center text-base text-muted-foreground">
            Open the Solid app to see how your top-up is going. It shows in your activity once
            it&apos;s done.
          </Text>
        </View>
        <Button
          className="h-14 w-full max-w-xs rounded-full"
          variant="brand"
          onPress={() => router.replace(path.HOME)}
        >
          <Text className="text-base font-bold text-primary-foreground">Go to Solid</Text>
        </Button>
      </View>
    </SafeAreaView>
  );
}
