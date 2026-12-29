import { SavingsSummaryResponse } from '@/lib/types';

/**
 * Whether a summary's interest can be shown. Interest is the balance less the principal, so
 * with either one incomplete the figure is wrong by whole deposits: a chain whose deposits
 * the backend could not read would show them as interest earned.
 */
export const isInterestReliable = ({ dataQuality }: SavingsSummaryResponse): boolean =>
  (dataQuality.balanceSource === 'on-chain' || dataQuality.balanceSource === 'cached') &&
  dataQuality.rateSource !== 'fallback' &&
  dataQuality.depositedAccuracy !== 'current-rate-fallback' &&
  !dataQuality.depositedAccuracy.endsWith('-partial');
