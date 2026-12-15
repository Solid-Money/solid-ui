import { Redirect, useLocalSearchParams } from 'expo-router';

import StockScreen from '@/components/Stocks/StockPage/StockScreen';
import { path } from '@/constants/path';
import { getStockVaultByTicker } from '@/constants/stockVaults';

export default function EarnStock() {
  const { ticker } = useLocalSearchParams<{ ticker?: string }>();
  const stock = getStockVaultByTicker(ticker);
  // An unknown ticker (an old or mistyped link) lands on the list instead.
  if (!stock) return <Redirect href={path.EARN_STOCKS} />;
  return <StockScreen stock={stock} />;
}
