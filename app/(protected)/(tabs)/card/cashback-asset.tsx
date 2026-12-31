import { useCallback } from 'react';
import { router, useLocalSearchParams } from 'expo-router';

import CashbackAssetScreen, {
  onboardingNext,
} from '@/components/Rewards/CashbackAsset/CashbackAssetScreen';

/**
 * Card onboarding's one-time cashback asset step (T-506): shown right after
 * the card is created to a user who has the picker and has never picked, then
 * on to the card (`next=card`) or the Activating screen (`next=activate`).
 */
export default function CardCashbackAsset() {
  const { next } = useLocalSearchParams<{ next?: string }>();
  const onDone = useCallback(() => router.replace(onboardingNext(next)), [next]);
  return <CashbackAssetScreen variant="onboarding" onDone={onDone} />;
}
