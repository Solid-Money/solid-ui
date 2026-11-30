import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';

import { fetchAddressBook, fetchKnownAddresses } from '@/lib/api';
import { withRefreshToken } from '@/lib/utils';
import { buildContactNames, ContactNames } from '@/lib/utils/transferPresentation';

/**
 * The names the feed gives transfer counterparties, by lowercased address.
 *
 * The user's saved contacts, over the addresses the backend can name without one: the user's own
 * wallets ("Received from your wallet" for their own top-up) and Solid's ("Sent to Solid
 * Cashback"). A contact wins — the user chose that name — and anything in neither list falls back
 * to the short address in `getTransferTitle`.
 *
 * Reads the same `['address-book']` query `useAddressBook` does, so a feed and the send flow share
 * one request and one cache. `enabled` lets a row that is not a transfer stay out of it entirely.
 * The known addresses are best-effort: a backend without the endpoint, or a failed read, leaves the
 * contacts as the only names, as before.
 */
export const useContactNames = (options?: { enabled?: boolean }): ContactNames => {
  const enabled = options?.enabled ?? true;
  const { data: addressBook } = useQuery({
    queryKey: ['address-book'],
    queryFn: () => withRefreshToken(() => fetchAddressBook()),
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    enabled,
  });
  const { data: knownAddresses } = useQuery({
    queryKey: ['known-addresses'],
    queryFn: () => withRefreshToken(() => fetchKnownAddresses()),
    // Changes only when the user links a wallet; an hour is plenty.
    staleTime: 60 * 60 * 1000,
    gcTime: 2 * 60 * 60 * 1000,
    retry: false,
    enabled,
  });

  return useMemo(
    () => buildContactNames(addressBook ?? [], knownAddresses ?? []),
    [addressBook, knownAddresses],
  );
};
