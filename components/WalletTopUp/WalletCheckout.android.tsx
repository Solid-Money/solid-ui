import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import WalletTopUpIcon from '@/components/WalletTopUp/WalletTopUpIcon';
import {
  isWalletTopUpReturnUrl,
  parseWalletTopUpReturn,
  subscribeWalletTopUpReturn,
  takeWalletTopUpReturn,
  WALLET_TOPUP_RETURN_URL,
} from '@/lib/walletTopUpReturn';
import {
  canLoadWirexWallet,
  loadWirexMobileSdk,
  toWirexMobileConfig,
} from '@/lib/wirexMobileWallet';

import type { WalletCheckoutLaunchReturn, WalletCheckoutProps } from './WalletCheckout.types';

/**
 * Android: Wirex's checkout opened top-level in a Chrome Custom Tab.
 *
 * Google Pay does not complete a payment from inside an app's own web view, so
 * the checkout view the iPhone uses (`WirexWalletCheckoutView`) opened the
 * Google Pay sheet here and got nothing back. Wirex's answer for partner apps is
 * the standalone launch: the SDK builds the checkout's URL — the top-up token
 * travels in its fragment, so it is never logged — and the app opens it in a
 * Custom Tab. The page runs Google Pay, executes the top-up itself (token mode,
 * as before), and offers "Return to the app" with our return link.
 *
 * Nothing comes back from the tab but that link, and the user can close the tab
 * without it, so both end the same way: the review step watches the top-up's
 * status, which is what says whether money moved.
 *
 * The tab opens in the app's own task, so the return link (an App Link to this
 * app) closes it on the way back.
 */
export const WalletCheckout = ({ sdk, checkout, handlers }: WalletCheckoutProps) => {
  const { mobileEnvironment, clientId } = sdk;
  const config = useMemo(
    () => toWirexMobileConfig({ mobileEnvironment, clientId }),
    [clientId, mobileEnvironment],
  );
  const isLoadable = useMemo(() => canLoadWirexWallet(config.environment), [config]);
  const [isOpen, setIsOpen] = useState(false);

  // Read by the browser session and the link listener, which outlive a render.
  const handlersRef = useRef(handlers);
  useEffect(() => {
    handlersRef.current = handlers;
  }, [handlers]);

  /**
   * The launch the tab belongs to, and what has been said about it: a `closed`
   * can be followed by the link it raced, but an outcome is said once.
   */
  const launchRef = useRef<{ estimationId: string; said: 'nothing' | 'closed' | 'outcome' } | null>(
    null,
  );

  const report = useCallback((estimationId: string, result: WalletCheckoutLaunchReturn) => {
    const launch = launchRef.current;
    if (!launch || launch.estimationId !== estimationId) return;
    if (result.outcome) {
      if (launch.said === 'outcome') return;
      launch.said = 'outcome';
    } else {
      if (launch.said !== 'nothing') return;
      launch.said = 'closed';
    }
    handlersRef.current.onLaunchReturned(result);
  }, []);

  // The return link, when it comes through the system after the tab has closed.
  useEffect(
    () =>
      subscribeWalletTopUpReturn(link => {
        const launch = launchRef.current;
        if (!launch || link.estimationId !== launch.estimationId) return;
        takeWalletTopUpReturn(launch.estimationId);
        report(launch.estimationId, { via: 'return_link', outcome: link.outcome });
      }),
    [report],
  );

  // A binary without the SDK cannot build the checkout's URL: say so rather than crash.
  useEffect(() => {
    if (!isLoadable) handlersRef.current.onLoadFailed('not_loadable');
  }, [isLoadable]);

  // The quote runs out while it is on screen: re-price, as the checkout view did.
  // Not while the tab is open — the page counts down its own copy, and the quote
  // being paid stays the one on screen until the tab is back. Then the review
  // hears from that payment before it shows a new checkout.
  const { expiresAtMs } = checkout.quote;
  useEffect(() => {
    if (isOpen || !expiresAtMs) return;
    const timer = setTimeout(
      () => handlersRef.current.onEstimationExpired(),
      Math.max(0, expiresAtMs - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [expiresAtMs, isOpen]);

  const launch = async () => {
    if (isOpen) return;
    const wirex = loadWirexMobileSdk();
    if (!wirex) {
      handlersRef.current.onLoadFailed('not_loadable');
      return;
    }

    const { estimationId } = checkout;
    let url: string;
    try {
      url = wirex.buildWalletLaunchUrl(config, {
        checkoutToken: checkout.checkoutToken,
        quote: {
          estimationId,
          sourceAmount: checkout.quote.sourceAmount,
          destinationAmount: checkout.quote.destinationAmount,
          fee: checkout.quote.fee ?? undefined,
          rate: checkout.quote.rate ?? undefined,
          expiresAtMs: checkout.quote.expiresAtMs,
        },
        provider: checkout.provider,
        returnUrl: WALLET_TOPUP_RETURN_URL,
      });
    } catch {
      handlersRef.current.onLoadFailed('launch_url_failed');
      return;
    }

    launchRef.current = { estimationId, said: 'nothing' };
    // A link left over from an earlier tab is not this one's.
    takeWalletTopUpReturn(estimationId);
    setIsOpen(true);
    handlersRef.current.onLaunch();

    let result: WebBrowser.WebBrowserAuthSessionResult;
    try {
      result = await WebBrowser.openAuthSessionAsync(url, WALLET_TOPUP_RETURN_URL, {
        createTask: false,
        showTitle: true,
        toolbarColor: '#000000',
      });
    } catch {
      // The tab did not open: nothing was paid. The review offers a retry.
      launchRef.current = null;
      setIsOpen(false);
      handlersRef.current.onLoadFailed('launch_failed');
      return;
    }
    setIsOpen(false);

    // The session's own redirect, or the link the system handed us meanwhile.
    const link =
      result.type === 'success' && isWalletTopUpReturnUrl(result.url)
        ? parseWalletTopUpReturn(result.url)
        : takeWalletTopUpReturn(estimationId);
    takeWalletTopUpReturn(estimationId);
    if (link && (!link.estimationId || link.estimationId === estimationId)) {
      report(estimationId, { via: 'return_link', outcome: link.outcome });
    } else {
      report(estimationId, { via: 'closed' });
    }
  };

  if (!isLoadable) return null;

  return (
    <View className="gap-3">
      <Button
        className="h-14 flex-row items-center justify-center gap-2 rounded-full"
        variant="brand"
        disabled={isOpen}
        onPress={() => void launch()}
      >
        <WalletTopUpIcon method="google_pay" size={24} />
        <Text className="text-base font-bold text-primary-foreground">
          {isOpen ? 'Opening Google Pay…' : 'Continue with Google Pay'}
        </Text>
      </Button>
      <Text className="text-center text-sm leading-5 text-white/60">
        Google Pay opens on Wirex&apos;s secure page. Come back here when you&apos;re done.
      </Text>
    </View>
  );
};

export default WalletCheckout;
