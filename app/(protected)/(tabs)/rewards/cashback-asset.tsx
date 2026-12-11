import CashbackAssetScreen from '@/components/Rewards/CashbackAsset/CashbackAssetScreen';
import { isLocalRewardsPreview } from '@/lib/localRewardsPreview';

export default function CashbackAsset() {
  return <CashbackAssetScreen localPreview={isLocalRewardsPreview} />;
}
