import { View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';

import SettingsCard from '@/components/Settings/SettingsCard';
import { cashbackAssetIcon } from '@/constants/cashbackAssetIcons';
import { path } from '@/constants/path';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { useCashbackAsset } from '@/hooks/useCashbackAsset';
import { track } from '@/lib/analytics';
import { fillCashbackAssetCopy } from '@/lib/cashbackAsset';

const ICON_SIZE = 40;

/**
 * The Rewards tab's way into the cashback asset picker (T-505): the user's
 * current asset's coin, the admin's title and subtitle. Shown only to users
 * the server gives the picker to (tagged team members while it is staged).
 */
export default function CashbackAssetEntryRow() {
  const { state } = useCashbackAsset();
  if (!state) return null;

  const icon = cashbackAssetIcon(state.current.asset);
  return (
    <View className="mx-4 mt-4 overflow-hidden rounded-twice bg-card">
      <SettingsCard
        title={state.copy.entryTitle}
        description={fillCashbackAssetCopy(state.copy.entrySubtitle, {
          asset: state.current.label,
        })}
        hideIconBackground
        icon={
          icon ? (
            <Image
              source={icon}
              style={{ width: ICON_SIZE, height: ICON_SIZE, borderRadius: ICON_SIZE / 2 }}
              contentFit="cover"
              accessible={false}
            />
          ) : null
        }
        onPress={() => {
          track(TRACKING_EVENTS.CASHBACK_ASSET_ENTRY_PRESSED, {
            current: state.current.asset,
          });
          router.push(path.CASHBACK_ASSET);
        }}
      />
    </View>
  );
}
