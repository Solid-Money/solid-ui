import { isInterestReliable } from '@/lib/savingsSummary';
import { SavingsDataQuality, SavingsSummaryResponse } from '@/lib/types';

const summary = (quality: Partial<SavingsDataQuality> = {}) =>
  ({
    dataQuality: {
      balanceSource: 'on-chain',
      rateSource: 'on-chain',
      depositedAccuracy: 'historical-rates',
      ...quality,
    },
  }) as SavingsSummaryResponse;

describe('isInterestReliable', () => {
  it('accepts a summary read in full', () => {
    expect(isInterestReliable(summary())).toBe(true);
    expect(isInterestReliable(summary({ depositedAccuracy: 'subgraph' }))).toBe(true);
    expect(isInterestReliable(summary({ rateSource: 'cached' }))).toBe(true);
  });

  it.each<Partial<SavingsDataQuality>>([
    { depositedAccuracy: 'historical-rates-partial' },
    { depositedAccuracy: 'subgraph-partial' },
    { depositedAccuracy: 'current-rate-fallback' },
    { balanceSource: 'on-chain-partial' },
    { balanceSource: 'fallback' },
    { rateSource: 'fallback' },
  ])('refuses one with a part missing: %o', quality => {
    expect(isInterestReliable(summary(quality))).toBe(false);
  });
});
