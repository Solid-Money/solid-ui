import type { CashbackBandsSummary } from '@/lib/cashbackBands';
import type { PurchaseLimitNotice } from '@/lib/cashbackPurchaseLimit';
import type { CashbackCurrency } from '@/lib/types';
import type { ReactElement } from 'react';

export interface CashbackDetailsData {
  cashbackRate: number;
  currency: CashbackCurrency;
  monthlyCashbackLabel?: string;
  monthlyCapLabel: string;
  /**
   * The current tier's cap, shown when purchases from a higher tier still
   * have a higher cap this month.
   */
  tierMonthlyCapLabel?: string;
  /**
   * Lifetime cashback: everything earned, paid and still escrowed, on every
   * card held, in `currency` — the rewards card's headline and the sheet's
   * "Lifetime cashback" row. See `resolveLifetimeCashback`.
   */
  allTimeCashbackLabel: string;
  /**
   * The lifetime figure is the app's own lower bound, not the backend's
   * complete total, so the sheet notes some cashback may not show yet — see
   * `resolveLifetimeCashback`.
   */
  lifetimeCashbackIsPartial?: boolean;
  /**
   * The month's cashback bands, for a user the backend has put on them. Present,
   * the sheet shows this month's earnings and how spend is allocated across rates.
   */
  bands?: CashbackBandsSummary;
  /**
   * The per-purchase limit, for a cardholder it cuts or is about to (then with
   * the date it starts). Absent for everyone else.
   */
  purchaseLimit?: PurchaseLimitNotice;
}

export interface CashbackDetailsSheetProps extends CashbackDetailsData {
  trigger: ReactElement<{ onPress?: () => void }>;
  onGetMoreCashback: () => void;
  triggerContainerClassName?: string;
}
