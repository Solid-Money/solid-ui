import { useMemo } from 'react';

import { CardSpendableAsset } from '@/constants/cardSpendableAssets';
import { BASE_SPEND_DEPLOYMENT } from '@/constants/spendModuleDeployments';
import { useBalances } from '@/hooks/useBalances';
import { useBaseCore } from '@/hooks/useBaseCore';
import { useCardSpendDeployments } from '@/hooks/useEuroSpendEnablement';
import { useMainCurrency } from '@/hooks/useMainCurrency';
import { useSpendOrder } from '@/hooks/useSpendOrder';
import { useVaultExchangeRate } from '@/hooks/useVaultExchangeRate';
import {
  baseEurcUsdQuote,
  cardSpendableAssetsFor,
  matchesAsset,
  soEurUsdPerShare,
  sumCardSpendableUSD,
  withoutExcludedAssets,
} from '@/lib/utils/cardSpendable';

/**
 * The assets this cardholder's card can spend: the Fuse set, plus EURC on Base once they
 * have enabled euro spending. See `cardSpendableAssetsFor`.
 *
 * Until the deployment list answers this is the Fuse set alone, so the figure can rise
 * when it lands but never shows EURC to someone who has not enabled it.
 */
export const useAllCardSpendableAssets = (): CardSpendableAsset[] => {
  const { data } = useCardSpendDeployments();
  // The stocks only for a Safe on Base's v3 core; a v2 card never lists what it cannot spend.
  const { v3SpendTokens } = useBaseCore();

  return useMemo(
    () => cardSpendableAssetsFor(data?.deployments, v3SpendTokens),
    [data?.deployments, v3SpendTokens],
  );
};

/**
 * {@link useAllCardSpendableAssets} less the ones the cardholder told the card never to use
 * (the Spend order screen's "Your card won't use"). The card never draws on those, so they are
 * left out of the Spendable figure, its tooltip and "Your balance" — counting them would quote
 * spending power the card will not use. Credit collateral is read elsewhere and is not affected.
 */
export const useCardSpendableAssets = (): CardSpendableAsset[] => {
  const all = useAllCardSpendableAssets();
  const { excluded } = useSpendOrder();

  return useMemo(() => withoutExcludedAssets(all, excluded), [all, excluded]);
};

/**
 * USD of the user's own holdings that a card with no balance of its own can
 * spend — the "Spendable" figure in the home balance breakdown. What counts is
 * {@link useCardSpendableAssets}.
 *
 * Reads the token balances the screen has already loaded (same query key as
 * `useWalletTokens`), so it costs no extra network work.
 *
 * This is spending *power*, not granted permission: it says what the card could
 * reach, and deliberately does not subtract the on-chain caps a user has yet to
 * register for, or a purchase the issuer has authorized but not settled. Those
 * belong to the card screen, where the permission is granted — showing them here
 * would make a fully funded account read as $0 spendable for the seconds before its
 * registration query lands.
 *
 * Loading until the deployment list first answers, too. Balances are restored from disk on
 * launch, so without this the figure read the Fuse set alone — a euro cardholder's dollar
 * cents — and then jumped to the full balance when the list landed.
 *
 * "Not yet answered" is pending while fetching or paused: a launch offline pauses the query,
 * and `isLoading` alone reads a paused query as settled. A list that fails without cached
 * data leaves the Fuse-only subtotal with an error. A disabled query (no user yet) is idle.
 *
 * soEUR counts at the price the spend-mode sheet's "Your balance" gives it, so the Cash figure
 * above that panel matches it. It waits on that price the same way, rather than landing without
 * the soEUR and then jumping: the soEUR rate, and the card's euro rate when no Base EURC quote
 * stands in for it. `isSoEurPricePending` is that wait alone, for a screen that ignores the rest.
 *
 * `baseUsd` is the part of `data` held on Base. One card payment is paid by one instance, so a
 * figure for what a single payment can use needs the two sides apart. `countsBase` says whether
 * anything on Base can be in it at all: an asset the card spends lives there, or the list that
 * would say so failed. False means `baseUsd` is zero whatever the balances read.
 *
 * `isBalanceUnavailable` is `data` and `baseUsd` being unknown rather than the figure they read:
 * the balance read failed with nothing cached, a chain the card spends from failed with no recent
 * read carried over, the list of what the card spends failed with nothing cached, or a soEUR
 * holding has no usable price. A failed refresh keeps the cached figures, and is `isError` alone.
 */
export const useCardSpendableBalanceUSD = (): {
  data: number;
  baseUsd: number;
  countsBase: boolean;
  isLoading: boolean;
  isSoEurPricePending: boolean;
  isError: boolean;
  isBalanceUnavailable: boolean;
} => {
  const { tokens, isLoading, error, isUnavailable, unreadChainIds } = useBalances();
  const {
    data: deployments,
    isPending,
    isError: isDeploymentsError,
    fetchStatus,
  } = useCardSpendDeployments();
  const assets = useCardSpendableAssets();
  const soEurAsset = assets.find(asset => asset.symbol === 'soEUR');
  const soEurRate = useVaultExchangeRate('EUR', !!soEurAsset);
  const {
    usdPerEur,
    isLoading: isCardDetailsLoading,
    isError: isCardDetailsError,
  } = useMainCurrency();
  const baseEurcPrice = baseEurcUsdQuote(tokens);
  const holdsSpendableSoEur =
    !!soEurAsset &&
    !!tokens?.some(token => matchesAsset(token, soEurAsset) && Number(token.balance) > 0);
  const isCardRateUnavailable =
    isCardDetailsError && baseEurcPrice === undefined && !(usdPerEur && usdPerEur > 0);

  const soEurUsd = useMemo(
    () => soEurUsdPerShare(tokens, soEurRate.data, usdPerEur),
    [tokens, soEurRate.data, usdPerEur],
  );
  const data = useMemo(
    () => sumCardSpendableUSD(tokens, assets, soEurUsd),
    [tokens, assets, soEurUsd],
  );
  const baseUsd = useMemo(
    () =>
      sumCardSpendableUSD(
        tokens.filter(token => token.chainId === BASE_SPEND_DEPLOYMENT.chainId),
        assets,
        soEurUsd,
      ),
    [tokens, assets, soEurUsd],
  );
  const isDeploymentsUnanswered = isPending && fetchStatus !== 'idle';
  const isDeploymentsUnavailable = isDeploymentsError && deployments === undefined;
  const countsBase =
    isDeploymentsUnavailable ||
    assets.some(asset => asset.chainIds?.includes(BASE_SPEND_DEPLOYMENT.chainId));
  const isSoEurPricePending =
    !!soEurAsset &&
    ((soEurRate.isPending && soEurRate.fetchStatus !== 'idle') ||
      (isCardDetailsLoading && baseEurcPrice === undefined));

  // A chain the card spends from whose read failed with nothing carried over: what it holds there
  // is unknown. An asset not tied to one chain could be on any of them.
  const spendChainIds = new Set(assets.flatMap(asset => asset.chainIds ?? []));
  if (countsBase) spendChainIds.add(BASE_SPEND_DEPLOYMENT.chainId);
  const anyChainSpends = assets.some(asset => !asset.chainIds?.length);
  const isSpendChainUnread = (unreadChainIds ?? []).some(
    chainId => anyChainSpends || spendChainIds.has(chainId),
  );
  // A soEUR holding with no usable price counts as zero, which is not a known figure.
  const isSoEurPriceUnavailable =
    holdsSpendableSoEur && soEurUsd === undefined && !isSoEurPricePending;

  return {
    data,
    baseUsd,
    countsBase,
    isLoading: isLoading || isDeploymentsUnanswered || isSoEurPricePending,
    isSoEurPricePending,
    isError:
      !!error ||
      isDeploymentsUnavailable ||
      (holdsSpendableSoEur && (soEurRate.isError || isCardRateUnavailable)),
    isBalanceUnavailable:
      !!isUnavailable || isSpendChainUnread || isDeploymentsUnavailable || isSoEurPriceUnavailable,
  };
};

export default useCardSpendableBalanceUSD;
