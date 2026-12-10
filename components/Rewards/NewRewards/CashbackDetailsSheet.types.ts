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
  allTimeCashbackLabel: string;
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
