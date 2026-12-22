import { View } from 'react-native';
import { Image } from 'expo-image';

import CardBottomSheet from '@/components/Card/NewCardDetails/SpendMode/CardBottomSheet';
import { giftArt, giftTheme } from '@/components/Gifts/giftThemes';
import { GiftButton } from '@/components/Gifts/GiftUi';
import { Text } from '@/components/ui/text';
import { formatGiftUsd } from '@/lib/gifts/format';

import type { SentGift } from '@/lib/gifts/types';

export function TakeBackSheet({
  gift,
  isOpen,
  isPending,
  onClose,
  onConfirm,
}: {
  /** Kept while the sheet closes, so its content doesn't blink away. */
  gift: SentGift | null;
  isOpen: boolean;
  isPending: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <CardBottomSheet
      isOpen={isOpen}
      onOpenChange={open => {
        if (!open && !isPending) onClose();
      }}
      contentKey="gift-take-back"
      designTop={18}
      designBottom={24}
      fullBleed={{ backgroundColor: '#1C1C1C', radius: 30, title: 'Take it back?' }}
    >
      {({ topPadding }) =>
        gift ? (
          <View className="items-center px-4" style={{ paddingTop: topPadding }}>
            <View className="h-[5px] w-[73px] rounded-full bg-white/20" />
            <View className="mt-[25px] h-[108px] w-[97px]">
              <Image
                source={giftArt('takeback-glow.svg')}
                alt=""
                contentFit="fill"
                style={{ position: 'absolute', left: -71, top: -38, width: 240, height: 240 }}
              />
              <Image
                source={giftTheme(gift.theme).box}
                alt=""
                contentFit="contain"
                style={{ width: 97, height: 108 }}
              />
            </View>
            <Text
              accessibilityRole="header"
              className="mt-[18px] text-center text-[30px] font-semibold leading-9 text-white"
            >
              Take it back?
            </Text>
            <Text className="mt-3 max-w-[340px] text-center text-[16px] leading-[23px] text-white/70">
              {`${formatGiftUsd(gift.amountUsd)} comes back to your wallet and the link stops working. If your friend opens it first, the gift is theirs.`}
            </Text>
            <View className="mt-7 gap-3 self-stretch">
              <GiftButton label="Take it back" isLoading={isPending} onPress={onConfirm} />
              <GiftButton
                label="Keep it open"
                variant="quiet"
                disabled={isPending}
                onPress={onClose}
              />
            </View>
          </View>
        ) : null
      }
    </CardBottomSheet>
  );
}
