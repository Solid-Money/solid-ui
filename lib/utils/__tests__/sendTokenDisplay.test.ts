import { arbitrum, fuse } from 'viem/chains';

import { USDC_STARGATE, USDT_STARGATE } from '@/constants/addresses';
import {
  sendNetworkName,
  sendNetworkNotice,
  sendTokenSubtitle,
  sendTokenSymbol,
} from '@/lib/utils/sendTokenDisplay';

jest.mock('@/lib/assets', () => ({ getAsset: (path: string) => path }));

const ARBITRUM_USDC = '0xaf88d065e77c8cC2239327C5EDb3A432268e5831';

// Balances list Fuse's bridged USDC as plain "USDC", next to Arbitrum's real USDC.
const fuseUsdc = {
  chainId: fuse.id,
  contractAddress: USDC_STARGATE,
  contractTickerSymbol: 'USDC',
  contractName: 'Stargate Bridged USDC',
};
const arbitrumUsdc = {
  chainId: arbitrum.id,
  contractAddress: ARBITRUM_USDC,
  contractTickerSymbol: 'USDC',
  contractName: 'USD Coin',
};

describe('send token display', () => {
  it("shows Fuse's bridged USDC as USDC.e, never as the same coin as Arbitrum USDC", () => {
    expect(sendTokenSymbol(fuseUsdc)).toBe('USDC.e');
    expect(sendTokenSymbol({ ...fuseUsdc, contractAddress: USDC_STARGATE.toLowerCase() })).toBe(
      'USDC.e',
    );
    expect(sendTokenSymbol(arbitrumUsdc)).toBe('USDC');
  });

  it('leaves every other symbol as the balances give it', () => {
    expect(
      sendTokenSymbol({
        chainId: fuse.id,
        contractAddress: USDT_STARGATE,
        contractTickerSymbol: 'USDT',
      }),
    ).toBe('USDT');
  });

  it('names the network on every line', () => {
    expect(sendTokenSubtitle(fuseUsdc)).toBe('Stargate Bridged USDC · Fuse network');
    expect(sendTokenSubtitle(arbitrumUsdc)).toBe('USD Coin · Arbitrum network');
    expect(sendTokenSubtitle({ ...arbitrumUsdc, contractName: 'usdc' })).toBe(
      'USDC · Arbitrum network',
    );
    expect(sendNetworkName(424242)).toBe('Chain 424242');
  });

  it('reminds the sender which network the recipient must accept', () => {
    expect(sendNetworkNotice(fuseUsdc)).toContain('This sends USDC.e on Fuse.');
  });
});
