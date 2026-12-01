import { getAddress } from 'viem';

import {
  getStockVault,
  getStockVaultByShareAddress,
  getStockVaultByShareSymbol,
  getStockVaultByStockSymbol,
  isStockVaultType,
  STOCK_VAULTS,
} from '@/constants/stockVaults';
import { StockVaultType, VaultType } from '@/lib/types';

// What was deployed on Base (chain 8453) and read back from the contracts on 2026-11-01:
// every share and stock token has 8 decimals, and every accountant started at 1e8.
const DEPLOYED = {
  AAPL: {
    stock: '0xb200000000000000000000C2e324d24d7eEcd1fb',
    vault: '0xBfe0BF0097D9AB28928ecaCdA3e33366B36517cd',
  },
  NVDA: {
    stock: '0xb20000000000000000000078ee7ce2fE4908108C',
    vault: '0x801FBB9b163271893a62dFB8568b94f4A067B9Cb',
  },
  AMZN: {
    stock: '0xb200000000000000000000d9192b6B456483C2E8',
    vault: '0xb18892DA9964D0AcB29BCfEFd4E79A63c71Ace3D',
  },
  MSFT: {
    stock: '0xB200000000000000000000Ab99cFa739E253872B',
    vault: '0xf8aA640c64F9920A6609C680551670239233ba19',
  },
  META: {
    stock: '0xb2000000000000000000008bC8786B856E61707C',
    vault: '0x79df65b0Db55F044C1AA6d223E9759EF87830e1F',
  },
  TSLA: {
    stock: '0xb2000000000000000000001e800a7f5189430cD0',
    vault: '0xA684417Baad4ba0EFE9657081F972f278e8fefB5',
  },
  GOOGL: {
    stock: '0xb2000000000000000000002D0BA3164cc74f58B7',
    vault: '0x0311d575c843A64c8114a665e75BB9b6b830c1b4',
  },
  SPCX: {
    stock: '0xb2000000000000000000007b9fcbd005511aCBd5',
    vault: '0x48B6ce342AA649f0fA5C15ee21b01B0dAd114d59',
  },
};

describe('the stock vault config', () => {
  it('lists the eight deployed vaults, keyed by their lowercase tickers', () => {
    expect(STOCK_VAULTS.map(stock => stock.ticker)).toEqual(Object.keys(DEPLOYED));
    for (const stock of STOCK_VAULTS) {
      // The backend keys each vault's APY by the same value.
      expect(stock.type).toBe(stock.ticker.toLowerCase());
      expect(Object.values(StockVaultType)).toContain(stock.type);
      expect(stock.vault).toBe(DEPLOYED[stock.ticker].vault);
      expect(stock.stockToken.address).toBe(DEPLOYED[stock.ticker].stock);
      expect(stock.shareSymbol).toBe(`so${stock.ticker}`);
      expect(stock.stockToken.symbol).toBe(`${stock.ticker}c`);
      expect(stock.shareDecimals).toBe(8);
      expect(stock.stockToken.decimals).toBe(8);
    }
  });

  it('names the companies behind the stock tokens', () => {
    expect(getStockVault(StockVaultType.AAPL)?.stockToken.name).toBe('Apple Inc.');
    expect(getStockVault(StockVaultType.SPCX)?.stockToken.name).toBe(
      'Space Exploration Technologies Corp.',
    );
  });

  // viem refuses to encode a mixed-case address whose checksum is wrong, so a typo here
  // would only show as a deposit that cannot be sent.
  it('holds checksummed addresses, none of them shared between vaults', () => {
    const addresses = STOCK_VAULTS.flatMap(stock => [
      stock.vault,
      stock.teller,
      stock.accountant,
      stock.boringQueue,
      stock.stockToken.address,
    ]);
    for (const address of addresses) expect(getAddress(address)).toBe(address);
    expect(new Set(addresses.map(address => address.toLowerCase())).size).toBe(addresses.length);
  });

  it('finds a vault by its share, its stock token or its type, in any casing', () => {
    const aapl = getStockVault(StockVaultType.AAPL);
    expect(getStockVaultByShareSymbol('SOAAPL')).toBe(aapl);
    expect(getStockVaultByStockSymbol('aaplc')).toBe(aapl);
    expect(getStockVaultByShareAddress(DEPLOYED.AAPL.vault.toLowerCase())).toBe(aapl);
    expect(getStockVaultByShareSymbol('soEURC')).toBeUndefined();
    expect(getStockVaultByShareSymbol(undefined)).toBeUndefined();
    expect(isStockVaultType(StockVaultType.NVDA)).toBe(true);
    expect(isStockVaultType(VaultType.EUR)).toBe(false);
    expect(isStockVaultType(undefined)).toBe(false);
  });
});
