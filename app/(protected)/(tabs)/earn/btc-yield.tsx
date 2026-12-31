import SavingsScreenNew from '@/components/Savings/NewSavings/SavingsScreenNew';
import { VaultType } from '@/lib/types';

export default function BtcYield() {
  return <SavingsScreenNew vault={VaultType.BTC} />;
}
