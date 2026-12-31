import { Suspense, useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, InteractionManager, Platform, StyleSheet, View } from 'react-native';
import {
  Redirect,
  Stack,
  useGlobalSearchParams,
  useLocalSearchParams,
  usePathname,
  useRouter,
  useSegments,
} from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { Address } from 'viem';
import { fuse, mainnet } from 'viem/chains';
import { readContractQueryOptions } from 'wagmi/query';
import { useShallow } from 'zustand/react/shallow';

import {
  BridgeTransferCryptoCurrency,
  BridgeTransferFiatCurrency,
} from '@/components/BankTransfer/enums';
import CardHeroOverlay from '@/components/Card/NewCardDetails/CardHeroOverlay';
import { SidebarShell } from '@/components/Navbar/Sidebar';
import NotificationPermissionSheet from '@/components/Notifications/NotificationPermissionSheet';
import TierUpgradeModalProvider from '@/components/Rewards/NewRewards/UpgradeTier/TierUpgradeModalProvider';
import RewardsUpgradeFeedback from '@/components/Rewards/RewardsUpgradeFeedback';
import { DEPOSIT_MODAL } from '@/constants/modals';
import { path } from '@/constants/path';
import { apysQueryOptions } from '@/hooks/useAnalytics';
import { tokenBalancesQueryOptions, useBalancesPolling } from '@/hooks/useBalances';
import { useSyncNativeHelp } from '@/hooks/useHelp';
import { useNotificationPermissionReminder } from '@/hooks/useNotificationPermissionReminder';
import { detectPasskeyBlock, passkeyNotSupportedHref } from '@/hooks/usePasskey';
import { usePendingTierLockReconciler } from '@/hooks/usePendingTierLockReconciler';
import { usePostSignupInit } from '@/hooks/usePostSignupInit';
import { useQrPayFundingReconciler } from '@/hooks/useQrPay';
import { useRealtime } from '@/hooks/useRealtime';
import useUser from '@/hooks/useUser';
import { useWebhookStatus } from '@/hooks/useWebhookStatus';
import FuseVault from '@/lib/abis/FuseVault';
import { trackIdentity } from '@/lib/analytics';
import { ADDRESSES } from '@/lib/config';
import { lazyWithRetry } from '@/lib/lazyWithRetry';
import { searchFromParams, signInTarget } from '@/lib/signInTarget';
import { config } from '@/lib/wagmi';
import { useCardPaneStore } from '@/store/useCardPaneStore';
import { useDepositStore } from '@/store/useDepositStore';
import { useOnboardingStore } from '@/store/useOnboardingStore';
import { useUserStore } from '@/store/useUserStore';
import { useWhatsNewStore } from '@/store/useWhatsNewStore';

// Lazy load Loading component - only used during hydration
const Loading = lazyWithRetry(() => import('@/components/Loading'));

export default function ProtectedLayout() {
  const { user } = useUser();
  const { usersCount, _hasHydrated } = useUserStore(
    useShallow(state => ({ usersCount: state.users.length, _hasHydrated: state._hasHydrated })),
  );
  const searchParams = useLocalSearchParams();
  const globalSearchParams = useGlobalSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const hasSeenNotificationOnboarding = useOnboardingStore(
    state => state.hasSeenNotificationOnboarding,
  );
  const setHasSeenNotificationOnboarding = useOnboardingStore(
    state => state.setHasSeenNotificationOnboarding,
  );
  const notificationPermissionRequested = globalSearchParams.notificationPermission === 'open';
  const isHomeReady = useWhatsNewStore(state => state.isHomeReady);
  const isWhatsNewVisible = useWhatsNewStore(state => state.isVisible);
  const isCardPaneOpen = useCardPaneStore(state => state.isOpen);
  const depositModal = useDepositStore(state => state.currentModal);
  const { visible: isNotificationReminderVisible, dismiss: dismissNotificationReminder } =
    useNotificationPermissionReminder(
      !!user &&
        _hasHydrated &&
        pathname === path.HOME &&
        isHomeReady &&
        !isWhatsNewVisible &&
        !isCardPaneOpen &&
        depositModal.name === DEPOSIT_MODAL.CLOSE.name &&
        !notificationPermissionRequested,
    );
  const showNotificationPermissionSheet =
    (notificationPermissionRequested && !hasSeenNotificationOnboarding) ||
    isNotificationReminderVisible;

  const handleNotificationPermissionDismiss = useCallback(() => {
    setHasSeenNotificationOnboarding(true);
    dismissNotificationReminder();
  }, [dismissNotificationReminder, setHasSeenNotificationOnboarding]);

  useEffect(() => {
    if (notificationPermissionRequested && hasSeenNotificationOnboarding) {
      router.replace(path.HOME);
    }
  }, [hasSeenNotificationOnboarding, notificationPermissionRequested, router]);

  // Defer non-critical startup work (webhook auto-subscribe, MeaWallet init)
  // until after the first interactions so it doesn't compete with first paint.
  const [startupDeferred, setStartupDeferred] = useState(false);
  useEffect(() => {
    const task = InteractionManager.runAfterInteractions(() => setStartupDeferred(true));
    return () => task.cancel();
  }, []);

  useEffect(() => {
    if (!user?.safeAddress) return;

    const safeAddress = user.safeAddress as Address;

    queryClient.prefetchQuery(
      readContractQueryOptions(config, {
        abi: FuseVault,
        address: ADDRESSES.fuse.vault,
        functionName: 'balanceOf',
        args: [safeAddress],
        chainId: fuse.id,
      }),
    );
    queryClient.prefetchQuery(
      readContractQueryOptions(config, {
        abi: FuseVault,
        address: ADDRESSES.ethereum.vault,
        functionName: 'balanceOf',
        args: [safeAddress],
        chainId: mainnet.id,
      }),
    );

    queryClient.prefetchQuery(tokenBalancesQueryOptions(safeAddress));
    queryClient.prefetchQuery(apysQueryOptions());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.safeAddress]);

  // Run post-signup/login initialization (lazy loading of balance, points, etc.)
  usePostSignupInit(user);

  // Ensure webhook subscription for real-time activity updates
  // This auto-subscribes when user has a safe address but isn't registered yet.
  // Deferred until after first paint so the subscribe POST doesn't compete with
  // startup data loading (the status fetch itself still runs immediately).
  useWebhookStatus({ autoSubscribe: startupDeferred });

  // Live activity, balance and card transaction updates for the signed-in user,
  // over one Socket.IO connection (see lib/realtime/realtimeClient).
  useRealtime(!!user);
  // The one balance poll for every screen, slowed while the socket above is
  // live. Screens read the cache it keeps warm instead of each polling.
  useBalancesPolling();
  // Help center links open natively for users who have the in-house help center.
  useSyncNativeHelp();
  // Finishes a tier lock that was sent but never confirmed — the receipt wait
  // does not survive the app being backgrounded. Idle unless one is pending.
  usePendingTierLockReconciler(user?.userId);
  // A Scan to Pay transfer that left the wallet but never reached the backend.
  useQrPayFundingReconciler(user?.userId);

  // MeaWallet MPP: initialize once on native (required before any MPP API use).
  // Deferred off the first-paint critical path — MPP isn't needed at startup.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const task = InteractionManager.runAfterInteractions(() => {
      import('@meawallet/react-native-mpp')
        .then(m => m.default.initialize().catch(() => {}))
        .catch(() => {});
    });
    return () => task.cancel();
  }, []);

  useEffect(() => {
    if (!user) return;

    trackIdentity(user.userId, {
      username: user.username,
      email: user.email,
    });
  }, [user]);

  const resumeParams =
    Platform.OS === 'web'
      ? new URLSearchParams(window.location.search).get('resumeParams')
      : searchParams.resumeParams;

  // This is used to resume the bank transfer flow
  // after the user returns from KYC
  const handleResumeBankTransferParams = useCallback((params: string) => {
    try {
      const decodedParams = decodeURIComponent(params);

      const parsedParams = decodedParams.split(',').reduce<Record<string, string>>((acc, pair) => {
        const [key, value] = pair.split(':');
        acc[key] = value;
        return acc;
      }, {});

      const { fiat, crypto, fiatAmount, method } = parsedParams;

      if (fiat && crypto && fiatAmount && method) {
        const { setBankTransferData, setModal } = useDepositStore.getState();
        setBankTransferData({
          fiat: fiat.toLowerCase() as BridgeTransferFiatCurrency,
          crypto: crypto.toLowerCase() as BridgeTransferCryptoCurrency,
          fiatAmount,
          method: method.toLowerCase(),
        });
        setModal(DEPOSIT_MODAL.OPEN_BANK_TRANSFER_AMOUNT);
      }
    } catch (error) {
      console.error('Error parsing resumeParams:', error);
    }
  }, []);

  useEffect(() => {
    if (resumeParams && typeof resumeParams === 'string') {
      handleResumeBankTransferParams(resumeParams);
    }
  }, [resumeParams, handleResumeBankTransferParams]);

  // A link into the app opened while signed out (the support-reply email, a
  // push, a shared link) is sent to onboarding or welcome below. Remember where
  // it was going, query included: sign-in and sign-up finish on `redirectFrom`
  // instead of Home.
  const segments = useSegments();
  const needsSignIn = _hasHydrated && (!usersCount || !user);
  useEffect(() => {
    if (!needsSignIn) return;
    const target =
      Platform.OS === 'web' && typeof window !== 'undefined'
        ? signInTarget(window.location.pathname, window.location.search)
        : signInTarget(pathname, searchFromParams(globalSearchParams, segments));
    if (target) useUserStore.getState().setRedirectFrom(target);
  }, [needsSignIn, pathname, globalSearchParams, segments]);

  // A browser that cannot create a passkey (another app's built-in browser,
  // or no WebAuthn at all) can neither sign up nor sign in, so say so before
  // anything else. Always null on native.
  if (detectPasskeyBlock()) return <Redirect href={passkeyNotSupportedHref()} />;

  // Wait for Zustand store to hydrate before making redirect decisions
  // This prevents incorrect redirects when users array is empty during hydration
  // Show loading state to improve FCP (vs returning null which blocks paint)
  if (!_hasHydrated) {
    return (
      <Suspense
        fallback={
          <View className="h-full flex-1 items-center justify-center bg-background">
            <ActivityIndicator size="large" color="#cccccc" />
          </View>
        }
      >
        <Loading />
      </Suspense>
    );
  }

  if (!usersCount) {
    // Show onboarding first (if not seen), then signup flow
    return <Redirect href={path.ONBOARDING} />;
  }

  if (usersCount && !user) {
    return <Redirect href={path.WELCOME} />;
  }

  return (
    <View style={styles.root}>
      {/* The desktop sidebar is mounted here, above the navigator, so it lays out
          once and stays put while the body beside it navigates or reloads. */}
      <SidebarShell>
        <Stack
          screenOptions={{
            contentStyle: {
              backgroundColor: '#0F0F10',
            },
            headerStyle: {
              backgroundColor: '#0F0F10',
            },
            headerTintColor: '#fff',
            headerTitleStyle: {
              fontSize: 20,
              fontWeight: 'bold',
            },
          }}
        >
          <Stack.Screen
            name="(tabs)"
            options={{
              headerShown: false,
            }}
          />
          <Stack.Screen
            name="activity"
            options={{
              headerShown: false,
              animation: 'slide_from_right',
              gestureEnabled: true,
            }}
          />
          <Stack.Screen
            name="quest-wallet"
            options={{
              headerShown: false,
            }}
          />
          <Stack.Screen
            name="coins/[id]"
            options={{
              headerShown: false,
              animation: 'slide_from_right',
            }}
          />
          <Stack.Screen name="all-assets" options={{ headerShown: false }} />
          <Stack.Screen
            name="business-preorder"
            options={{
              headerShown: false,
              animation: 'slide_from_right',
            }}
          />
          <Stack.Screen
            name="deposit"
            options={{
              headerShown: false,
              animation: 'slide_from_right',
            }}
          />
          <Stack.Screen
            name="qr-scanner"
            options={{
              headerShown: false,
              animation: 'slide_from_bottom',
              presentation: 'fullScreenModal',
            }}
          />
          <Stack.Screen
            name="rescue-token"
            options={{
              headerShown: false,
              animation: 'slide_from_right',
            }}
          />
          <Stack.Screen
            name="agent/index"
            options={{
              headerShown: false,
            }}
          />
          <Stack.Screen
            name="gooddollar/index"
            options={{
              headerShown: false,
            }}
          />
          <Stack.Screen
            name="support/index"
            options={{
              headerShown: false,
              animation: 'slide_from_right',
            }}
          />
          <Stack.Screen
            name="help/index"
            options={{
              headerShown: false,
              animation: 'slide_from_right',
            }}
          />
          <Stack.Screen
            name="help/articles/[slug]"
            options={{
              headerShown: false,
              animation: 'slide_from_right',
            }}
          />
          {/* Gift links. Screens dissolve into one another, as drawn. */}
          {(['gifts/index', 'gifts/send', 'gifts/open'] as const).map(name => (
            <Stack.Screen
              key={name}
              name={name}
              options={{
                headerShown: false,
                animation: 'fade',
                animationDuration: 300,
                contentStyle: { backgroundColor: '#111111' },
              }}
            />
          ))}
          <Stack.Screen
            name="help/collections/[slug]"
            options={{
              headerShown: false,
              animation: 'slide_from_right',
            }}
          />
        </Stack>
      </SidebarShell>
      {/* Root-level hero overlay for the card view-transition (redesigned
          screens only — stays dormant/null otherwise). Mounted above the whole
          navigator so the card can fly across the home → card/details change. */}
      <CardHeroOverlay />
      <TierUpgradeModalProvider />
      <RewardsUpgradeFeedback />
      <NotificationPermissionSheet
        visible={showNotificationPermissionSheet}
        onDismiss={handleNotificationPermissionDismiss}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
