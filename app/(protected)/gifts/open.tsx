import { useLocalSearchParams } from 'expo-router';

import OpenGiftScreen from '@/components/Gifts/OpenGiftScreen';

export default function OpenGift() {
  const params = useLocalSearchParams<{ index?: string; new?: string }>();
  // Another link starts from its own closed box.
  return <OpenGiftScreen key={params.index} rawIndex={params.index} isNew={params.new === '1'} />;
}
