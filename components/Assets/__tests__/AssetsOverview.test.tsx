import React from 'react';
import { router } from 'expo-router';

import { cashToken, portfolioFixture, spendFixture } from '@/components/Assets/__tests__/fixtures';
import { AssetsOverview } from '@/components/Assets/AssetsScreen';
import HomeAssetsCard from '@/components/Home/NewHome/HomeAssetsCard';
import HomeAssetsSummaryCard, {
  buildHomeAssetsSummary,
} from '@/components/Home/NewHome/HomeAssetsSummaryCard';
import { path } from '@/constants/path';
import { STOCK_VAULTS } from '@/constants/stockVaults';
import { PRODUCTION_VAULT_ADDRESSES } from '@/lib/config';
import { groupPortfolioCash } from '@/lib/portfolio';

const { act, create } = jest.requireActual('react-test-renderer');
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), canGoBack: () => false, replace: jest.fn() },
}));
jest.mock('@/lib/wagmi', () => ({}));
jest.mock('@/lib/assets', () => ({ getAsset: (path: string) => path }));
jest.mock('@/hooks/usePortfolio', () => ({ usePortfolio: jest.fn() }));
jest.mock('@/hooks/useActivityRefresh', () => ({ useActivityRefresh: jest.fn() }));
jest.mock('@/hooks/useWirexBankAccounts', () => ({ useWirexUnifiedBalances: jest.fn() }));
// Its lib/api import loads Sentry's ESM build, which Jest can't parse; the quotes are props here.
jest.mock('@/hooks/useStockPrices', () => ({ useStockPrices: jest.fn() }));
jest.mock('@/components/Card/NewCardDetails/SpendMode/useSpendModeFigures', () => ({
  useSpendModeFigures: jest.fn(),
}));
jest.mock(
  '@/components/PageLayout',
  () =>
    function MockPageLayout({ children, additionalContent }: any) {
      return (
        <>
          {children}
          {additionalContent}
        </>
      );
    },
);
jest.mock('@/components/ui/text', () => ({ Text: 'Text' }));
jest.mock('@/components/ui/skeleton', () => 'Skeleton');
jest.mock('@/components/Earn/YieldIcon', () => 'YieldIcon');
jest.mock('@/components/RenderTokenIcon', () => 'TokenIcon');
jest.mock('@/lib/getTokenIcon', () => () => ({ type: 'image', source: 'token-icon' }));
jest.mock('@/components/BalanceHeadline', () => ({
  BalanceHeadline: ({ balance, label }: any) =>
    jest.requireActual('react').createElement('Text', null, `${label} $${balance.toFixed(2)}`),
}));
jest.mock('@/lib/utils', () => ({
  cn: (...classes: unknown[]) => classes.filter(Boolean).join(' '),
  formatBalanceUSD: (value: number) =>
    value > 0 && value < 0.01 ? '<$0.01' : `$${value.toFixed(2)}`,
  formatNumber: (value: number) => String(value),
}));
let root: any;
const refresh = jest.fn(async () => {});
const render = (changes = {}, stockQuotes?: any) =>
  act(() => {
    root = create(
      <AssetsOverview
        portfolio={{ ...portfolioFixture, ...changes }}
        figures={spendFixture}
        bankBalances={[]}
        refetchAll={refresh}
        isRefreshing={false}
        stockQuotes={stockQuotes}
      />,
    );
  });
const press = (label: string) =>
  act(() => root.root.findAllByProps({ accessibilityLabel: label })[0].props.onPress());
const textContent = (node = root.root) =>
  node
    .findAllByType('Text')
    .map((node: any) =>
      node.children
        .filter((item: any) => typeof item === 'string' || typeof item === 'number')
        .join(''),
    )
    .join(' ');
afterEach(() => {
  act(() => root?.unmount());
  jest.clearAllMocks();
});

it('renders the reconciled total and keeps small assets collapsed initially', () => {
  render();
  expect(textContent()).toContain('$3218.40');
  expect(textContent()).toContain('$2868.40');
  expect(textContent()).toContain('−$350.00');
  expect(textContent()).toContain('Show 2 small balances');
  expect(textContent()).not.toContain('SMALL1');
  const small = root.root.findAll(
    (node: any) => node.props.onPress && node.props.accessibilityState?.expanded === false,
  )[0];
  act(() => small.props.onPress());
  expect(textContent()).toContain('SMALL1');
  expect(textContent()).toContain('$3218.40');
});
it('opens the existing coin detail for a wallet holding and the Credit page for repayment', () => {
  render();
  press('View USDC');
  expect(router.push).toHaveBeenCalledWith(expect.stringMatching(/^\/coins\/1-/));
  press('View Borrowed');
  expect(router.push).toHaveBeenLastCalledWith('/card/credit');
});
it('names the share token on Earn rows and opens its coin page', () => {
  render();
  const text = textContent();
  expect(text).toContain('2,365.50 soUSD · backs your credit');
  expect(text).toContain('0.0761 soETH');
  press('View soETH');
  expect(router.push).toHaveBeenCalledWith(expect.stringMatching(/^\/coins\/8453-0x/i));
});
it('shows APY on each earning row while wallet USDC, ETH and FUSE remain without APY', () => {
  render();
  for (const [label, apy] of [
    ['View soUSD', '4.5% APY'],
    ['View soETH', '2.9% APY'],
    ['View Locked FUSE', '2.9% APY'],
  ]) {
    expect(textContent(root.root.findAllByProps({ accessibilityLabel: label })[0])).toContain(apy);
  }
  for (const label of ['View USDC', 'View ETH', 'View FUSE']) {
    expect(textContent(root.root.findAllByProps({ accessibilityLabel: label })[0])).not.toContain(
      'APY',
    );
  }
  expect(textContent()).toContain('$3218.40');
});
it('labels a production share in Crypto without giving an unknown token with the same name APY', () => {
  const cryptoAssets = groupPortfolioCash([
    {
      ...cashToken('soUSD', '24.7749', 1.085, 122),
      commonId: undefined,
      contractAddress: PRODUCTION_VAULT_ADDRESSES.fuse.vault,
    },
    {
      ...cashToken('soUSD', '10', 1, 122),
      commonId: undefined,
      contractAddress: '0x9999999999999999999999999999999999999999',
    },
  ]);
  render({
    cryptoAssets,
    earnAssets: portfolioFixture.earnAssets.map(asset => ({ ...asset, valueUsd: 0 })),
    lockedFuse: 0,
  });
  const rows = root.root.findAllByProps({ accessibilityLabel: 'View soUSD' });
  expect(textContent(rows[0])).toContain('4.5% APY');
  expect(textContent(rows[rows.length - 1])).not.toContain('APY');
  expect(textContent()).toContain('$3218.40');
});
it('keeps the balance visible and marks APY unavailable instead of inventing a rate', () => {
  render({ earnAssets: portfolioFixture.earnAssets.map(asset => ({ ...asset, apy: undefined })) });
  expect(textContent(root.root.findAllByProps({ accessibilityLabel: 'View soUSD' })[0])).toContain(
    'APY —',
  );
  expect(textContent()).not.toContain('0.0% APY');
  expect(textContent()).toContain('$3218.40');
});
it('opens the Credit page for escrow-only shares and Earn when no share is in the wallet', () => {
  render();
  press('View soUSD');
  expect(router.push).toHaveBeenCalledTimes(1);
  expect(router.push).toHaveBeenLastCalledWith('/card/credit');
  render({
    earnAssets: portfolioFixture.earnAssets.map(asset => ({
      ...asset,
      backsCredit: false,
      walletTokens: [],
      shareNetworkCount: 2,
    })),
  });
  expect(textContent()).toContain('2,365.50 soUSD · 2 networks');
  press('View soUSD');
  expect(router.push).toHaveBeenCalledWith({ pathname: '/savings', params: { vault: 'usdc' } });
});
it('groups holdings as Stablecoins, Earn (with the FUSE lock) and Crypto, in that order', () => {
  render();
  const titles = root.root
    .findAllByType('Text')
    .map((node: any) => node.children.join(''))
    .filter((title: string) => ['Stablecoins', 'Earn', 'Crypto', 'Cash', 'Locked'].includes(title));
  expect(titles).toEqual(['Stablecoins', 'Earn', 'Crypto']);
  const text = textContent();
  expect(text).toContain('180.00 USDC · 3 networks');
  expect(text).toContain('0.0091 ETH');
  expect(text).toContain('1,000.00 FUSE');
  expect(text).toContain('Locked FUSE');
  expect(text).not.toContain('$2990.00');
});
it('shows the yield estimate per day, per month when a day is under a cent, or not at all', () => {
  render();
  expect(textContent()).toContain('+$0.35 / day est.');
  render({ dailyYield: 0.0035, monthlyYield: 0.107 });
  expect(textContent()).toContain('+$0.11 / month est.');
  expect(textContent()).not.toContain('day est.');
  render({ dailyYield: 0.0001, monthlyYield: 0.003 });
  expect(textContent()).not.toContain('est.');
});
it('keeps an unavailable total distinct from zero without asking the user to retry', () => {
  render({ isError: true, totalAssets: undefined, netBalance: undefined, gaps: ['wallet'] });
  expect(textContent()).not.toContain('$3218.40');
  expect(textContent()).toContain('—');
  // Retried quietly (lib/portfolioHealth) and reported to developers, never announced.
  expect(textContent()).not.toContain('unavailable');
  expect(textContent()).not.toContain('Retry');
  expect(root.root.findAllByProps({ accessibilityLabel: 'Retry balances' })).toHaveLength(0);
  expect(refresh).not.toHaveBeenCalled();
});
it('does not show invented credit terms or a repayment action while the position is unavailable', () => {
  render({ creditDetailsAvailable: false, isError: true, gaps: ['credit.details'] });
  expect(textContent()).toContain('Card credit');
  expect(textContent()).not.toContain('unavailable');
  expect(textContent()).not.toContain('left to spend');
  expect(textContent()).not.toContain('Repay');
  expect(root.root.findAllByProps({ accessibilityLabel: 'View Borrowed' })).toHaveLength(0);
});
it('returns home when the overview is opened without a navigation history', () => {
  render();
  press('Back');
  expect(router.replace).toHaveBeenCalledWith('/');
});
const renderHome = (changes = {}) =>
  act(() => {
    root = create(<HomeAssetsCard portfolio={{ ...portfolioFixture, ...changes }} />);
  });
it('shows the three largest holdings on home, and Show more opens the rest in place', () => {
  renderHome();
  const titles = [
    ...new Set(
      root.root
        .findAll((node: any) => node.props.accessibilityLabel?.startsWith('View '))
        .map((node: any) => node.props.accessibilityLabel),
    ),
  ];
  expect(titles).toEqual(['View USD Yield', 'View ETH Yield', 'View USDC']);
  expect(textContent()).toContain('4.5% APY');
  expect(textContent()).not.toContain('soUSD');
  press('Show all assets');
  expect(router.push).not.toHaveBeenCalled();
  const expandedTitles = [
    ...new Set(
      root.root
        .findAll((node: any) => node.props.accessibilityLabel?.startsWith('View '))
        .map((node: any) => node.props.accessibilityLabel),
    ),
  ];
  expect(expandedTitles).toEqual(
    expect.arrayContaining(['View Locked FUSE', 'View ETH', 'View FUSE']),
  );
  expect(textContent()).toContain('Show less');
  press('Show fewer assets');
  expect(textContent()).toContain('Show more');
});
it('opens each home row on its own page', () => {
  renderHome();
  press('View USD Yield');
  expect(router.push).toHaveBeenLastCalledWith({ pathname: '/savings', params: { vault: 'usdc' } });
  press('View USDC');
  expect(router.push).toHaveBeenLastCalledWith(expect.stringMatching(/^\/coins\//));
});
it('keeps borrowing off the home card', () => {
  renderHome();
  expect(textContent()).not.toContain('Borrowed');
  expect(textContent()).not.toContain('−$350.00');
});
it('drops Show more when there are three holdings or fewer', () => {
  renderHome({
    earnAssets: portfolioFixture.earnAssets.map(asset => ({ ...asset, valueUsd: 0 })),
    lockedFuse: 0,
    stableAssets: portfolioFixture.stableAssets,
    cryptoAssets: [],
  });
  expect(root.root.findAllByProps({ accessibilityLabel: 'Show all assets' })).toHaveLength(0);
  expect(textContent()).toContain('USDC');
});
it('shows no Assets section at all for a new account', () => {
  renderHome({
    earnAssets: portfolioFixture.earnAssets.map(asset => ({ ...asset, valueUsd: 0 })),
    lockedFuse: 0,
    stableAssets: [],
    cryptoAssets: [],
  });
  expect(root.toJSON()).toBeNull();
});
it('shows a share token the savings reads miss as its product, not as soUSD', () => {
  // A development build sees a production soUSD as a wallet token.
  const cryptoAssets = groupPortfolioCash([
    {
      ...cashToken('soUSD', '2000', 1.083, 122),
      commonId: undefined,
      contractAddress: PRODUCTION_VAULT_ADDRESSES.fuse.vault,
    },
  ]);
  renderHome({
    earnAssets: portfolioFixture.earnAssets.map(asset => ({ ...asset, valueUsd: 0 })),
    lockedFuse: 0,
    cryptoAssets,
  });
  expect(textContent()).toContain('USD Yield');
  expect(textContent()).toContain('$2166.00');
  expect(textContent()).toContain('4.5% APY');
  expect(root.root.findAllByProps({ accessibilityLabel: 'View soUSD' })).toHaveLength(0);
});
it('never tells the user that balances are unavailable or asks them to retry', () => {
  renderHome({ isError: true, gaps: ['savings.eth.price'] });
  expect(textContent()).toContain('USD Yield');
  expect(textContent()).not.toContain('unavailable');
  expect(textContent()).not.toContain('retry');
});
it('keeps the saved rows on home while none of the balance can be read', () => {
  const nothingRead = {
    isError: true,
    gaps: ['wallet'],
    netBalance: undefined,
    totalAssets: undefined,
    earnAssets: [],
    stableAssets: [],
    cryptoAssets: [],
    cashAssets: [],
    lockedFuse: 0,
    lockedTotal: 0,
    pendingWithdrawals: [],
  };
  act(() => {
    root = create(
      <HomeAssetsCard
        portfolio={{ ...portfolioFixture, ...nothingRead }}
        lastKnown={[
          {
            key: 'earn:usdc',
            title: 'USD Yield',
            value: 2560,
            icon: { type: 'yield', vaultType: 'usdc' as never },
            href: '/savings',
          },
        ]}
      />,
    );
  });
  expect(textContent()).toContain('USD Yield');
  expect(textContent()).not.toContain('unavailable');
  // Once something is read again the live rows take over: here there are none, so it hides.
  act(() => {
    root.update(
      <HomeAssetsCard
        portfolio={{ ...portfolioFixture, ...nothingRead, netBalance: 0, totalAssets: 0 }}
        lastKnown={null}
      />,
    );
  });
  expect(root.toJSON()).toBeNull();
});
it('stays out of the way when nothing could be listed yet', () => {
  renderHome({
    isError: true,
    gaps: ['wallet'],
    earnAssets: [],
    stableAssets: [],
    cryptoAssets: [],
    cashAssets: [],
    lockedFuse: 0,
    lockedTotal: 0,
    pendingWithdrawals: [],
  });
  expect(root.toJSON()).toBeNull();
});

it('lists wallet assets and yield products individually in the pilot', () => {
  const portfolio = {
    ...portfolioFixture,
    eurYield: {
      valueEur: 50,
      valueUsdEstimate: 55,
      shareAmount: 50,
      escrowedShareAmount: 0,
      backsCredit: false,
      apy: 5.9,
    },
  };
  act(() => {
    root = create(<HomeAssetsSummaryCard portfolio={portfolio} />);
  });

  expect(root.root.findAllByProps({ accessibilityLabel: 'View Cash' })).toHaveLength(0);
  expect(root.root.findAllByProps({ accessibilityLabel: 'View Earn' })).toHaveLength(0);
  for (const [label, detail, value] of [
    ['USD Yield', '4.5% APY', '$2560.00'],
    ['ETH Yield', '2.9% APY', '$310.00'],
    ['EUR Yield', '5.9% APY', '€50.00'],
    ['USDC', '180.00 USDC', '$180.00'],
    ['ETH', '0.0091 ETH', '$36.40'],
    ['FUSE', '1,000.00 FUSE', '$12.00'],
    ['SMALL1', '0.0001 SMALL1', '<$0.01'],
    ['SMALL2', '0.0001 SMALL2', '<$0.01'],
  ]) {
    const row = root.root.findAllByProps({ accessibilityLabel: `View ${label}` })[0];
    expect(textContent(row)).toContain(detail);
    expect(textContent(row)).toContain(value);
  }
  expect(textContent()).not.toMatch(/Card debt|Borrowed/);

  press('View ETH Yield');
  expect(router.push).toHaveBeenLastCalledWith({ pathname: '/savings', params: { vault: 'eth' } });
  press('View ETH');
  expect(router.push).toHaveBeenLastCalledWith(
    '/coins/1-0x0000000000000000000000000000000000000000',
  );
});

it('skips old group totals and Borrowed while restoring individual holdings from saved snapshots', () => {
  const portfolio = { ...portfolioFixture, isLoading: true };
  const saved = buildHomeAssetsSummary(portfolioFixture);
  act(() => {
    root = create(
      <HomeAssetsSummaryCard
        portfolio={portfolio}
        lastKnown={[
          {
            key: 'earn-summary',
            title: 'Earn',
            value: 2870,
            apy: 4.5,
            icon: { type: 'kind', kind: 'usd' },
            href: path.EARN,
          },
          {
            key: 'cash-summary',
            title: 'Cash',
            value: 228.4,
            icon: { type: 'kind', kind: 'usdc' },
            href: path.ASSETS,
          },
          {
            key: 'borrowed',
            title: 'Borrowed',
            value: -350,
            icon: { type: 'kind', kind: 'usd' },
            href: path.CARD_CREDIT,
          },
        ]}
      />,
    );
  });
  expect(textContent()).not.toContain('Borrowed');
  expect(root.root.findAllByProps({ accessibilityLabel: 'View Cash' })).toHaveLength(0);
  expect(root.root.findAllByProps({ accessibilityLabel: 'View Earn' })).toHaveLength(0);

  act(() => {
    root.update(<HomeAssetsSummaryCard portfolio={portfolio} lastKnown={saved} />);
  });
  expect(textContent()).toContain('0.0091 ETH');
  expect(textContent()).toContain('0.0001 SMALL2');
  expect(textContent()).toContain('USD Yield');
  expect(textContent()).toContain('ETH Yield');
});

it('hides the Home Assets card when the account only has debt', () => {
  const portfolio = {
    ...portfolioFixture,
    earnAssets: [],
    cryptoAssets: [],
    stableAssets: [],
    lockedFuse: 0,
  };
  act(() => {
    root = create(<HomeAssetsSummaryCard portfolio={portfolio} />);
  });
  expect(root.toJSON()).toBeNull();
});

it('includes a yield product with shares whose value is unavailable', () => {
  const portfolio = {
    ...portfolioFixture,
    earnAssets: portfolioFixture.earnAssets.map(asset =>
      asset.vault.type === 'eth' ? { ...asset, valueUsd: undefined } : asset,
    ),
  };
  act(() => {
    root = create(<HomeAssetsSummaryCard portfolio={portfolio} />);
  });
  const row = root.root.findAllByProps({ accessibilityLabel: 'View ETH Yield' })[0];
  expect(textContent(row)).toContain('—');
});

it('lists stock tokens under Stocks, out of Crypto, with the day’s move, and opens the stock page', () => {
  const anthropic = STOCK_VAULTS.find(stock => stock.ticker === 'ANT')!;
  const nvidia = STOCK_VAULTS.find(stock => stock.ticker === 'NVDA')!;
  const stockToken = (symbol: string, address: string, balance: string, rate: number) => ({
    ...cashToken(symbol, balance, rate, 8453),
    commonId: undefined,
    contractAddress: address,
  });
  const cryptoAssets = groupPortfolioCash([
    cashToken('ETH', '0.0091', 4000),
    stockToken('ANTc', anthropic.stockToken.address, '0.1711', 115),
    // Alchemy names NVIDIA's token NVDA; the row still says NVDAc.
    stockToken('NVDA', nvidia.stockToken.address, '0.0672', 150),
    // A stock token on another network is not ours: it stays in Crypto.
    { ...stockToken('AAPLc', STOCK_VAULTS[0].stockToken.address, '1', 300), chainId: 1 },
  ]);
  render({ cryptoAssets }, { [anthropic.type]: { priceUsd: 115, changePercent: 7.54 } });

  const titles = root.root
    .findAllByType('Text')
    .map((node: any) => node.children.join(''))
    .filter((title: string) => ['Stocks', 'Crypto'].includes(title));
  expect(titles).toEqual(['Stocks', 'Crypto']);

  const ant = root.root.findAllByProps({ accessibilityLabel: 'View Anthropic' })[0];
  expect(textContent(ant)).toContain('0.1711 ANTc');
  expect(textContent(ant)).toContain('+7.54% today');
  const nvda = root.root.findAllByProps({ accessibilityLabel: 'View NVIDIA' })[0];
  expect(textContent(nvda)).toContain('0.0672 NVDAc');
  expect(textContent(nvda)).not.toContain('today');
  expect(root.root.findAllByProps({ accessibilityLabel: 'View ANTc' })).toHaveLength(0);
  expect(root.root.findAllByProps({ accessibilityLabel: 'View AAPLc' }).length).toBeGreaterThan(0);

  press('View Anthropic');
  expect(router.push).toHaveBeenLastCalledWith('/earn/stocks/ANT');
});

it('opens the stock page from a stock yield row, not the share token page', () => {
  const apple = STOCK_VAULTS.find(stock => stock.ticker === 'AAPL')!;
  render({
    earnAssets: portfolioFixture.earnAssets.map(asset =>
      asset.vault.type === apple.type
        ? {
            ...asset,
            valueUsd: 300,
            shareAmount: 1,
            walletShareAmount: 1,
            walletTokens: [
              { ...cashToken(apple.shareSymbol, '1', 300, 8453), contractAddress: apple.vault },
            ],
          }
        : asset,
    ),
  });

  press(`View ${apple.shareSymbol}`);
  expect(router.push).toHaveBeenLastCalledWith('/earn/stocks/AAPL');
});

it('opens the stock page from a Home stock token row, with or without a yield', () => {
  const anthropic = STOCK_VAULTS.find(stock => stock.ticker === 'ANT')!;
  const cryptoAssets = groupPortfolioCash([
    cashToken('ETH', '0.0091', 4000),
    {
      ...cashToken('ANTc', '0.1711', 115, 8453),
      commonId: undefined,
      contractAddress: anthropic.stockToken.address,
    },
  ]);
  const portfolio = { ...portfolioFixture, cryptoAssets };

  expect(buildHomeAssetsSummary(portfolio).find(asset => asset.title === 'ANTc')?.href).toBe(
    '/earn/stocks/ANT',
  );
  act(() => {
    root = create(<HomeAssetsSummaryCard portfolio={portfolio} />);
  });
  press('View ANTc');
  expect(router.push).toHaveBeenLastCalledWith('/earn/stocks/ANT');
  // Other coins still open their own page.
  press('View ETH');
  expect(router.push).toHaveBeenLastCalledWith(
    '/coins/1-0x0000000000000000000000000000000000000000',
  );
});

it('keeps a stock token held only as card collateral on the Assets fallback', () => {
  const anthropic = STOCK_VAULTS.find(stock => stock.ticker === 'ANT')!;
  const cryptoAssets = groupPortfolioCash(
    [],
    [
      {
        ...cashToken('ANTc', '0.1711', 115, 8453),
        commonId: undefined,
        contractAddress: anthropic.stockToken.address,
      },
    ],
  );
  expect(cryptoAssets[0].heldInWallet).toBe(false);

  const row = buildHomeAssetsSummary({ ...portfolioFixture, cryptoAssets }).find(
    asset => asset.title === 'ANTc',
  );
  expect(row?.href).toBe(path.ASSETS);
});
