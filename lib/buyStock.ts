import { base } from 'viem/chains';

import { type StockVault } from '@/constants/stockVaults';
import { ADDRESSES } from '@/lib/config';
import { useSwapState } from '@/store/swapStore';

/**
 * Opens the swap form to buy a stock token: USDC on Base into `stock`'s token (AAPLc),
 * the same network, so no bridge stands between the purchase and the stock deposit.
 * The user can still pick something else to pay with.
 */
export const openBuyStock = (stock: StockVault) =>
  useSwapState.getState().actions.openSwap({
    entryPoint: 'stocks',
    input: { address: ADDRESSES.base.usdc, chainId: base.id },
    output: { address: stock.stockToken.address, chainId: base.id },
  });
