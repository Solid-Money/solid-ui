import type { CashbackBandsSummary } from '@/lib/cashbackBands';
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
   * "On the first $500 of each purchase", for a cardholder whose purchases a
   * per-purchase limit cuts. Absent for everyone else.
   */
  purchaseLimitLabel?: string;
}

export interface CashbackDetailsSheetProps extends CashbackDetailsData {
  trigger: ReactElement<{ onPress?: () => void }>;
  onGetMoreCashback: () => void;
  triggerContainerClassName?: string;
}
