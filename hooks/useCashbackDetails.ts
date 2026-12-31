import { useTokenPriceUsd } from '@/hooks/useToken';
import { resolveCashbackBands, summarizeCashbackBands } from '@/lib/cashbackBands';
import {
  monthlyCashbackCap,
  resolveCashbackMonth,
  resolveLifetimeCashback,
  resolveMonthlyCashback,
  sumCashbackInCurrency,
} from '@/lib/cashbackProgress';
import { resolvePurchaseLimit } from '@/lib/cashbackPurchaseLimit';
import { formatBalance } from '@/lib/utils';
import { formatCardCurrency } from '@/lib/utils/cardCurrency';
import { CURRENCY_SYMBOLS } from '@/lib/utils/cardHelpers';

import type { CardDetailsResponseDto, CashbackCurrency, RewardsUserData } from '@/lib/types';

/**
 * Cashback in cents: "$0.50", where `formatBalance` alone would print "$0.5".
 * Its "<$0.01" for a sub-cent amount and its whole figures stay as they are.
 */
const formatCashback = (value: number, currency: CashbackCurrency): string =>
  value >= 0.01 && value < 1
    ? formatCardCurrency(value, currency)
    : formatBalance(value, CURRENCY_SYMBOLS[currency]);

/**
 * `rewardsFailed`: the rewards request has failed, so `rewards` is missing for
 * good rather than still loading — the lifetime figure is then the app's own
 * fallback and is flagged as such (see `resolveLifetimeCashback`).
 */
export const useCashbackDetails = (
  rewards: RewardsUserData | undefined,
  cardDetails: Pick<CardDetailsResponseDto, 'main_currency' | 'balances' | 'cashback'> | undefined,
  { rewardsFailed = false }: { rewardsFailed?: boolean } = {},
) => {
  const currency =
    cardDetails?.main_currency ??
    rewards?.cashbackCurrency ??
    cardDetails?.cashback?.currency ??
    'USD';
  const month = resolveCashbackMonth(rewards, currency);
  const monthly = resolveMonthlyCashback(rewards);
  const { lifetimeCashback: lifetime, lifetimeCashbackIsPartial } = resolveLifetimeCashback(
    rewards,
    cardDetails?.cashback,
    rewardsFailed,
  );
  // On bands there is no cap to show, so none is converted for one either.
  const bands = summarizeCashbackBands(resolveCashbackBands(rewards));
  const cap = bands ? 0 : monthlyCashbackCap(month);
  const tierCap = month?.maxCashbackMonthly;
  const capCurrency = month?.currency ?? currency;

  const cardRate = cardDetails?.balances?.available_in_eur?.usd_per_eur ?? 0;
  const hasCardRate = Number.isFinite(cardRate) && cardRate > 0;
  const needsRate =
    (cap > 0 && capCurrency !== currency) ||
    [...monthly, ...lifetime].some(figure => figure.value > 0 && figure.currency !== currency);
  const { data: eurcPriceUsd } = useTokenPriceUsd(!hasCardRate && needsRate ? 'EURC' : '');
  const usdPerEur = hasCardRate ? cardRate : Number(eurcPriceUsd);

  const monthlyTotal = sumCashbackInCurrency(monthly, currency, usdPerEur);
  const lifetimeTotal = sumCashbackInCurrency(lifetime, currency, usdPerEur);
  const formatCap = (value: number) => {
    const total = sumCashbackInCurrency([{ value, currency: capCurrency }], currency, usdPerEur);
    return total === undefined
      ? undefined
      : formatCardCurrency(total, currency, { trimWhole: true });
  };

  return {
    currency,
    monthlyCashbackLabel:
      monthlyTotal === undefined ? undefined : formatCashback(monthlyTotal, currency),
    monthlyCapLabel: formatCap(cap) ?? '—',
    tierMonthlyCapLabel:
      !bands && tierCap !== undefined && cap > tierCap ? formatCap(tierCap) : undefined,
    allTimeCashbackLabel:
      lifetimeTotal === undefined ? '—' : formatCashback(lifetimeTotal, currency),
    // Nothing to qualify while the figure itself can't be shown.
    ...(lifetimeTotal !== undefined && lifetimeCashbackIsPartial && { lifetimeCashbackIsPartial }),
    bands,
    purchaseLimit: resolvePurchaseLimit(rewards?.cashbackPurchaseLimit),
  };
};
