import {
  decodeAbiParameters,
  decodeFunctionData,
  erc20Abi,
  parseAbiParameters,
  parseUnits,
} from 'viem';
import { base, fuse } from 'viem/chains';

import BoringQueue_ABI from '@/lib/abis/BoringQueue';
import ETHEREUM_TELLER_ABI from '@/lib/abis/EthereumTeller';
import { ADDRESSES } from '@/lib/config';
import {
  bridgeFeeShortfallCopy,
  buildSoFuseBaseDepositCalls,
  buildSoFuseBaseWithdrawCalls,
  buildSoFuseBridgeCall,
  coversBridgeFee,
  getSoFuseBridgeRoute,
  getSoFuseMinimumMint,
  NATIVE_FEE_TOKEN,
  pickSoFuseBridgeSource,
  soFuseBridgeWildcard,
} from '@/lib/soFuseBase';

// The real client builds viem transports; only the pure helpers are under test.
jest.mock('@/lib/wagmi', () => ({ publicClient: jest.fn() }));

const SAFE = '0x1111111111111111111111111111111111111111' as const;
const decodeEid = (wildcard: `0x${string}`) =>
  decodeAbiParameters(parseAbiParameters('uint32'), wildcard)[0];

describe('soFUSE deposit on Base', () => {
  it('quotes shares at the teller rate, less 0.5%', () => {
    const amount = parseUnits('100', 18);
    expect(getSoFuseMinimumMint(amount, parseUnits('1', 18))).toBe(parseUnits('99.5', 18));
    // A share worth 1.25 FUSE mints 80 shares; the floor is 79.6.
    expect(getSoFuseMinimumMint(amount, parseUnits('1.25', 18))).toBe(parseUnits('79.6', 18));
  });

  it('never quotes a minimum for a zero amount or an unreadable rate', () => {
    expect(getSoFuseMinimumMint(0n, parseUnits('1', 18))).toBe(0n);
    expect(getSoFuseMinimumMint(parseUnits('1', 18), 0n)).toBe(0n);
  });

  it('approves the vault for exactly the Base FUSE, then deposits it, sending no value', () => {
    const amount = parseUnits('250', 18);
    const calls = buildSoFuseBaseDepositCalls(amount, 7n);
    const [approve, deposit] = calls;

    expect(calls).toHaveLength(2);
    expect(calls.every(call => call.value === 0n)).toBe(true);
    expect(approve.to).toBe(ADDRESSES.base.fuse);
    expect(decodeFunctionData({ abi: erc20Abi, data: approve.data }).args).toEqual([
      ADDRESSES.base.soFuseVault,
      amount,
    ]);
    expect(deposit.to).toBe(ADDRESSES.base.soFuseTeller);
    expect(decodeFunctionData({ abi: ETHEREUM_TELLER_ABI, data: deposit.data })).toMatchObject({
      functionName: 'deposit',
      args: [ADDRESSES.base.fuse, amount, 7n],
    });
  });
});

describe('soFUSE withdraw on Base', () => {
  it('approves the Base queue for the shares, then requests Base FUSE at a 1 bp discount', () => {
    const shares = parseUnits('12.5', 18);
    const [approve, request] = buildSoFuseBaseWithdrawCalls(shares, 604800);

    expect(approve.to).toBe(ADDRESSES.base.soFuseVault);
    expect(decodeFunctionData({ abi: erc20Abi, data: approve.data }).args).toEqual([
      ADDRESSES.base.soFuseBoringQueue,
      shares,
    ]);
    expect(request.to).toBe(ADDRESSES.base.soFuseBoringQueue);
    expect(decodeFunctionData({ abi: BoringQueue_ABI, data: request.data })).toMatchObject({
      functionName: 'requestOnChainWithdraw',
      args: [ADDRESSES.base.fuse, shares, 1, 604800],
    });
  });
});

describe('moving soFUSE between Fuse and Base', () => {
  it('sends Fuse shares through the Fuse teller to Base, paying in FUSE', () => {
    const route = getSoFuseBridgeRoute(fuse.id);
    expect(route).toMatchObject({
      from: fuse.id,
      to: base.id,
      teller: ADDRESSES.fuse.fuseTeller,
      vault: ADDRESSES.fuse.fuseVault,
      feeSymbol: 'FUSE',
    });
  });

  it('sends Base shares through the Base teller to Fuse, paying in ETH', () => {
    const route = getSoFuseBridgeRoute(base.id);
    expect(route).toMatchObject({
      from: base.id,
      to: fuse.id,
      teller: ADDRESSES.base.soFuseTeller,
      vault: ADDRESSES.base.soFuseVault,
      feeSymbol: 'ETH',
    });
  });

  it('names the destination by its LayerZero endpoint id', () => {
    expect(decodeEid(soFuseBridgeWildcard(base.id))).toBe(30184);
    expect(decodeEid(soFuseBridgeWildcard(fuse.id))).toBe(30138);
  });

  it('bridges to the same Safe, paying exactly the quoted fee as value', () => {
    const shares = parseUnits('3', 18);
    const fee = parseUnits('164', 18);
    const call = buildSoFuseBridgeCall(getSoFuseBridgeRoute(fuse.id), shares, SAFE, fee);

    expect(call.to).toBe(ADDRESSES.fuse.fuseTeller);
    expect(call.value).toBe(fee);
    const decoded = decodeFunctionData({ abi: ETHEREUM_TELLER_ABI, data: call.data });
    expect(decoded.functionName).toBe('bridge');
    const [sentShares, to, wildcard, feeToken, maxFee] = decoded.args as readonly [
      bigint,
      string,
      `0x${string}`,
      string,
      bigint,
    ];
    expect(sentShares).toBe(shares);
    expect(to.toLowerCase()).toBe(SAFE);
    expect(decodeEid(wildcard)).toBe(30184);
    expect(feeToken.toLowerCase()).toBe(NATIVE_FEE_TOKEN.toLowerCase());
    expect(maxFee).toBe(fee);
  });

  it('needs the fee plus the gas reserve in the native balance', () => {
    expect(coversBridgeFee(10n, 10n)).toBe(true);
    expect(coversBridgeFee(9n, 10n)).toBe(false);
    expect(coversBridgeFee(10n, 10n, 1n)).toBe(false);
    expect(coversBridgeFee(11n, 10n, 1n)).toBe(true);
  });

  it('says how much of which coin is missing, on which network', () => {
    expect(bridgeFeeShortfallCopy(getSoFuseBridgeRoute(base.id), parseUnits('0.00073', 18))).toBe(
      'You need 0.00073 ETH on Base in your Solid wallet for the network fee',
    );
    expect(
      bridgeFeeShortfallCopy(
        getSoFuseBridgeRoute(fuse.id),
        parseUnits('164', 18),
        parseUnits('0.01', 18),
      ),
    ).toBe('You need 164.01 FUSE on Fuse in your Solid wallet for the network fee');
  });

  it('opens on the chain holding the shares, Fuse when tied or empty', () => {
    expect(pickSoFuseBridgeSource(5n, 0n)).toBe(fuse.id);
    expect(pickSoFuseBridgeSource(0n, 5n)).toBe(base.id);
    expect(pickSoFuseBridgeSource(2n, 5n)).toBe(base.id);
    expect(pickSoFuseBridgeSource(5n, 5n)).toBe(fuse.id);
    expect(pickSoFuseBridgeSource(0n, 0n)).toBe(fuse.id);
  });
});
