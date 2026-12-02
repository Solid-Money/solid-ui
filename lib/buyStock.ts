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

/**
 * Opens the swap form to sell a stock token: `stock`'s token (AAPLc) into USDC on Base.
 * Only the stock tokens in the wallet can be swapped; shares earning in the stock's
 * yield are withdrawn first.
 */
export const openSellStock = (stock: StockVault) =>
  useSwapState.getState().actions.openSwap({
    entryPoint: 'stocks',
    input: { address: stock.stockToken.address, chainId: base.id },
    output: { address: ADDRESSES.base.usdc, chainId: base.id },
  });
