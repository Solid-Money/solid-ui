import { Pressable, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';

import {
  CARD_ASSETS_LABEL,
  type CardAssetList,
  type CardAssetsMode,
} from '@/components/Card/CardAssets/cardAssetLists';
import CardAssetLogo from '@/components/Card/CardAssets/CardAssetLogo';
import { Text } from '@/components/ui/text';

const CardAssetsSummary = ({
  mode,
  list,
  status,
  disabled,
  onPress,
}: {
  mode: CardAssetsMode;
  list: CardAssetList;
  status?: string;
  disabled: boolean;
  onPress: () => void;
}) => {
  const logos = list.usable.filter(asset => asset.icon !== 'cardCredit').slice(0, 5);

  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      className="flex-row items-center gap-3 rounded-[20px] bg-[#2B2B2B] py-3 pl-5 pr-4 active:opacity-70"
    >
      <View className="min-w-0 flex-1 gap-1">
        <Text className="text-[16px] font-medium leading-5 text-white">
          {CARD_ASSETS_LABEL[mode]}
        </Text>
        <Text className="text-[14px] leading-[18px] text-white/60">
          {status ?? `${list.usableCount} of your ${list.heldCount} assets`}
        </Text>
      </View>
      {logos.length > 0 && !status ? (
        <View className="flex-row items-center" aria-hidden>
          {logos.map((asset, index) => (
            <View
              key={asset.key}
              className="h-6 w-6 items-center justify-center rounded-full"
              style={{ marginLeft: index === 0 ? 0 : -4, zIndex: logos.length - index }}
            >
              <View style={{ transform: [{ scale: 0.72 }] }}>
                <CardAssetLogo
                  asset={asset}
                  animate={!disabled && mode === 'cash' && asset.icon === 'usdt'}
                />
              </View>
            </View>
          ))}
        </View>
      ) : null}
      <ChevronRight color="#A3A3A3" size={16} accessible={false} />
    </Pressable>
  );
};

export default CardAssetsSummary;
