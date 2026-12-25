import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, View } from 'react-native';
import { WebView, type WebViewNavigation } from 'react-native-webview';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import {
  cancelDeviceCheck,
  type DeviceCheckChallenge,
  handleDeviceCheckLoadError,
  handleDeviceCheckMessage,
  subscribeDeviceCheck,
} from '@/lib/deviceCheckFallback';
import { useStoreUpdateGateStore } from '@/store/useStoreUpdateGateStore';

/** Turnstile's widget is 300 × 65. */
const WIDGET_WIDTH = 300;
const WIDGET_HEIGHT = 70;

const originOf = (url: string) => {
  const match = /^https:\/\/[^/?#]+/.exec(url);
  return match ? match[0] : url;
};

/**
 * Shows the device check the app falls back on when App Check gives no token
 * (lib/deviceCheckFallback.ts): the web app's device-check page in a WebView,
 * inside a small sheet that says what's happening. Most checks pass on their
 * own in a second or two; when Cloudflare wants the person to tick a box, the
 * sheet asks them to.
 *
 * Mounted once at the root, on iOS and Android only (the web app runs
 * Turnstile itself, lib/botProtection.web.ts). A Modal, so it shows above
 * screens presented modally too.
 */
export function DeviceCheckHost() {
  const [challenge, setChallenge] = useState<DeviceCheckChallenge | null>(null);
  const storeUpdateBlocking = useStoreUpdateGateStore(state => state.blocking);
  // Under the "Update Solid" gate this Modal would cover it, and nothing can
  // be done in the app anyway: the host lets go, which ends an open check
  // with no token, and takes checks again once the gate is gone.
  useEffect(
    () => (storeUpdateBlocking ? undefined : subscribeDeviceCheck(setChallenge)),
    [storeUpdateBlocking],
  );

  if (!challenge || storeUpdateBlocking) return null;
  const { id, url, interactive } = challenge;
  const origin = originOf(url);

  // Only the page itself loads in the top frame; Cloudflare's challenge runs in
  // its own iframe (iOS asks about those too, with isTopFrame false).
  const allowLoad = (request: WebViewNavigation & { isTopFrame?: boolean }) =>
    request.isTopFrame === false ||
    request.url.startsWith(`${origin}/`) ||
    request.url.startsWith('about:');

  return (
    <Modal
      transparent
      visible
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => cancelDeviceCheck(id)}
    >
      <View className="flex-1 items-center justify-center bg-black/60 px-6">
        <View
          className="w-full max-w-sm items-center rounded-2xl bg-card p-5"
          style={{ gap: 12 }}
          testID="device-check-sheet"
        >
          <Text className="text-lg font-semibold">
            {interactive ? 'Confirm you’re a person' : 'Checking your device'}
          </Text>
          <Text className="text-center text-muted-foreground">
            {interactive ? 'Tick the box below to continue.' : 'This usually takes a few seconds.'}
          </Text>
          <View style={{ width: WIDGET_WIDTH, height: WIDGET_HEIGHT }}>
            <WebView
              // A fresh page per challenge: each token is single-use.
              key={id}
              testID="device-check-webview"
              source={{ uri: url }}
              originWhitelist={['https://*', 'about:blank', 'about:srcdoc']}
              onShouldStartLoadWithRequest={allowLoad}
              onMessage={event => handleDeviceCheckMessage(id, event.nativeEvent.data)}
              onError={event => handleDeviceCheckLoadError(id, event.nativeEvent.description)}
              onHttpError={event =>
                handleDeviceCheckLoadError(id, `HTTP ${event.nativeEvent.statusCode}`)
              }
              // Cloudflare's requirements for Turnstile in a WebView: JavaScript,
              // DOM storage and cookies on, the default user agent unchanged.
              javaScriptEnabled
              domStorageEnabled
              thirdPartyCookiesEnabled
              setSupportMultipleWindows={false}
              scrollEnabled={false}
              style={{ backgroundColor: 'transparent' }}
            />
            {!interactive && (
              <View pointerEvents="none" className="absolute inset-0 items-center justify-center">
                <ActivityIndicator size="small" color="#ACACAC" />
              </View>
            )}
          </View>
          <Button variant="ghost" onPress={() => cancelDeviceCheck(id)}>
            <Text>Cancel</Text>
          </Button>
        </View>
      </View>
    </Modal>
  );
}
