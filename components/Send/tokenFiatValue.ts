import { useMemo } from 'react';

import { useEurcPriceUsd } from '@/hooks/useEurcPriceUsd';
import { useMainCurrency } from '@/hooks/useMainCurrency';
import { useVaultExchangeRate } from '@/hooks/useVaultExchangeRate';
import { TokenBalance } from '@/lib/types';
import { formatNumber, isSoEURCToken } from '@/lib/utils';
import { formatCurrencyAmount } from '@/lib/vaultCurrency';

type FiatToken = Pick<TokenBalance, 'contractAddress' | 'quoteRate'>;

/** How soEURC is valued on the send screens. */
export type SoEurPricing = {
  /** The main currency: soEURC reads in euros for EUR, in dollars otherwise. */
  inEuros: boolean;
  /** EURC per share (the vault's rate). */
  eurPerShare?: number;
  /** USD per share: the vault's rate × EURC's USD price, as the portfolio total values it. */
  usdPerShare?: number;
};

/**
 * soEURC's pricing, read only when one of `tokens` is soEURC.
 *
 * soEURC has no USD quote (`quoteRate` is always 0, see `useBalances`, so nothing that swaps or
 * moves funds by value picks it up), so the send screens value it here instead: in the
 * cardholder's main currency, euros at the vault's rate or dollars at EURC's USD price.
 */
export const useSoEurPricingFor = (
  tokens: (FiatToken | null | undefined)[],
): SoEurPricing | undefined => {
  const holdsSoEurc = tokens.some(token => !!token && isSoEURCToken(token.contractAddress));
  const { mainCurrency } = useMainCurrency();
  const { data: eurPerShare } = useVaultExchangeRate('EUR', holdsSoEurc);
  // Read in either currency: the token list ranks soEURC by its dollar value.
  const { data: eurcUsd } = useEurcPriceUsd(holdsSoEurc);
  return useMemo(() => {
    if (!holdsSoEurc) return undefined;
    const usdPerEurc = Number(eurcUsd);
    return {
      inEuros: mainCurrency === 'EUR',
      eurPerShare,
      usdPerShare: eurPerShare && usdPerEurc > 0 ? eurPerShare * usdPerEurc : undefined,
    };
  }, [holdsSoEurc, mainCurrency, eurPerShare, eurcUsd]);
};

/**
 * What `amount` of `token` is worth in dollars, for ranking rows. soEURC at its dollar value,
 * or at its euro value while EURC's price is unread: close enough to order a list.
 */
export const tokenFiatRank = (token: FiatToken, amount: number, soEur?: SoEurPricing): number =>
  amount *
  ((isSoEURCToken(token.contractAddress)
    ? (soEur?.usdPerShare ?? soEur?.eurPerShare)
    : token.quoteRate) || 0);

/**
 * `amount` of `token` as a fiat label: `$1,234.56` from its USD quote. soEURC reads in the main
 * currency: `€1,234.56` for EUR, `$1,234.56` for USD. `—` while its rate or price is still
 * loading, rather than a false `$0.00`.
 */
export const formatTokenFiatValue = (
  token: FiatToken,
  amount: number,
  soEur?: SoEurPricing,
): string => {
  if (isSoEURCToken(token.contractAddress)) {
    const perShare = soEur?.inEuros ? soEur.eurPerShare : soEur?.usdPerShare;
    if (!perShare) return '—';
    return soEur?.inEuros
      ? formatCurrencyAmount(amount * perShare, 'EUR')
      : `$${formatNumber(amount * perShare, 2)}`;
  }
  return `$${formatNumber(amount * (token.quoteRate || 0), 2)}`;
};
