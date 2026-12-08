import { Pressable, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';

import CardTabScreen from '@/components/Card/NewCardDetails/CardTabScreen';
import NewCardArt from '@/components/Card/NewCardDetails/NewCardArt';
import { IssuerAccountClosed } from '@/components/Card/WirexOnboarding/WirexStatusScreens';
import PageLayout from '@/components/PageLayout';
import { Text } from '@/components/ui/text';
import { path } from '@/constants/path';
import { useCardStatus } from '@/hooks/useCardStatus';
import { useUiRefreshAccess } from '@/hooks/useFeatureAccess';
import { CardProvider, type CardStatusResponse } from '@/lib/types';
import {
  canReplaceClosedCard,
  getActiveCardRoute,
  hasCard,
  hasCardStatusWithRainApplication,
  hasPendingCard,
  isClosedByIssuer,
} from '@/lib/utils';
import { isKycAwaitingDecision } from '@/lib/utils/kyc/verificationProgress';
import { routesToClosedCard, routesToNewCard } from '@/lib/utils/rainSunset';
import { useUserStore } from '@/store/useUserStore';

const getSetupAction = (cardStatus: CardStatusResponse | null | undefined) => {
  if (routesToNewCard(cardStatus)) {
    return { label: 'Get your new card', href: path.CARD_NEW_CARD };
  }

  if (canReplaceClosedCard(cardStatus)) {
    return { label: 'Get a new card', href: path.CARD_ACTIVATE };
  }

  if (hasPendingCard(cardStatus) || isKycAwaitingDecision(cardStatus)) {
    return { label: 'Check card status', href: path.CARD_ACTIVATE };
  }

  if (hasCardStatusWithRainApplication(cardStatus) || cardStatus?.provider === CardProvider.WIREX) {
    return { label: 'Continue card setup', href: path.CARD_ACTIVATE };
  }

  return { label: 'Get your card', href: path.CARD_COUNTRY_SELECTION };
};

export default function Card() {
  const { data: cardStatus, isLoading, isPending, isError, refetch } = useCardStatus();
  const { hasFeature, ready } = useUiRefreshAccess();
  const userId = useUserStore(state => state.users.find(user => user.selected)?.userId);
  const { legacyEntry } = useLocalSearchParams<{ legacyEntry?: string }>();

  const showCardTab = hasFeature && legacyEntry !== '1';

  if (isLoading || (!ready && legacyEntry !== '1') || (showCardTab && isPending)) {
    return <PageLayout isLoading>{null}</PageLayout>;
  }

  if (showCardTab && isError && !cardStatus) {
    return (
      <PageLayout mobileTitle={null}>
        <View className="items-center gap-2 px-4 pt-12">
          <Text className="text-base text-white/70">Card status is unavailable</Text>
          <Pressable accessibilityRole="button" onPress={() => void refetch()}>
            <Text className="text-base font-semibold text-brand">Retry</Text>
          </Pressable>
        </View>
      </PageLayout>
    );
  }

  // The card partner closed the account. First: every other route below would
  // offer a card (a new one, a replacement, setup) that cannot be issued.
  if (isClosedByIssuer(cardStatus)) {
    return showCardTab ? (
      <IssuerAccountClosed
        closure={cardStatus?.issuerClosure}
        onContinue={() => router.replace(path.HOME)}
      />
    ) : (
      <Redirect href={path.CARD_ACTIVATE} />
    );
  }

  if (routesToClosedCard(cardStatus)) {
    return <Redirect href={path.CARD_CLOSED} />;
  }

  const setupAction = getSetupAction(cardStatus);
  if (!showCardTab) {
    const destination =
      routesToNewCard(cardStatus) || !hasCard(cardStatus)
        ? setupAction.href
        : getActiveCardRoute(cardStatus);
    return <Redirect href={destination} />;
  }

  if (cardStatus && hasCard(cardStatus) && !routesToNewCard(cardStatus)) {
    return <CardTabScreen key={userId} cardStatus={cardStatus} />;
  }

  return (
    <PageLayout mobileTitle={null}>
      <View className="items-center gap-6 px-5 pb-28 pt-8">
        <NewCardArt />
        <Pressable
          accessibilityRole="button"
          className="h-[50px] w-full max-w-[344px] items-center justify-center rounded-full bg-white active:opacity-80"
          onPress={() => router.push(setupAction.href)}
        >
          <Text className="text-base font-semibold text-black">{setupAction.label}</Text>
        </Pressable>
      </View>
    </PageLayout>
  );
}
