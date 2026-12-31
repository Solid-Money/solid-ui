import { useEffect, useRef } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router } from 'expo-router';

import { BusinessPreorderLayout } from '@/components/BusinessPreorder/BusinessPreorderLayout';
import { BusinessPreorderMessage } from '@/components/BusinessPreorder/BusinessPreorderMessage';
import {
  Footnote,
  HowItWorks,
  PriceHero,
  PrimaryButton,
  usd,
} from '@/components/BusinessPreorder/BusinessPreorderParts';
import { BusinessPreorderStatusView } from '@/components/BusinessPreorder/BusinessPreorderStatusView';
import { path } from '@/constants/path';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { useMyBusinessPreorder } from '@/hooks/useBusinessPreorder';
import { track } from '@/lib/analytics';

const leave = () => (router.canGoBack() ? router.back() : router.replace(path.SETTINGS));

/**
 * Solid Business, signed in: the offer (Figma "1 · Pre-order"), or the
 * pre-order once it is paid (Figma "5 · Reserved").
 */
export default function BusinessPreorderScreen() {
  const { data, isLoading, isError, refetch } = useMyBusinessPreorder();

  // Once per visit, not on every refetch.
  const viewed = useRef(false);
  useEffect(() => {
    if (!data || viewed.current) return;
    viewed.current = true;
    track(TRACKING_EVENTS.BUSINESS_PREORDER_VIEWED, {
      source: 'app',
      available: data.offer.available,
      status: data.preorder?.status ?? 'none',
    });
  }, [data]);

  if (isLoading) {
    return (
      <BusinessPreorderLayout title="Solid Business">
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color="#94F27F" />
        </View>
      </BusinessPreorderLayout>
    );
  }

  if (!data) {
    return (
      <BusinessPreorderMessage
        heading="We couldn’t load Solid Business"
        body={isError ? 'Check your connection and try again.' : 'Please try again.'}
        actionLabel="Try again"
        onAction={() => void refetch()}
      />
    );
  }

  const { offer, preorder } = data;

  if (preorder) {
    return (
      <BusinessPreorderStatusView
        preorder={preorder}
        offer={offer}
        onAddDetails={() => router.push(path.BUSINESS_PREORDER_COMPANY)}
        onDone={leave}
      />
    );
  }

  if (!offer.available) {
    return (
      <BusinessPreorderMessage
        heading="Pre-orders aren’t open yet"
        body="Solid Business pre-orders open soon. We’ll let you know when you can reserve an account."
        actionLabel="Done"
        onAction={leave}
      />
    );
  }

  return (
    <BusinessPreorderLayout
      title="Solid Business"
      footer={
        <>
          <PrimaryButton
            label={`Pre-order for ${usd(offer.priceUsd)}`}
            onPress={() => {
              track(TRACKING_EVENTS.BUSINESS_PREORDER_STARTED, {
                source: 'app',
                price_usd: offer.priceUsd,
              });
              router.push(path.BUSINESS_PREORDER_PAY);
            }}
          />
          <Footnote>
            Solid Business isn’t live yet. Features and pricing may change before launch.
          </Footnote>
        </>
      }
    >
      <PriceHero offer={offer} />
      <HowItWorks launchLabel={offer.launchLabel} />
    </BusinessPreorderLayout>
  );
}
