import '@/global.css';

import { useCallback, useEffect, useState } from 'react';
import { Appearance, AppState, Platform, StatusBar } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as Font from 'expo-font';
import * as Notifications from 'expo-notifications';
import { Stack, useGlobalSearchParams, usePathname } from 'expo-router';
import Head from 'expo-router/head';
import * as SplashScreen from 'expo-splash-screen';
import { ApolloProvider } from '@apollo/client/react';
import {
  MonaSans_200ExtraLight,
  MonaSans_300Light,
  MonaSans_400Regular,
  MonaSans_500Medium,
  MonaSans_600SemiBold,
  MonaSans_700Bold,
  MonaSans_800ExtraBold,
  MonaSans_900Black,
  useFonts,
} from '@expo-google-fonts/mona-sans';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import NetInfo from '@react-native-community/netinfo';
import { PortalHost } from '@rn-primitives/portal';
import * as Sentry from '@sentry/react-native';
import {
  focusManager,
  MutationCache,
  onlineManager,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import { injectSpeedInsights } from '@vercel/speed-insights';
import { WagmiProvider } from 'wagmi';

import DeferredModalProviders from '@/components/DeferredModalProviders';
import { DeviceCheckHost } from '@/components/DeviceCheckHost';
import AppErrorBoundary from '@/components/ErrorBoundary';
import Intercom from '@/components/Intercom/index';
import { LazyThirdwebProvider } from '@/components/LazyThirdwebProvider';
import LazyWhatsNewModal from '@/components/LazyWhatsNewModal';
import OtaUpdateGate from '@/components/OtaUpdateGate';
import AppOpenStoreReviewTrigger from '@/components/StoreReview/AppOpenStoreReviewTrigger';
import CashbackStoreReviewTrigger from '@/components/StoreReview/CashbackStoreReviewTrigger';
import StoreUpdateGate from '@/components/StoreUpdateGate';
import ThirdwebConnectionBridge from '@/components/ThirdwebConnectionBridge';
import { AppToast } from '@/components/Toast';
import { TurnkeyProvider } from '@/components/TurnkeyProvider';
import { path } from '@/constants/path';
import { getInfoClient } from '@/graphql/clients';
import { useAttributionInitialization } from '@/hooks/useAttributionInitialization';
import { useDimension } from '@/hooks/useDimension';
import { useInstallReferrerCapture } from '@/hooks/useInstallReferrerCapture';
import { usePushNotifications } from '@/hooks/usePushNotifications';
import { useTrackingTransparency } from '@/hooks/useTrackingTransparency';
import { useTrackUserPlatform } from '@/hooks/useTrackUserPlatform';
import { useWhatsNew } from '@/hooks/useWhatsNew';
import { initAnalytics, track, trackPostHogScreen, trackScreen } from '@/lib/analytics';
import { startBotProtection } from '@/lib/botProtection';
import {
  EXPO_PUBLIC_ENVIRONMENT,
  EXPO_PUBLIC_SENTRY_DSN,
  EXPO_PUBLIC_SENTRY_RELEASE,
  isProduction,
} from '@/lib/config';
import {
  handleMutationError,
  handleQueryError,
  handleQuerySuccess,
} from '@/lib/errors/queryErrors';
import { installHomeLoadTiming } from '@/lib/homeLoadTiming';
import { guardHomeSnapshotOwner } from '@/lib/homeSnapshot';
import { configureObserve, markAppInteractive, withObserve } from '@/lib/observe';
import { pushNotificationData } from '@/lib/pushNotificationData';
import {
  clearPersistedQueryCacheOnFatalError,
  persistQueryCache,
  restoreQueryCache,
} from '@/lib/queryPersistence';
import { markStartup } from '@/lib/startupTiming';
import { isSupportChatFocused, SUPPORT_PUSH_TYPE } from '@/lib/support/focus';
import { installDevLog } from '@/lib/telemetry/devLogSink';
import { installShownErrorReporter } from '@/lib/telemetry/installShownErrorReporter';
import { installToastReporter } from '@/lib/telemetry/installToastReporter';
import { setCurrentScreen } from '@/lib/telemetry/reportError';
import { getSentryUser, installSentryUserSync } from '@/lib/telemetry/sentryUser';
import { ensureFreshAccessToken } from '@/lib/utils';
import { isCancelledByUser } from '@/lib/utils/passkeyErrors';
import { redactSecretsDeep } from '@/lib/utils/userFacingError';
import { config } from '@/lib/wagmi';
import { useAttributionStore } from '@/store/useAttributionStore';
import { useStoreUpdateGateStore } from '@/store/useStoreUpdateGateStore';
import { useUserStore } from '@/store/useUserStore';
import { useWhatsNewStore } from '@/store/useWhatsNewStore';

import type { ErrorBoundaryProps } from 'expo-router';

Sentry.init({
  // GlitchTip (self-hosted, Sentry-protocol compatible). Empty DSN = reporting off.
  dsn: EXPO_PUBLIC_SENTRY_DSN,
  enabled: !!EXPO_PUBLIC_SENTRY_DSN && !__DEV__,
  environment: EXPO_PUBLIC_ENVIRONMENT || 'development',
  debug: false,

  // Web ships an explicit `solid-ui@<sha>` release that the build's source map
  // upload matches. Native leaves release/dist undefined so the SDK derives
  // `<bundleId>@<version>+<build>`, which is what the Expo plugin uploads under.
  ...(EXPO_PUBLIC_SENTRY_RELEASE ? { release: EXPO_PUBLIC_SENTRY_RELEASE } : {}),

  // No default PII (IP address, headers, cookies): this is a financial app.
  // The signed-in user is attached explicitly instead — backend user id and
  // username, never the email — by lib/telemetry/sentryUser.
  sendDefaultPii: false,

  // GlitchTip is error tracking only. Tracing, profiling, replay, user
  // feedback and attachments are either unimplemented server-side or
  // deliberately out of scope — every one of them would be dropped on ingest
  // while still costing bandwidth and battery on the client.
  //
  //   - tracing/profiling: disabled (sample rate 0)
  //   - session tracking:  unsupported by GlitchTip, must be off
  //   - replay:            lives in Amplitude, not here
  tracesSampleRate: 0,
  enableAutoSessionTracking: false,

  // Error Filtering
  ignoreErrors: [
    'Network request failed',
    'NetworkError',
    'Failed to fetch',
    'AbortError',
    'Non-serializable values were found in the navigation state',
  ],

  // Breadcrumbs
  maxBreadcrumbs: 100,
  // viem error messages embed the failing RPC URL, and our bundler URLs carry the
  // Pimlico API key in the query string — so a logged or captured user-operation
  // failure would ship the key to Sentry verbatim. Scrub credentials from every
  // breadcrumb and event before it leaves the device.
  beforeBreadcrumb(breadcrumb) {
    if (breadcrumb.category === 'console' && breadcrumb.level === 'debug') {
      return null;
    }
    return redactSecretsDeep(breadcrumb);
  },

  beforeSend(event, hint) {
    // Deliberately no environment gate here. Staging and production report to
    // the same GlitchTip project and are told apart by `environment`; dropping
    // non-production events is what made staging unverifiable before.
    if (event.request?.cookies) {
      delete event.request.cookies;
    }
    // Some captures still pass `user: { id: suborgId }` inline, which replaces
    // the scope's user for that event. The signed-in backend user id wins, so
    // every event from one person is filed under the same id.
    const signedInUser = getSentryUser();
    if (signedInUser) {
      event.user = { ...event.user, ...signedInUser };
    }
    // A dismissed passkey prompt is the person's choice, not a failure, but
    // several places still capture it as an error, the transaction hooks
    // among them, which rethrow it as `User cancelled transaction`.
    if (event.level === 'error' && isCancelledByUser(hint?.originalException)) {
      event.level = 'info';
    }
    return redactSecretsDeep(event);
  },

  // Default integrations only. Anything added here must be something GlitchTip
  // actually ingests.
  integrations: [],
});

// EAS Observe: native-side startup/performance metric collection begins at
// launch, so configure dispatching before the app renders.
configureObserve();

// Admin Errors page: failures the shared error path (lib/errors) shows without
// a Ref, and error toasts it did not show, are reported from here on (inert in
// dev builds), and GlitchTip follows the signed-in user. Installed before the
// app renders.
installShownErrorReporter();
installToastReporter();
installSentryUserSync();
// Developer-only diagnostics (lib/telemetry/devLog) go to GlitchTip and Amplitude from here on.
installDevLog();

export function ErrorBoundary(props: ErrorBoundaryProps) {
  return <AppErrorBoundary {...props} />;
}

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async notification => {
      // A support reply the user is already reading in the chat gets no banner.
      const quiet =
        pushNotificationData(notification.request)?.type === SUPPORT_PUSH_TYPE &&
        isSupportChatFocused();
      return {
        shouldShowAlert: !quiet,
        shouldPlaySound: !quiet,
        shouldSetBadge: true,
        shouldShowBanner: !quiet,
        shouldShowList: !quiet,
      };
    },
  });
}

// Keep the splash screen visible while we fetch resources
SplashScreen.preventAutoHideAsync();

// Set the animation options - instant hide, no fade
SplashScreen.setOptions({
  duration: 0,
  fade: false,
});

// WhatsNew wrapper component - must be inside QueryClientProvider
// since useWhatsNew uses React Query hooks.
// Note: Only rendered when hasSelectedUser is true (see conditional render below)
// Uses LazyWhatsNewModal to keep both What's New formats out of the main bundle
function WhatsNewWrapper() {
  const pathname = usePathname();
  const isHomeReady = useWhatsNewStore(state => state.isHomeReady);
  const { whatsNew, isVisible, initialStep, closeWhatsNew, abandonWhatsNew } = useWhatsNew(
    pathname === path.HOME && isHomeReady,
  );
  // Its Modal would show above the "Update Solid" gate. Held closed rather
  // than dismissed, it isn't marked as seen, so it shows once the app is updated.
  const storeUpdateBlocking = useStoreUpdateGateStore(state => state.blocking);

  if (!whatsNew) return null;

  return (
    <LazyWhatsNewModal
      whatsNew={whatsNew}
      isOpen={isVisible && !storeUpdateBlocking}
      onClose={closeWhatsNew}
      initialStep={initialStep}
      onFailed={abandonWhatsNew}
    />
  );
}

function WhatsNewRouteGate() {
  const { notificationPermission } = useGlobalSearchParams();
  return notificationPermission === 'open' ? null : <WhatsNewWrapper />;
}

function RouteTracking({ analyticsReady }: { analyticsReady: boolean }) {
  const pathname = usePathname();
  const params = useGlobalSearchParams();

  useEffect(() => {
    // Wait for the analytics SDK so the first page view has the configured endpoint.
    if (analyticsReady) trackScreen(pathname, params);
  }, [pathname, params, analyticsReady]);

  // Once the ad they came from is known, which goes with it.
  const attributionReady = useAttributionStore(state => state._hasHydrated);
  useEffect(() => {
    if (attributionReady) trackPostHogScreen(pathname);
  }, [pathname, attributionReady]);

  useEffect(() => {
    setCurrentScreen(pathname);
  }, [pathname]);

  return null;
}

// On native, React Query's focus and online managers have no default wiring:
// `refetchOnWindowFocus` listens to `visibilitychange` (web-only) and
// `refetchOnReconnect` has no transport to detect connectivity. Without this
// bridge, a query with `refetchOnWindowFocus: true` (e.g. tokenBalances)
// never fires when the app returns from background, and queries don't recover
// after a network drop. Wire AppState → focusManager and NetInfo → onlineManager.
if (Platform.OS !== 'web') {
  focusManager.setEventListener(handleFocus => {
    const subscription = AppState.addEventListener('change', status => {
      handleFocus(status === 'active');
    });
    return () => subscription.remove();
  });

  onlineManager.setEventListener(setOnline => {
    return NetInfo.addEventListener(state => {
      setOnline(!!state.isConnected);
    });
  });
}

export const queryClient = new QueryClient({
  // Global error handling (lib/errors/queryErrors.ts): a toast when a background
  // refresh fails, and the shared failure UI for mutations that opt in via meta.
  queryCache: new QueryCache({ onError: handleQueryError, onSuccess: handleQuerySuccess }),
  mutationCache: new MutationCache({ onError: handleMutationError }),
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      staleTime: 5 * 60 * 1000, // 5 minutes - data considered fresh
      gcTime: 10 * 60 * 1000, // 10 minutes - garbage collect unused queries
      retry: 2,
    },
  },
});

// Before the first render, so a returning user's home draws their last balances
// instead of skeletons, then refreshes them in place. See lib/queryPersistence.
restoreQueryCache(queryClient);
persistQueryCache(queryClient);
clearPersistedQueryCacheOnFatalError();
// The last balances home showed, drawn while live ones load; dropped when the account changes.
guardHomeSnapshotOwner();
// Times how long home waits for balances on launches and returns to the app, and what it
// waits on (lib/homeLoadTiming).
installHomeLoadTiming(queryClient);

// Start renewing an expired session now, while the bundle finishes loading, so
// the first requests go out with a valid token instead of failing with 401.
void ensureFreshAccessToken();

// Start App Check now (native only; no token is fetched), so its App Attest /
// Play Integrity provider is in place before sign-up or recovery asks for one.
startBotProtection();

function RootLayout() {
  const [appIsReady, setAppIsReady] = useState(false);
  const [splashScreenHidden, setSplashScreenHidden] = useState(false);
  const [analyticsReady, setAnalyticsReady] = useState(false);

  // thirdweb (external-wallet connect) is desktop-only; keep it off native and
  // web-mobile so it doesn't block first paint or run its hooks there.
  const { isDesktop } = useDimension();

  const hasSelectedUser = useUserStore(state => state.users.some(u => u.selected));

  // Initialize attribution tracking automatically (handles web and mobile)
  useAttributionInitialization();
  // Android: an invite link's code, carried through the Play Store install.
  useInstallReferrerCapture();

  // Push notification lifecycle: token refresh + notification tap handling
  usePushNotifications();

  // Record platform (ios/android/web) on the user once per session
  useTrackUserPlatform();

  // App Tracking Transparency (iOS only)
  const {
    isReady: attReady,
    hasChecked: attChecked,
    isTrackingAllowed,
    status: attStatus,
    requestPermission,
  } = useTrackingTransparency();

  useEffect(() => {
    if (!splashScreenHidden) return;
    if (Platform.OS === 'ios' && !attReady) return;

    initAnalytics(isTrackingAllowed)
      .catch(e => console.warn('Analytics init error:', e))
      .finally(() => setAnalyticsReady(true));
  }, [splashScreenHidden, attReady, isTrackingAllowed]);

  useEffect(() => {
    if (!splashScreenHidden || !attChecked) return;
    if (Platform.OS !== 'ios' || attStatus !== 'undetermined') return;

    const timer = setTimeout(async () => {
      const granted = await requestPermission();
      track('ATT_Response', { status: granted ? 'granted' : 'denied' });
    }, 5000);

    return () => clearTimeout(timer);
  }, [splashScreenHidden, attChecked, attStatus, requestPermission]);

  // Load only critical font weights to speed up FCP
  // Regular (400) and SemiBold (600) cover most UI text
  const [criticalFontsLoaded, fontError] = useFonts({
    MonaSans_400Regular,
    MonaSans_600SemiBold,
  });

  // Load remaining font weights after first paint (deferred)
  useEffect(() => {
    if (criticalFontsLoaded) {
      // Defer non-critical font loading to not block render
      Font.loadAsync({
        MonaSans_200ExtraLight,
        MonaSans_300Light,
        MonaSans_500Medium,
        MonaSans_700Bold,
        // The bundled font's underline thickness is 320/1000 em (6.4pt at 20pt).
        // This identical-glyph variant uses 50/1000 em for the cashback links
        // and the rewards help "How to earn points?" link.
        SolidLink_700Bold: require('@/assets/fonts/SolidLink-Bold.ttf'),
        MonaSans_800ExtraBold,
        MonaSans_900Black,
      }).catch(e => console.warn('Error loading secondary fonts:', e));
    }
  }, [criticalFontsLoaded]);
  useEffect(() => {
    // Only run on Web and only in production
    if (Platform.OS === 'web' && isProduction) {
      injectSpeedInsights();
    }
  }, []);

  useEffect(() => {
    async function prepare() {
      try {
        // Pre-load fonts, make any API calls you need to do here
        // await Font.loadAsync(Entypo.font);

        if (Platform.OS !== 'web') {
          Appearance.setColorScheme('dark');
        }

        // Add any additional initialization here
        // await initializeApp();
      } catch (e) {
        console.warn('Error during app initialization:', e);
      } finally {
        // Tell the application to render
        setAppIsReady(true);
      }
    }

    prepare();
  }, []);

  const onLayoutRootView = useCallback(async () => {
    if (appIsReady && !splashScreenHidden) {
      // This tells the splash screen to hide immediately! If we call this after
      // `setAppIsReady`, then we may see a blank screen while the app is
      // loading its initial state and rendering its first pixels. So instead,
      // we hide the splash screen once we know the root view has already
      // performed layout.
      markStartup('firstLayout');
      try {
        await SplashScreen.hideAsync();
        markStartup('splashHidden');
        setSplashScreenHidden(true);
      } catch (error) {
        console.warn('Error hiding splash screen:', error);
      }
    }
  }, [appIsReady, splashScreenHidden]);

  // EAS Observe: record time-to-interactive once the splash screen is gone
  // and the first real frame is visible.
  useEffect(() => {
    if (splashScreenHidden) {
      markAppInteractive();
    }
  }, [splashScreenHidden]);

  useEffect(() => {
    if (fontError) {
      console.error('Error loading fonts:', fontError);
    }
  }, [fontError]);

  const app = appIsReady && criticalFontsLoaded && (
    <SafeAreaProvider style={{ flex: 1 }}>
      {Platform.OS === 'android' && (
        <StatusBar translucent backgroundColor="transparent" barStyle="light-content" />
      )}
      <TurnkeyProvider>
        <LazyThirdwebProvider enabled={isDesktop}>
          {isDesktop && <ThirdwebConnectionBridge />}
          <WagmiProvider config={config}>
            <QueryClientProvider client={queryClient}>
              <ApolloProvider client={getInfoClient()}>
                <Intercom>
                  <GestureHandlerRootView style={{ flex: 1 }} onLayout={onLayoutRootView}>
                    <BottomSheetModalProvider>
                      {Platform.OS === 'web' && (
                        <Head>
                          <title>Solid - The Savings Super-App</title>
                        </Head>
                      )}
                      <Stack
                        screenOptions={{
                          contentStyle: {
                            backgroundColor: '#0F0F10',
                          },
                        }}
                      >
                        <Stack.Screen
                          name="(protected)"
                          options={{
                            headerShown: false,
                            animation: 'none',
                          }}
                        />
                        <Stack.Screen
                          name="overview"
                          options={{
                            headerShown: false,
                            animation: 'none',
                          }}
                        />
                        <Stack.Screen
                          name="card-onboard"
                          options={{
                            headerShown: false,
                            animation: 'none',
                          }}
                        />
                        <Stack.Screen
                          name="welcome"
                          options={{
                            headerShown: false,
                            animation: 'none',
                          }}
                        />
                        <Stack.Screen
                          name="notifications"
                          options={{
                            headerShown: false,
                            animation: 'none',
                          }}
                        />
                        <Stack.Screen
                          name="passkey-not-supported"
                          options={{
                            headerShown: false,
                            animation: 'none',
                          }}
                        />
                        <Stack.Screen
                          name="wallet-return"
                          options={{
                            headerShown: false,
                            animation: 'none',
                          }}
                        />
                        <Stack.Screen
                          name="onboarding"
                          options={{
                            headerShown: false,
                            animation: 'none',
                          }}
                        />
                        <Stack.Screen
                          name="signup"
                          options={{
                            headerShown: false,
                            animation: 'none',
                          }}
                        />
                        <Stack.Screen
                          name="recovery"
                          options={{
                            headerShown: false,
                            animation: 'none',
                          }}
                        />
                        <Stack.Screen
                          name="ai"
                          options={{ headerShown: false, animation: 'none' }}
                        />
                        <Stack.Screen
                          name="ai-api-2"
                          options={{ headerShown: false, animation: 'none' }}
                        />
                        <Stack.Screen
                          name="ai2"
                          options={{ headerShown: false, animation: 'none' }}
                        />
                        <Stack.Screen
                          name="ai-api-3"
                          options={{ headerShown: false, animation: 'none' }}
                        />
                        <Stack.Screen
                          name="ai-api-3/dashboard"
                          options={{ headerShown: false, animation: 'none' }}
                        />
                        <Stack.Screen
                          name="ai-api-3/keys"
                          options={{ headerShown: false, animation: 'none' }}
                        />
                        <Stack.Screen
                          name="ai-api-3/usage"
                          options={{ headerShown: false, animation: 'none' }}
                        />
                        <Stack.Screen
                          name="ai-api-3/chat"
                          options={{ headerShown: false, animation: 'none' }}
                        />
                        <Stack.Screen
                          name="ai-api-3/account"
                          options={{ headerShown: false, animation: 'none' }}
                        />
                        <Stack.Screen
                          name="ai-api-3/connect"
                          options={{ headerShown: false, animation: 'none' }}
                        />
                        <Stack.Screen
                          name="ai-api-3/authorize"
                          options={{ headerShown: false, animation: 'none' }}
                        />
                        <Stack.Screen
                          name="ai-key"
                          options={{ headerShown: false, animation: 'none' }}
                        />
                        {/* The public Solid Business pre-order page. */}
                        <Stack.Screen
                          name="business"
                          options={{ headerShown: false, animation: 'none' }}
                        />
                        {/* The public invite page an invite link opens. */}
                        <Stack.Screen
                          name="invite/[code]"
                          options={{
                            headerShown: false,
                            animation: 'none',
                          }}
                        />
                        {/* The public page a gift link opens. */}
                        <Stack.Screen
                          name="gift/[index]"
                          options={{
                            headerShown: false,
                            animation: 'fade',
                          }}
                        />
                      </Stack>
                      <PortalHost />
                      <DeferredModalProviders />
                      {hasSelectedUser && <WhatsNewRouteGate />}
                      {hasSelectedUser && Platform.OS !== 'web' && (
                        <>
                          <CashbackStoreReviewTrigger />
                          <AppOpenStoreReviewTrigger />
                        </>
                      )}
                    </BottomSheetModalProvider>
                    {Platform.OS !== 'web' && <OtaUpdateGate />}
                    {/* Above the OTA gate: a build below the minimum version can only be fixed from the store. */}
                    {Platform.OS !== 'web' && <StoreUpdateGate />}
                    {Platform.OS !== 'web' && <DeviceCheckHost />}
                  </GestureHandlerRootView>
                </Intercom>
              </ApolloProvider>
            </QueryClientProvider>
          </WagmiProvider>
        </LazyThirdwebProvider>
        <AppToast />
      </TurnkeyProvider>
    </SafeAreaProvider>
  );

  return (
    <>
      <RouteTracking analyticsReady={analyticsReady} />
      {app}
    </>
  );
}

// withObserve wraps the layout with AppMetricsRoot so EAS Observe records
// time-to-first-render without a manual markFirstRender() call.
export default Sentry.wrap(withObserve(RootLayout));
