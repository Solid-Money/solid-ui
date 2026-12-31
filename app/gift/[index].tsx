import { useLocalSearchParams } from 'expo-router';

import GiftPageScreen from '@/components/Gifts/GiftPageScreen';

/**
 * `https://app.solid.xyz/gift/285#…` — a gift link. Public: the person opening
 * it may not have an account yet. The part after the `#` is taken out of the
 * URL before this renders (`lib/gifts/incomingLink`).
 */
export default function GiftPage() {
  const { index } = useLocalSearchParams<{ index?: string }>();
  return <GiftPageScreen rawIndex={index} />;
}
