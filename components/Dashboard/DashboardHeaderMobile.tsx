import { type TextStyle, View } from 'react-native';

import DashboardHeaderButtonsMobile from '@/components/Dashboard/DashboardHeaderButtonsMobile';
import SavingCountUp from '@/components/SavingCountUp';
import { SavingMode } from '@/lib/types';

const BALANCE_STYLE: TextStyle = {
  fontSize: 50,
  fontWeight: '500',
  fontFamily: 'MonaSans_500Medium',
  color: '#ffffff',
};

interface DashboardHeaderMobileProps {
  balance: number;
  totalAPY?: number;
  lastTimestamp?: number;
  mode?: SavingMode;
  decimalPlaces?: number;
}

const DashboardHeaderMobile = ({
  balance,
  totalAPY,
  lastTimestamp,
  mode,
  decimalPlaces = 2,
}: DashboardHeaderMobileProps) => {
  return (
    <View className="gap-8">
      <View className="flex-row items-center justify-center pt-1">
        <SavingCountUp
          prefix="$"
          balance={balance ?? 0}
          apy={totalAPY ?? 0}
          lastTimestamp={lastTimestamp ?? 0}
          mode={mode}
          decimalPlaces={decimalPlaces}
          animateOnMount={false}
          classNames={{
            wrapper: 'text-foreground',
          }}
          styles={{
            wholeText: BALANCE_STYLE,
            decimalText: BALANCE_STYLE,
            decimalSeparator: BALANCE_STYLE,
          }}
        />
      </View>

      <DashboardHeaderButtonsMobile />
    </View>
  );
};

export default DashboardHeaderMobile;
