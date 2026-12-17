import { useQuery } from '@tanstack/react-query';

import { PriceUnavailableError } from '@/hooks/useNativePriceUsd';
import { fetchTokenPriceUsd } from '@/lib/api';

/**
 * EURC's USD price: what values soEUR in dollars (soEUR → EURC at the vault's rate, × this).
 *
 * One query for every reader, so the portfolio total and the send screens value soEUR at the
 * same price. Throws rather than resolving to undefined, so a missed lookup is retried (see
 * PriceUnavailableError).
 */
export const eurcPriceUsdQuery = {
  queryKey: ['eurcPriceUsd'],
  queryFn: async () => {
    const price = await fetchTokenPriceUsd('EURC');
    if (price != null && Number(price) > 0) return price;
    throw new PriceUnavailableError('EURC');
  },
  staleTime: 60_000,
};

export const useEurcPriceUsd = (enabled = true) => useQuery({ ...eurcPriceUsdQuery, enabled });
