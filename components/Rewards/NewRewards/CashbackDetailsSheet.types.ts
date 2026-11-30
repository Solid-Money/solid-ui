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
   * the sheet draws the bands in place of the rate, cap and totals, and the cap
   * labels above are not shown; absent, the sheet is exactly today's.
   */
  bands?: CashbackBandsSummary;
}

export interface CashbackDetailsSheetProps extends CashbackDetailsData {
  trigger: ReactElement<{ onPress?: () => void }>;
  onGetMoreCashback: () => void;
  triggerContainerClassName?: string;
}
