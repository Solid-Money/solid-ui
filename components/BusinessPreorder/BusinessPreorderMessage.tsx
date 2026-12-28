import { View } from 'react-native';

import { BusinessPreorderLayout } from '@/components/BusinessPreorder/BusinessPreorderLayout';
import { PrimaryButton } from '@/components/BusinessPreorder/BusinessPreorderParts';
import { Text } from '@/components/ui/text';

/** A screen with one thing to say: loading failed, or pre-orders are not open. */
export function BusinessPreorderMessage({
  title = 'Solid Business',
  heading,
  body,
  actionLabel,
  onAction,
  onBack,
}: {
  title?: string;
  heading: string;
  body: string;
  actionLabel: string;
  onAction: () => void;
  onBack?: () => void;
}) {
  return (
    <BusinessPreorderLayout
      title={title}
      onBack={onBack}
      footer={<PrimaryButton label={actionLabel} onPress={onAction} />}
    >
      <View className="flex-1 items-center justify-center gap-3 px-2">
        <Text className="text-center text-2xl font-semibold text-white">{heading}</Text>
        <Text className="text-center text-base leading-[23px] text-white/70">{body}</Text>
      </View>
    </BusinessPreorderLayout>
  );
}
