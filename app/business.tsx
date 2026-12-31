import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import Head from 'expo-router/head';

import { BusinessPreorderLayout } from '@/components/BusinessPreorder/BusinessPreorderLayout';
import { BusinessPreorderMessage } from '@/components/BusinessPreorder/BusinessPreorderMessage';
import {
  Footnote,
  HowItWorks,
  PriceHero,
  PrimaryButton,
  SecondaryButton,
} from '@/components/BusinessPreorder/BusinessPreorderParts';
import { path } from '@/constants/path';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { useBusinessPreorderOffer } from '@/hooks/useBusinessPreorder';
import { track } from '@/lib/analytics';
import { useUserStore } from '@/store/useUserStore';

/**
 * The public pre-order page (Figma "0 · not signed in"), for links from the
 * website. Paying needs a Solid account, so this sends people to sign up or
 * sign in and brings them back to the pre-order afterwards. A signed-in user
 * goes straight to it.
 */
export default function BusinessPage() {
  const hydrated = useUserStore(state => state._hasHydrated);
  const signedIn = useUserStore(state => state.users.some(user => user.selected));
  const known = useUserStore(state => state.users.length > 0);
  const {
    data: offer,
    isLoading,
    isError,
    refetch,
  } = useBusinessPreorderOffer(hydrated && !signedIn);

  useEffect(() => {
    if (offer)
      track(TRACKING_EVENTS.BUSINESS_PREORDER_VIEWED, { source: 'public', enabled: offer.enabled });
  }, [offer]);

  if (hydrated && signedIn) return <Redirect href={path.BUSINESS_PREORDER} />;

  const back = () => (router.canGoBack() ? router.back() : router.replace(path.ONBOARDING));
  const start = (create: boolean) => {
    useUserStore.getState().setRedirectFrom(String(path.BUSINESS_PREORDER));
    track(TRACKING_EVENTS.BUSINESS_PREORDER_STARTED, { source: 'public', create });
    router.push(known ? path.WELCOME : create ? path.SIGNUP_EMAIL : path.ONBOARDING);
  };

  const head = (
    <Head>
      <title>Solid Business | Pre-order your business account</title>
    </Head>
  );

  if (!hydrated || isLoading) {
    return (
      <View className="flex-1 bg-[#111111]">
        {head}
        <ActivityIndicator className="flex-1" color="#94F27F" />
      </View>
    );
  }

  if (!offer) {
    return (
      <>
        {head}
        <BusinessPreorderMessage
          heading="We couldn’t load the offer"
          body={isError ? 'Check your connection and try again.' : 'Please try again.'}
          actionLabel="Try again"
          onAction={() => void refetch()}
          onBack={back}
        />
      </>
    );
  }

  if (!offer.enabled) {
    return (
      <>
        {head}
        <BusinessPreorderMessage
          heading="Pre-orders aren’t open yet"
          body="Solid Business pre-orders open soon. Follow us to hear first."
          actionLabel="Log in to Solid"
          onAction={() => start(false)}
          onBack={back}
        />
      </>
    );
  }

  return (
    <>
      {head}
      <BusinessPreorderLayout
        title="Solid Business"
        onBack={back}
        footer={
          <>
            <PrimaryButton label="Create account" onPress={() => start(true)} />
            <SecondaryButton label="I already have an account" onPress={() => start(false)} />
            <Footnote>
              You need a Solid account to pay. Your pre-order continues after you sign in.
            </Footnote>
          </>
        }
      >
        <PriceHero offer={offer} />
        <HowItWorks launchLabel={offer.launchLabel} />
      </BusinessPreorderLayout>
    </>
  );
}
