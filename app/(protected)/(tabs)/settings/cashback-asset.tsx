import CashbackAssetScreen from '@/components/Rewards/CashbackAsset/CashbackAssetScreen';
import { path } from '@/constants/path';

/** The cashback asset picker from its row in Settings: back returns to Settings. */
export default function SettingsCashbackAsset() {
  return <CashbackAssetScreen exitHref={path.SETTINGS} />;
}
