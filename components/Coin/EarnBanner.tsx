import { Pressable, View } from 'react-native';
import { Image } from 'expo-image';

import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

const EarnBanner = ({
  rate,
  subject,
  subtitle,
  slim = false,
  accessibilityHint,
  onPress,
}: {
  rate: string | undefined;
  subject: string;
  subtitle: string;
  slim?: boolean;
  accessibilityHint: string;
  onPress: () => void;
}) => {
  const iconSize = slim ? 16 : 18;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      className={cn(
        'flex-row items-center px-3.5 py-3 active:opacity-80',
        slim ? 'min-h-11 gap-2.5 rounded-[14px] bg-brand/10' : 'gap-3 rounded-2xl bg-brand/[0.08]',
      )}
    >
      <View
        className={cn(
          'shrink-0 items-center justify-center',
          !slim && 'h-9 w-9 rounded-full bg-[#263A22]',
        )}
      >
        <Image
          accessible={false}
          source={
            slim
              ? require('@/assets/images/coin-earn/trending-up-slim.svg')
              : require('@/assets/images/coin-earn/trending-up.svg')
          }
          style={{ width: iconSize, height: iconSize }}
          contentFit="contain"
        />
      </View>
      <View className="min-w-0 flex-1 gap-0.5">
        <Text
          numberOfLines={slim ? 1 : undefined}
          adjustsFontSizeToFit={slim}
          minimumFontScale={0.7}
          className={
            slim
              ? 'text-[14px] font-medium leading-[19px] text-brand'
              : 'text-[16px] font-semibold leading-[22px] text-white'
          }
        >
          Earn{' '}
          {rate && !slim ? (
            <Text className="font-semibold text-brand web:!align-baseline">{rate}</Text>
          ) : (
            (rate ?? 'yield')
          )}
          {` ${subject}`}
        </Text>
        {!slim && <Text className="text-[14px] leading-5 text-white/[0.65]">{subtitle}</Text>}
      </View>
      <Image
        accessible={false}
        source={
          slim
            ? require('@/assets/images/coin-earn/chevron-right-slim.svg')
            : require('@/assets/images/coin-earn/chevron-right.svg')
        }
        style={{ width: iconSize, height: iconSize }}
        contentFit="contain"
      />
    </Pressable>
  );
};

export default EarnBanner;
