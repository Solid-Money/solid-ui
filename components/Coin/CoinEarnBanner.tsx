import { useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { formatUnits, parseUnits } from 'viem';

import { formatYieldAmount, openYieldProduct } from '@/components/Earn/yieldProducts';
import { getVaultKey } from '@/constants/withdraw';
import { useMaxAPY } from '@/hooks/useAnalytics';
import { useSavingsVaults } from '@/hooks/useSavingsVaults';
import { formatTokenAmount, portfolioAssetId } from '@/lib/portfolio';
import { TokenBalance, Vault, VaultType } from '@/lib/types';
import { formatTokenUnits, sumTokenUnits, TokenUnits } from '@/lib/utils/tokenUnits';
import { getVaultCurrencySymbol } from '@/lib/vaultCurrency';
import {
  getAllowedTokensForChain,
  getVaultDepositConfig,
  getVaultDepositToken,
  LIVE_VAULTS,
} from '@/lib/vaults';

import EarnBanner from './EarnBanner';

const EARN_BANNER_SYMBOLS = ['USDC', 'USDT', 'EURC', 'ETH'];
const EARN_BANNER_VAULTS = LIVE_VAULTS.filter(vault =>
  [VaultType.USDC, VaultType.EUR, VaultType.ETH].includes(vault.type),
);
const SLIM_BANNER_BREAKPOINT = 390;

type EarnOffer = {
  vault: Vault;
  symbol: string;
  balance: TokenUnits;
  balanceUsd: number;
};

const getEarnOffer = (token: TokenBalance, tokens: TokenBalance[]): EarnOffer | undefined => {
  const assetId = portfolioAssetId(token);
  const family = tokens.filter(held => portfolioAssetId(held) === assetId);

  for (const vault of EARN_BANNER_VAULTS) {
    const { supportedChains } = getVaultDepositConfig(vault);
    const balances: TokenUnits[] = [];
    let offerSymbol: string | undefined;
    let balanceUsd = 0;

    for (const held of family) {
      if (!supportedChains.includes(held.chainId)) continue;

      // Match the deposit contract as well as the chain. A ticker can name
      // several contracts, including on chains where Yield accepts only one.
      const symbol = getAllowedTokensForChain(held.chainId, vault).find(
        key =>
          EARN_BANNER_SYMBOLS.includes(key) &&
          getVaultDepositToken(held.chainId, key)?.address.toLowerCase() ===
            held.contractAddress.toLowerCase(),
      );
      if (!symbol) continue;

      const raw = BigInt(held.balance || '0');
      if (raw <= 0n) continue;
      const decimals = held.contractDecimals;
      balances.push({ raw, decimals });
      offerSymbol ??= symbol;
      if (vault.type === VaultType.ETH) {
        balanceUsd += Number(formatUnits(raw, decimals)) * (held.quoteRate ?? 0);
      }
    }

    if (offerSymbol)
      return { vault, symbol: offerSymbol, balance: sumTokenUnits(balances), balanceUsd };
  }
};

/** The idle cash to the cent, kept in token units: `$18.98`, or `<$0.01` under a cent. */
const formatIdleCash = (amount: TokenUnits, currency: string) =>
  amount.raw * 100n < 10n ** BigInt(amount.decimals)
    ? `<${currency}0.01`
    : `${currency}${formatTokenUnits(amount, 2, 2)}`;

/** The idle ETH kept short and in token units, the way `formatTokenAmount` shortens a number. */
const formatIdleEth = (amount: TokenUnits) => {
  const one = 10n ** BigInt(amount.decimals);
  if (amount.raw >= 1000n * one) return formatTokenUnits(amount, 2, 2);
  if (amount.raw >= one) return formatTokenUnits(amount, 4, 2);
  // About four significant digits: the leading zeros after the point, plus three.
  const leadingPlaces = amount.decimals - amount.raw.toString().length + 1;
  return formatTokenUnits(amount, Math.min(8, leadingPlaces + 3));
};

/** Figma 31247:16253 and 31247:16245. */
const EarnBannerRow = ({ vault, symbol, balance, balanceUsd }: EarnOffer) => {
  const { width } = useWindowDimensions();
  const { maxAPY } = useMaxAPY(vault.type);
  const { vaults } = useSavingsVaults();
  const vaultKey = getVaultKey(vault.vaultToken);
  const savings = vaults.find(holding => holding.key === vaultKey);
  const name = vault.vaultName;
  const apyText = Number.isFinite(maxAPY) && maxAPY > 0 ? maxAPY.toFixed(1) : '0.0';
  const apyTenths = parseUnits(apyText, 1);
  const apyLabel = apyTenths > 0n ? `${apyText}%` : undefined;
  // APY is in tenths of a percent, so the product has three extra decimal places.
  const yearlyYield = { raw: balance.raw * apyTenths, decimals: balance.decimals + 3 };
  const isEth = vault.type === VaultType.ETH;
  const meetsEstimateMinimum = isEth
    ? (balanceUsd * Number(apyText)) / 100 >= 1
    : yearlyYield.raw >= 10n ** BigInt(yearlyYield.decimals);

  // Someone who already holds this Yield product reads the idle amount itself.
  const idleLabel = isEth
    ? `${formatIdleEth(balance)} ETH`
    : formatIdleCash(balance, getVaultCurrencySymbol(vault.type));

  let subtitle = `Put it in ${name}`;
  if (savings) {
    subtitle =
      savings.balance > 0
        ? `Move it to ${name}, with your ${formatYieldAmount(savings.balance, vault.type)}`
        : `Move it to ${name}`;
  } else if (apyLabel && meetsEstimateMinimum) {
    subtitle += isEth
      ? ` · ~${formatTokenAmount(Number(formatUnits(yearlyYield.raw, yearlyYield.decimals)))} ETH a year`
      : ` · about ${getVaultCurrencySymbol(vault.type)}${formatTokenUnits(yearlyYield, 2, 2)} a year`;
  } else if (apyLabel && vault.type === VaultType.USDC) {
    subtitle += ' · withdraw anytime';
  }

  return (
    <EarnBanner
      rate={apyLabel}
      subject={`${apyLabel ? 'a year ' : ''}on ${savings ? `this ${idleLabel}` : `your ${symbol}`}`}
      subtitle={subtitle}
      slim={width < SLIM_BANNER_BREAKPOINT}
      accessibilityHint={`Opens ${name}`}
      onPress={() => router.push(openYieldProduct(vault.type))}
    />
  );
};

const CoinEarnBanner = ({
  token,
  tokens,
}: {
  token: TokenBalance | undefined;
  tokens: TokenBalance[];
}) => {
  const offer = token && getEarnOffer(token, tokens);
  return offer ? <EarnBannerRow {...offer} /> : null;
};

export default CoinEarnBanner;
