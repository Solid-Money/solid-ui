import { formatUnits, zeroAddress } from 'viem';
import { base, mainnet } from 'viem/chains';

import {
  findAdditionalCollateral,
  worksAsCollateral,
} from '@/components/Card/Credit/collateralDiscovery';
import {
  COLLATERAL_LABEL,
  collateralName,
  formatLtv,
} from '@/components/Card/NewCardDetails/SpendMode/useCreditModeFigures';
import {
  assetMoney,
  heldTokenUnits,
  spendableIconOf,
} from '@/components/Card/NewCardDetails/SpendMode/useSpendableAssetRows';
import { buildSpendOrderRows } from '@/components/Card/SpendOrder/spendOrderRows';
import { EURC_TOKENS } from '@/constants/bridge';
import { CHAIN_NAMES } from '@/constants/chains';
import { swapAssetKey } from '@/constants/swapChains';
import { ADDRESSES } from '@/lib/config';
import { TokenType } from '@/lib/types';
import { matchesAsset } from '@/lib/utils/cardSpendable';
import { spendAssetKeyOf } from '@/lib/utils/spendOrder';
import { formatSwapAmount } from '@/lib/utils/swap/format';

import type { CardAssetDeposit } from '@/components/Card/CardAssetAddButton';
import type {
  SpendableAssetIcon,
  SpendableAssetRow,
} from '@/components/Card/NewCardDetails/SpendMode/useSpendableAssetRows';
import type { CardSpendableAsset } from '@/constants/cardSpendableAssets';
import type { CreditCollateralAsset } from '@/hooks/useCardCreditPositions';
import type { SwapSide } from '@/lib/swapDefaults';
import type { TokenBalance } from '@/lib/types';

export type CardAssetsMode = 'cash' | 'credit';

export interface CardAssetIdentity {
  key: string;
  name: string;
  symbol?: string;
  icon?: SpendableAssetIcon;
  logoUrl?: string;
  subtitle?: string;
}

export interface CardAssetRow extends CardAssetIdentity {
  value: string;
  valueUsd?: number;
  detail?: string;
  moveFrom?: SwapSide;
}

export interface CardAssetSuggestion extends CardAssetIdentity {
  deposit?: CardAssetDeposit;
}

export interface CardAssetList {
  usable: CardAssetRow[];
  unavailable: CardAssetRow[];
  suggestions: CardAssetSuggestion[];
  totalUsd: number;
  heldCount: number;
  usableCount: number;
}

export const CARD_ASSETS_LABEL: Record<CardAssetsMode, string> = {
  cash: 'Assets your card spends',
  credit: 'Assets that work with Credit',
};

export const CARD_ETH_ON_BASE = { chainId: base.id, address: ADDRESSES.base.weth };

const tokenSide = (token: TokenBalance): SwapSide => ({
  chainId: token.chainId,
  address: token.type === TokenType.NATIVE ? zeroAddress : token.contractAddress,
});
const collateralKey = (asset: CreditCollateralAsset) =>
  swapAssetKey({ chainId: asset.chainId, address: asset.token });

const sourceEth = (token: TokenBalance) =>
  token.chainId === mainnet.id &&
  token.type === TokenType.NATIVE &&
  token.contractTickerSymbol === 'ETH';

const isYield = (symbol: string) => symbol.startsWith('so');
const isStablecoin = (symbol: string) =>
  ['USDC', 'USDT', 'EURC', 'USDC.E', 'USDT0'].includes(symbol.toUpperCase());

const suggestionSubtitle = (symbol?: string, chainId?: number, caption?: string) => {
  const network = chainId && CHAIN_NAMES[chainId];
  if (!network || !symbol || isYield(symbol)) return caption;
  return caption ? `${caption} · on ${network}` : `On ${network}`;
};

const creditSubtitle = (asset: CreditCollateralAsset): string | undefined => {
  const ltv = formatLtv(asset.ltvWad);
  return isYield(asset.symbol) && ltv ? `${ltv} · keeps earning` : ltv;
};

const cashAssetRow = (row: SpendableAssetRow): CardAssetRow => {
  if (row.icon === 'cardCredit') return { ...row, valueUsd: row.separateValueUsd };
  const earns = isYield(row.name);
  const crypto = !earns && !isStablecoin(row.name);
  const units = `${formatSwapAmount(row.amount)} ${row.name}`;
  const hasFiatValue = row.usd > 0 || row.value.startsWith('€');
  return {
    ...row,
    name: row.subtitle && (earns || crypto) ? row.subtitle : row.name,
    subtitle: earns ? 'Keeps earning' : crypto ? 'Sold at market price' : row.subtitle,
    value: hasFiatValue ? row.value : units,
    valueUsd: row.usd > 0 ? row.usd : undefined,
    detail: hasFiatValue ? units : undefined,
  };
};

const collateralAssetRow = (asset: CreditCollateralAsset): CardAssetRow => {
  const amount = Number(formatUnits(asset.amount, asset.decimals));
  const units = `${formatSwapAmount(amount)} ${asset.symbol}`;
  const usd = Number(formatUnits(asset.valueUsd, 6));
  return {
    key: collateralKey(asset),
    name: collateralName(asset),
    symbol: asset.symbol,
    icon: spendableIconOf(asset.symbol),
    value: asset.priceUsable
      ? asset.valueEur === undefined
        ? assetMoney(usd, 'USD')
        : assetMoney(Number(formatUnits(asset.valueEur, 6)), 'EUR')
      : units,
    valueUsd: asset.priceUsable
      ? usd || amount * Number(formatUnits(asset.priceUsd, 6))
      : undefined,
    detail: asset.priceUsable ? units : undefined,
    subtitle: creditSubtitle(asset),
  };
};

const walletAssetRow = (token: TokenBalance): CardAssetRow => {
  const symbol = token.contractTickerSymbol;
  const amount = heldTokenUnits(token);
  const units = `${formatSwapAmount(amount)} ${symbol}`;
  const quote = amount * (token.quoteRate ?? 0);
  const valueUsd = Number.isFinite(quote) && quote > 0 ? quote : undefined;
  const euro = symbol === 'EURC';
  const name =
    symbol === 'ETH' ? 'Ethereum' : isYield(symbol) ? COLLATERAL_LABEL[symbol]?.label : symbol;
  return {
    key: swapAssetKey(tokenSide(token)),
    name: name ?? symbol,
    symbol,
    icon: spendableIconOf(symbol),
    logoUrl: symbol === 'ETH' ? undefined : token.logoUrl,
    value: euro
      ? assetMoney(amount, 'EUR')
      : valueUsd === undefined
        ? units
        : assetMoney(valueUsd, 'USD'),
    valueUsd,
    detail: euro || valueUsd !== undefined ? units : undefined,
  };
};

const unavailableToken = (
  token: TokenBalance,
  subtitle: string,
  canMove: boolean,
): CardAssetRow => ({
  ...walletAssetRow(token),
  subtitle: canMove ? 'On Ethereum' : subtitle,
  moveFrom: canMove ? tokenSide(token) : undefined,
});

const findCashSuggestions = (
  assets: readonly CardSpendableAsset[],
  wallet: readonly TokenBalance[],
  collateral: readonly CreditCollateralAsset[],
): CardAssetSuggestion[] => {
  const held = [
    ...wallet,
    ...collateral
      .filter(asset => asset.amount > 0n)
      .map(asset => ({
        chainId: asset.chainId,
        contractAddress: asset.token,
        contractTickerSymbol: asset.symbol,
      })),
  ];
  const heldKeys = new Set(
    assets
      .filter(asset => held.some(token => matchesAsset(token, asset)))
      .map(asset => spendAssetKeyOf(asset.symbol)),
  );

  return [...buildSpendOrderRows(assets, []).values()]
    .filter(row => !heldKeys.has(row.key))
    .map(({ key, name, icon }) => {
      const asset = assets.find(asset => spendAssetKeyOf(asset.symbol) === key);
      const chainId = asset?.chainIds?.[0];
      const token = asset?.addresses?.[0];
      const symbol = asset?.symbol;
      return {
        key,
        name,
        icon,
        subtitle: suggestionSubtitle(
          symbol,
          chainId,
          symbol && isYield(symbol) ? 'Keeps earning' : undefined,
        ),
        deposit: chainId && token && symbol ? { chainId, token, symbol } : undefined,
      };
    });
};

export function buildCardAssetLists({
  tokens,
  spendable,
  allCash,
  activeCash,
  collateral,
  baseSpendingOff,
  canMove,
}: {
  tokens: readonly TokenBalance[];
  spendable: { rows: readonly SpendableAssetRow[]; totalUsd: number };
  allCash: readonly CardSpendableAsset[];
  activeCash: readonly CardSpendableAsset[];
  collateral: readonly CreditCollateralAsset[];
  baseSpendingOff: boolean;
  canMove: boolean;
}): Record<CardAssetsMode, CardAssetList> {
  const wallet = new Map(
    tokens
      .filter(token => heldTokenUnits(token) > 0)
      .map(token => [swapAssetKey(tokenSide(token)), token]),
  );
  const supportedCredit = collateral.filter(worksAsCollateral);
  const creditKeys = new Set(supportedCredit.map(collateralKey));
  const collateralByKey = new Map(collateral.map(asset => [collateralKey(asset), asset]));
  const cashKeys = new Set(
    [...wallet]
      .filter(([, token]) => activeCash.some(asset => matchesAsset(token, asset)))
      .map(([key]) => key),
  );
  const targetKey = swapAssetKey(CARD_ETH_ON_BASE);
  const cashMove =
    canMove &&
    activeCash.some(
      asset =>
        asset.chainIds?.includes(base.id) &&
        asset.addresses?.includes(CARD_ETH_ON_BASE.address.toLowerCase()),
    );
  const creditMove = canMove && creditKeys.has(targetKey);
  const heldKeys = new Set([
    ...wallet.keys(),
    ...collateral.filter(asset => asset.amount > 0n).map(collateralKey),
  ]);
  const cash: CardAssetList = {
    usable: spendable.rows.map(cashAssetRow),
    unavailable: [],
    suggestions: findCashSuggestions(activeCash, [...wallet.values()], collateral),
    totalUsd: spendable.totalUsd,
    heldCount: heldKeys.size,
    usableCount: cashKeys.size,
  };
  const heldCredit = supportedCredit.flatMap(asset => {
    if (asset.amount > 0n) {
      return [{ row: collateralAssetRow(asset), usd: Number(formatUnits(asset.valueUsd, 6)) }];
    }
    // The wallet can observe a delivery before the credit lens refreshes its balance.
    const token = wallet.get(collateralKey(asset));
    if (!token) return [];
    return [
      {
        row: {
          ...walletAssetRow(token),
          name: collateralName(asset),
          subtitle: creditSubtitle(asset),
        },
        usd: heldTokenUnits(token) * (token.quoteRate ?? 0),
      },
    ];
  });
  const credit: CardAssetList = {
    usable: heldCredit.map(asset => asset.row),
    unavailable: [],
    suggestions: findAdditionalCollateral(
      collateral,
      asset => asset.amount > 0n || wallet.has(collateralKey(asset)),
    ).map(asset => ({
      key: collateralKey(asset),
      name: collateralName(asset),
      symbol: asset.symbol,
      icon: spendableIconOf(asset.symbol),
      subtitle: suggestionSubtitle(asset.symbol, asset.chainId, creditSubtitle(asset)),
      deposit: { chainId: asset.chainId, token: asset.token, symbol: asset.symbol },
    })),
    totalUsd: heldCredit.reduce((sum, asset) => sum + asset.usd, 0),
    heldCount: heldKeys.size,
    usableCount: heldCredit.length,
  };

  for (const key of heldKeys) {
    const token = wallet.get(key);
    const recorded = collateralByKey.get(key);
    if (!cashKeys.has(key)) {
      if (token) {
        const isExcluded = allCash.some(asset => matchesAsset(token, asset));
        const isDisabledEurc =
          baseSpendingOff &&
          token.chainId === base.id &&
          token.contractAddress.toLowerCase() === EURC_TOKENS[base.id]?.address.toLowerCase();
        cash.unavailable.push(
          unavailableToken(
            token,
            isExcluded
              ? 'Excluded from spend order'
              : isDisabledEurc
                ? 'Euro spending is off'
                : unavailableReason(token),
            cashMove && sourceEth(token),
          ),
        );
      } else if (recorded) {
        cash.unavailable.push({
          ...collateralAssetRow(recorded),
          subtitle: recorded.escrowed > 0n ? 'Locked as collateral' : 'Unavailable for Cash',
        });
      }
    }
    if (!creditKeys.has(key)) {
      if (recorded?.escrowed) {
        credit.unavailable.push({
          ...collateralAssetRow(recorded),
          subtitle: 'Locked for existing loan',
        });
      } else if (token) {
        const reason =
          cashKeys.has(key) && isStablecoin(token.contractTickerSymbol)
            ? 'Cash only'
            : unavailableReason(token);
        credit.unavailable.push(unavailableToken(token, reason, creditMove && sourceEth(token)));
      }
    }
  }

  for (const list of [cash, credit]) {
    list.unavailable.sort(
      (a, b) =>
        Number(!!b.moveFrom) - Number(!!a.moveFrom) || (b.valueUsd ?? 0) - (a.valueUsd ?? 0),
    );
  }
  return { cash, credit };
}

function unavailableReason(token: TokenBalance): string {
  const network = CHAIN_NAMES[token.chainId];
  return network ? `${network} · unsupported` : 'Unsupported asset';
}
