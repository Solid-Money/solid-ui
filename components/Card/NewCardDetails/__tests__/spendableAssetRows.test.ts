import { zeroAddress } from 'viem';
import { base, fuse, mainnet } from 'viem/chains';

import { buildCardAssetLists, CARD_ETH_ON_BASE } from '@/components/Card/CardAssets/cardAssetLists';
import {
  buildSpendableAssetRows,
  cardCreditAssetRow,
  withCardCreditRow,
} from '@/components/Card/NewCardDetails/SpendMode/useSpendableAssetRows';
import { USDC_STARGATE, USDT_STARGATE } from '@/constants/addresses';
import { baseSpendableAssets, CARD_SPENDABLE_ASSETS } from '@/constants/cardSpendableAssets';
import { ADDRESSES } from '@/lib/config';
import { SOBTC_ADDRESSES, WBTC_BASE } from '@/lib/soBtc';
import { CardCreditSummary, TokenBalance, TokenType } from '@/lib/types';
import { withoutExcludedAssets } from '@/lib/utils/cardSpendable';

import type { CreditCollateralAsset } from '@/hooks/useCardCreditPositions';

jest.mock('@/hooks/useBalances', () => ({ useBalances: jest.fn() }));
jest.mock('@/hooks/useCardSpendableBalance', () => ({
  useAllCardSpendableAssets: jest.fn(),
  useCardSpendableAssets: jest.fn(),
}));
jest.mock('@/hooks/useVaultExchangeRate', () => ({ useVaultExchangeRate: jest.fn() }));
jest.mock('@/hooks/useMainCurrency', () => ({ useMainCurrency: jest.fn() }));
jest.mock('@/hooks/useCardCredit', () => ({ useCardCredit: jest.fn() }));
jest.mock('@/hooks/useSpendOrder', () => ({ useSpendOrder: jest.fn() }));
jest.mock('@/hooks/useCardCreditPositions', () => ({}));
jest.mock('@/hooks/useCardSpendRegistration', () => ({}));
jest.mock('@/hooks/useCollateralOrder', () => ({}));
jest.mock('@/lib/assets', () => ({ getAsset: jest.fn() }));
jest.mock('@/lib/wagmi', () => ({}));
// A test build has no Base soUSD or soETH vault configured; give it production's, as a
// production build names them.
jest.mock('@/lib/config', () => {
  const actual = jest.requireActual('@/lib/config');
  return {
    ...actual,
    ADDRESSES: {
      ...actual.ADDRESSES,
      base: {
        ...actual.ADDRESSES.base,
        vault: actual.PRODUCTION_VAULT_ADDRESSES.base.vault,
        soEthVault: actual.PRODUCTION_VAULT_ADDRESSES.base.soEthVault,
      },
    },
  };
});

const EURC = '0x60a3E35Cc302bFA44Cb288Bc5a4F316Fdb1adb42';
const BASE_USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const BASE_USDT = '0xfde4C96c8593536E31F229EA8f37b2ADa2699bb2';
const CBBTC = '0xcbB7C0000aB88B473b1f5aFd9ef808440eed33Bf';
const WETH = '0x4200000000000000000000000000000000000006';
const SOL = '0x311935Cd80B76769bF2ecC9D8Ab7635b2139cf82';
const AAVE = '0x63706e401c06ac8513145b7687A14804d17f814b';
const CBZEC = '0xB2000000000000000000008501b13360000cb2EC';
const BASE_SOUSD = '0x3c0c8f95D7f4265B2dc5575eBc37a6945c7a7A31';
const BASE_SOETH = '0x9b0e0EFA48C00eBEeA845AeA197F0bB71529D235';

const token = (overrides: Partial<TokenBalance>): TokenBalance => ({
  contractTickerSymbol: 'USDC',
  contractName: 'USD Coin',
  contractAddress: USDC_STARGATE,
  balance: '0',
  contractDecimals: 6,
  quoteRate: 1,
  type: TokenType.ERC20,
  chainId: fuse.id,
  ...overrides,
});

/** The Figma 29120:9364 holdings: $100 USDC, $40 USDT, 18.47 soUSD, €74.20 EURC. */
const HOLDINGS: TokenBalance[] = [
  token({ balance: '100000000' }),
  token({ contractTickerSymbol: 'USDT', contractAddress: USDT_STARGATE, balance: '40000000' }),
  token({
    contractTickerSymbol: 'soUSD',
    contractAddress: ADDRESSES.fuse.vault,
    balance: '18470000',
    quoteRate: 1.0828,
  }),
  token({
    contractTickerSymbol: 'EURC',
    contractAddress: EURC,
    balance: '74200000',
    quoteRate: 1.1658,
    chainId: base.id,
  }),
];

describe('buildSpendableAssetRows', () => {
  it('lists the Fuse stablecoins and soUSD, with the shares under soUSD', () => {
    const { rows, totalUsd, dollarUsd } = buildSpendableAssetRows(
      HOLDINGS,
      CARD_SPENDABLE_ASSETS,
      undefined,
    );

    expect(rows.map(row => [row.name, row.subtitle, row.value, row.detail])).toEqual([
      ['USDC', undefined, '$100.00', undefined],
      ['USDT', undefined, '$40.00', undefined],
      ['soUSD', 'USD Yield', '$20.00', '18.47 soUSD'],
    ]);
    // EURC is held but euro spending is off, so it is not spendable and not counted.
    expect(totalUsd).toBeCloseTo(160, 1);
    expect(dollarUsd).toBeCloseTo(160, 1);
  });

  it('lists rows in the cardholder’s spend order', () => {
    const { rows } = buildSpendableAssetRows(
      HOLDINGS,
      CARD_SPENDABLE_ASSETS,
      undefined,
      undefined,
      ['USD_YIELD', 'USDT', 'USDC'],
    );

    expect(rows.map(row => row.name)).toEqual(['soUSD', 'USDT', 'USDC']);
  });

  it('adds EURC in euros, at its dollar value in the balance but not in what Cash spends', () => {
    const { rows, totalUsd, dollarUsd } = buildSpendableAssetRows(
      HOLDINGS,
      [...CARD_SPENDABLE_ASSETS, ...baseSpendableAssets([EURC])],
      undefined,
    );

    expect(rows.at(-1)).toMatchObject({
      name: 'EURC',
      subtitle: 'Euro purchases',
      value: '€74.20',
      detail: '≈ $86.50',
      isDollar: false,
    });
    expect(totalUsd).toBeCloseTo(246.5, 1);
    expect(dollarUsd).toBeCloseTo(160, 1);
  });

  it('values soEUR at its vault rate in euros, and in dollars through the EURC quote', () => {
    const { rows } = buildSpendableAssetRows(
      [
        ...HOLDINGS,
        token({
          contractTickerSymbol: 'soEUR',
          contractAddress: ADDRESSES.base.soEurcVault,
          balance: '10000000',
          quoteRate: 0,
          chainId: base.id,
        }),
      ],
      [...CARD_SPENDABLE_ASSETS, ...baseSpendableAssets([EURC, ADDRESSES.base.soEurcVault])],
      1.02,
    );

    const soEur = rows.find(row => row.name === 'soEUR');
    expect(soEur).toMatchObject({ value: '€10.20', detail: '10.00 soEUR', subtitle: 'EUR Yield' });
    expect(soEur?.usd).toBeCloseTo(10.2 * 1.1658, 4);
  });

  it('values soEUR through the card euro rate when the Safe holds no EURC', () => {
    const soUsd = HOLDINGS[2];
    const { rows, totalUsd, dollarUsd } = buildSpendableAssetRows(
      [
        soUsd,
        token({
          contractTickerSymbol: 'soEUR',
          contractAddress: ADDRESSES.base.soEurcVault,
          balance: '10000000',
          quoteRate: 0,
          chainId: base.id,
        }),
      ],
      [...CARD_SPENDABLE_ASSETS, ...baseSpendableAssets([EURC, ADDRESSES.base.soEurcVault])],
      1.017,
      1.125,
    );

    expect(rows.find(row => row.name === 'soEUR')?.usd).toBeCloseTo(10.17 * 1.125, 4);
    // The balance counts both vaults; Cash, which pays dollar purchases, still counts soUSD alone.
    expect(totalUsd).toBeCloseTo(18.47 * 1.0828 + 10.17 * 1.125, 4);
    expect(dollarUsd).toBeCloseTo(18.47 * 1.0828, 4);
  });

  it('leaves out an asset the Safe does not hold', () => {
    const { rows } = buildSpendableAssetRows([HOLDINGS[0]], CARD_SPENDABLE_ASSETS, undefined);

    expect(rows.map(row => row.name)).toEqual(['USDC']);
  });

  it('lists nothing before the balances load', () => {
    expect(buildSpendableAssetRows(undefined, CARD_SPENDABLE_ASSETS, undefined)).toEqual({
      rows: [],
      totalUsd: 0,
      dollarUsd: 0,
    });
  });

  /**
   * The Base instance's list holds dollars and crypto as well as euros. Every address used to
   * be filed under EURC, which would have called USDC, USDT and the collateral "EURC for euro
   * purchases".
   */
  describe('the Base spend tokens', () => {
    it("names each by its own address, in the backend's draw order", () => {
      const assets = baseSpendableAssets([
        BASE_USDC,
        BASE_USDT,
        EURC,
        ADDRESSES.base.soEurcVault,
        BASE_SOUSD,
        BASE_SOETH,
        CBBTC,
        WETH,
        SOL,
        AAVE,
        CBZEC,
      ]);

      expect(assets.map(asset => [asset.symbol, asset.qualifier])).toEqual([
        ['USDC', undefined],
        ['USDT', undefined],
        ['EURC', 'for euro purchases'],
        ['soEUR', 'for euro purchases'],
        ['soUSD', undefined],
        ['soETH', undefined],
        ['cbBTC', undefined],
        ['WETH', undefined],
        ['SOL', undefined],
        ['AAVE', undefined],
        ['cbZEC', undefined],
      ]);
      expect(assets.every(asset => asset.chainIds?.[0] === base.id)).toBe(true);
    });

    it('leaves out an address this build cannot name rather than calling it EURC', () => {
      expect(baseSpendableAssets(['0x000000000000000000000000000000000000dEaD', EURC])).toEqual([
        expect.objectContaining({ symbol: 'EURC' }),
      ]);
    });

    it('lists Base USDC as a dollar row and Bitcoin by name, in dollars, with its amount', () => {
      const { rows, dollarUsd } = buildSpendableAssetRows(
        [
          token({ contractAddress: BASE_USDC, balance: '25000000', chainId: base.id }),
          token({
            contractTickerSymbol: 'cbBTC',
            contractAddress: CBBTC,
            balance: '120000',
            contractDecimals: 8,
            quoteRate: 80_000,
            chainId: base.id,
          }),
        ],
        baseSpendableAssets([BASE_USDC, CBBTC]),
        undefined,
      );

      expect(rows.map(row => [row.icon, row.name, row.subtitle, row.value, row.detail])).toEqual([
        ['usdc', 'USDC', undefined, '$25.00', undefined],
        // 0.0012 BTC at $80,000.
        ['cbbtc', 'cbBTC', 'Bitcoin', '$96.00', '0.0012 cbBTC'],
      ]);
      // Bitcoin counts in the balance, not as dollars.
      expect(dollarUsd).toBeCloseTo(25, 4);
    });

    it('lists Base soUSD as a dollar row named for Base, and soETH as ETH Yield in dollars', () => {
      const { rows, dollarUsd, totalUsd } = buildSpendableAssetRows(
        [
          token({
            contractTickerSymbol: 'soUSD',
            contractAddress: BASE_SOUSD,
            balance: '10000000',
            quoteRate: 1.0885,
            chainId: base.id,
          }),
          token({
            contractTickerSymbol: 'soETH',
            contractAddress: BASE_SOETH,
            balance: '500000000000000000',
            contractDecimals: 18,
            quoteRate: 2_100,
            chainId: base.id,
          }),
        ],
        baseSpendableAssets([BASE_SOUSD, BASE_SOETH]),
        undefined,
      );

      expect(rows.map(row => [row.icon, row.name, row.subtitle, row.value, row.detail])).toEqual([
        ['sousd', 'soUSD', 'USD Yield on Base', '$10.89', '10.00 soUSD'],
        ['soeth', 'soETH', 'ETH Yield', '$1,050.00', '0.5 soETH'],
      ]);
      // soETH counts in the balance, not as dollars.
      expect(dollarUsd).toBeCloseTo(10.885, 4);
      expect(totalUsd).toBeCloseTo(1060.885, 4);
    });

    // Nov 18: both were dropped from the panel for want of an icon while the backend spent them.
    it('lists Base soBTC as BTC Yield and Base WBTC as Wrapped Bitcoin, in dollars', () => {
      const { rows, dollarUsd, totalUsd } = buildSpendableAssetRows(
        [
          token({
            contractTickerSymbol: 'WBTC',
            contractAddress: WBTC_BASE,
            balance: '310000',
            contractDecimals: 8,
            quoteRate: 100_000,
            chainId: base.id,
          }),
          token({
            contractTickerSymbol: 'soBTC',
            contractAddress: SOBTC_ADDRESSES.base.vault,
            balance: '1000000',
            contractDecimals: 8,
            quoteRate: 90_000,
            chainId: base.id,
          }),
        ],
        baseSpendableAssets([WBTC_BASE, SOBTC_ADDRESSES.base.vault]),
        undefined,
      );

      // In the default spend order: BTC Yield, then Wrapped Bitcoin.
      expect(
        rows.map(row => [row.icon, row.spendKey, row.name, row.subtitle, row.value, row.detail]),
      ).toEqual([
        ['sobtc', 'BTC_YIELD', 'soBTC', 'BTC Yield', '$900.00', '0.01 soBTC'],
        ['wbtc', 'WBTC', 'WBTC', 'Wrapped Bitcoin', '$310.00', '0.0031 WBTC'],
      ]);
      expect(dollarUsd).toBe(0);
      expect(totalUsd).toBeCloseTo(1210, 4);
    });
  });

  /** Eli, Nov 4: card credit heads the list, since every purchase uses it first. */
  describe('card credit', () => {
    const credit = (overrides: Partial<CardCreditSummary> = {}): CardCreditSummary => ({
      availableUsd: 10,
      pendingUsd: 0,
      lifetimeGrantedUsd: 10,
      lifetimeSpentUsd: 0,
      spendable: true,
      sources: [],
      ...overrides,
    });

    it('reads what is left, used first', () => {
      expect(cardCreditAssetRow(credit({ availableUsd: 12.5 }))).toEqual({
        key: 'card-credit',
        icon: 'cardCredit',
        name: 'Card bonus',
        subtitle: 'Used first',
        value: '$12.50',
        usd: 0,
        separateValueUsd: 12.5,
        amount: 0,
        isDollar: false,
      });
    });

    it.each([
      ['no summary', undefined],
      ['nothing left', credit({ availableUsd: 0, pendingUsd: 4 })],
      ['no active card to spend it with', credit({ spendable: false })],
    ])('is left out with %s', (_label, summary) => {
      expect(cardCreditAssetRow(summary)).toBeNull();
    });

    it('goes on top and adds nothing to the balance', () => {
      const breakdown = buildSpendableAssetRows(HOLDINGS, CARD_SPENDABLE_ASSETS, 1.0);
      const withCredit = withCardCreditRow(breakdown, credit());

      expect(withCredit.rows.map(row => row.icon)).toEqual([
        'cardCredit',
        ...breakdown.rows.map(row => row.icon),
      ]);
      expect(withCredit.totalUsd).toBe(breakdown.totalUsd);
      expect(withCredit.dollarUsd).toBe(breakdown.dollarUsd);
    });
  });
});

describe('card asset eligibility', () => {
  const ethereum = token({
    chainId: mainnet.id,
    contractTickerSymbol: 'ETH',
    contractAddress: zeroAddress,
    contractDecimals: 18,
    type: TokenType.NATIVE,
    balance: '12000000000000000',
    quoteRate: 4500,
  });
  const fakeWeth = token({
    ...ethereum,
    chainId: base.id,
    contractTickerSymbol: 'WETH',
    contractAddress: '0x0000000000000000000000000000000000000001',
    type: TokenType.ERC20,
  });
  const wethCollateral: CreditCollateralAsset = {
    chainId: base.id,
    token: WETH,
    symbol: 'WETH',
    decimals: 18,
    amount: 0n,
    valueUsd: 0n,
    priceUsable: true,
    ltvWad: 600_000_000_000_000_000n,
    priceUsd: 4_500_000_000n,
    priceInBand: true,
    escrowed: 0n,
    loose: 0n,
    escrowedValueUsd: 0n,
    ltWad: 750_000_000_000_000_000n,
    liquidationBonusBps: 0,
    repayFeeBps: 0,
    listedAsCollateral: true,
    countsTowardPower: true,
  };

  it('offers a move only for native ETH and only where canonical Base WETH is usable', () => {
    const tokens = [HOLDINGS[0], ethereum, fakeWeth];
    const allCash = [...CARD_SPENDABLE_ASSETS, ...baseSpendableAssets([WETH])];
    expect(CARD_ETH_ON_BASE).toEqual({ address: WETH, chainId: base.id });
    const lists = buildCardAssetLists({
      tokens,
      spendable: buildSpendableAssetRows(tokens, allCash, undefined),
      allCash,
      activeCash: allCash,
      collateral: [{ ...wethCollateral, countsTowardPower: false }],
      baseSpendingOff: false,
      canMove: true,
    });

    expect(lists.cash).toMatchObject({ usableCount: 1, heldCount: 3, totalUsd: 100 });
    expect(lists.cash.unavailable).toMatchObject([
      { name: 'Ethereum', moveFrom: { address: zeroAddress, chainId: mainnet.id } },
      { name: 'WETH', moveFrom: undefined },
    ]);
    expect(lists.cash.suggestions.map(asset => asset.key)).toEqual(['USDT', 'USD_YIELD', 'ETH']);
    expect(lists.cash.suggestions.at(-1)?.deposit).toEqual({
      chainId: base.id,
      token: WETH,
      symbol: 'WETH',
    });
    expect(lists.credit.suggestions).toHaveLength(0);
    expect(lists.credit.unavailable).toMatchObject([
      { name: 'USDC', subtitle: 'Cash only' },
      { name: 'Ethereum', moveFrom: undefined },
      { name: 'WETH', moveFrom: undefined },
    ]);
  });

  it('counts locked collateral only in Credit and honors Cash exclusions and euro activation', () => {
    const tokens = [HOLDINGS[0], HOLDINGS[3], ethereum];
    const activeCash = withoutExcludedAssets(CARD_SPENDABLE_ASSETS, ['USDC']);
    const locked = {
      ...wethCollateral,
      amount: 10n ** 17n,
      escrowed: 10n ** 17n,
      valueUsd: 450_000_000n,
    };
    const lists = buildCardAssetLists({
      tokens,
      spendable: buildSpendableAssetRows(tokens, activeCash, undefined),
      allCash: CARD_SPENDABLE_ASSETS,
      activeCash,
      collateral: [locked],
      baseSpendingOff: true,
      canMove: true,
    });

    expect(lists.cash).toMatchObject({ usableCount: 0, heldCount: 4, totalUsd: 0 });
    expect(lists.cash.unavailable).toMatchObject([
      { name: 'Ethereum', subtitle: 'Locked as collateral' },
      { name: 'USDC', subtitle: 'Excluded from spend order' },
      { name: 'EURC', subtitle: 'Euro spending is off' },
      { name: 'Ethereum', moveFrom: undefined },
    ]);
    expect(lists.credit).toMatchObject({ usableCount: 1, heldCount: 4, totalUsd: 450 });
    expect(lists.credit.usable).toMatchObject([
      { name: 'Ethereum', subtitle: 'LTV 60%', detail: '0.1 WETH' },
    ]);
    expect(lists.cash.suggestions.map(asset => asset.key)).toEqual(['USDT', 'USD_YIELD']);
    expect(lists.credit.suggestions).toHaveLength(0);
    expect(lists.credit.unavailable.find(row => row.symbol === 'ETH')?.moveFrom).toEqual({
      address: zeroAddress,
      chainId: mainnet.id,
    });
  });

  it('keeps token amounts compact while retaining a tiny holding and its value', () => {
    const dust = token({ ...ethereum, chainId: base.id, balance: '1' });
    const tokens = [dust, HOLDINGS[2], HOLDINGS[0]];
    const lists = buildCardAssetLists({
      tokens,
      spendable: buildSpendableAssetRows(tokens, CARD_SPENDABLE_ASSETS, undefined),
      allCash: CARD_SPENDABLE_ASSETS,
      activeCash: CARD_SPENDABLE_ASSETS,
      collateral: [],
      baseSpendingOff: false,
      canMove: false,
    });

    expect(lists.cash.heldCount).toBe(3);
    expect(lists.cash.usable).toMatchObject([
      { name: 'USDC', detail: '100 USDC', valueUsd: 100 },
      { name: 'USD Yield', detail: '18.47 soUSD' },
    ]);
    expect(lists.cash.unavailable).toMatchObject([
      { name: 'Ethereum', subtitle: 'Base · unsupported', detail: '<0.000001 ETH' },
    ]);
    expect(lists.cash.unavailable[0].valueUsd).toBeGreaterThan(0);
  });

  it.each([
    [1e-13, 100],
    [1.5e-12, 1500],
    [1e21, 1e36],
  ])('values a wallet holding at a quote of %s', (quoteRate, valueUsd) => {
    const lists = buildCardAssetLists({
      tokens: [token({ ...ethereum, balance: (10n ** 33n).toString(), quoteRate })],
      spendable: { rows: [], totalUsd: 0 },
      allCash: [],
      activeCash: [],
      collateral: [],
      baseSpendingOff: false,
      canMove: false,
    });

    expect(lists.cash.unavailable).toMatchObject([{ valueUsd }]);
    expect(lists.credit.unavailable).toMatchObject([{ valueUsd }]);
  });

  it('uses the contract collateral rules for a stablecoin that can back Credit', () => {
    const tokens = [HOLDINGS[0]];
    const lists = buildCardAssetLists({
      tokens,
      spendable: buildSpendableAssetRows(tokens, CARD_SPENDABLE_ASSETS, undefined),
      allCash: CARD_SPENDABLE_ASSETS,
      activeCash: CARD_SPENDABLE_ASSETS,
      collateral: [
        {
          ...wethCollateral,
          chainId: fuse.id,
          token: USDC_STARGATE,
          symbol: 'USDC',
          amount: 100_000_000n,
          valueUsd: 100_000_000n,
          decimals: 6,
          ltvWad: 800_000_000_000_000_000n,
        },
      ],
      baseSpendingOff: false,
      canMove: true,
    });

    expect(lists.credit.usable).toMatchObject([{ name: 'USDC', subtitle: 'LTV 80%' }]);
    expect(lists.credit.unavailable).toHaveLength(0);
  });

  it('updates Credit suggestions when a wallet deposit arrives before the collateral read', () => {
    const baseEth = token({ ...fakeWeth, contractAddress: WETH });
    const allCash = [...CARD_SPENDABLE_ASSETS, ...baseSpendableAssets([WETH])];
    const listsFor = (tokens: TokenBalance[]) =>
      buildCardAssetLists({
        tokens,
        spendable: buildSpendableAssetRows(tokens, allCash, undefined),
        allCash,
        activeCash: allCash,
        collateral: [wethCollateral],
        baseSpendingOff: false,
        canMove: true,
      });

    expect(listsFor([ethereum]).credit.suggestions).toMatchObject([
      {
        name: 'Ethereum',
        subtitle: 'LTV 60% · on Base',
        deposit: { chainId: base.id, token: WETH },
      },
    ]);
    const lists = listsFor([ethereum, baseEth]);
    expect(lists.credit.suggestions).toHaveLength(0);
    expect(lists.credit.usable).toMatchObject([{ name: 'Ethereum', value: '$54.00' }]);
    expect(lists.cash.suggestions.map(asset => asset.key)).not.toContain('ETH');
  });

  it('shows paused collateral that the lens reports before the wallet does', () => {
    const lists = buildCardAssetLists({
      tokens: [],
      spendable: { rows: [], totalUsd: 0 },
      allCash: [],
      activeCash: [],
      collateral: [
        {
          ...wethCollateral,
          amount: 10n ** 17n,
          loose: 10n ** 17n,
          valueUsd: 450_000_000n,
          countsTowardPower: false,
        },
      ],
      baseSpendingOff: false,
      canMove: true,
    });

    expect(lists.credit).toMatchObject({ heldCount: 1, usableCount: 0, usable: [] });
    expect(lists.credit.unavailable).toMatchObject([
      { name: 'Ethereum', subtitle: 'Collateral paused', valueUsd: 450 },
    ]);
  });
});
