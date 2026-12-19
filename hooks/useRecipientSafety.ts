import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';

import { useAddressPoisoningConfig } from '@/hooks/useAddressPoisoningConfig';
import { judgeRecipient, RecipientSafety } from '@/lib/addressPoisoning';
import { fetchAddressBook, fetchKnownAddresses } from '@/lib/api';
import { knownRecipientAddresses } from '@/lib/sendRecipients';
import { ActivityEvent } from '@/lib/types';
import { withRefreshToken } from '@/lib/utils';

/**
 * Who the user is known to pay: saved contacts, the user's own wallets, and
 * the recipients of sends the app made. Shares the `['address-book']` and
 * `['known-addresses']` caches with the rest of the send flow and the feed.
 * Takes the screen's own `useActivity()` rows rather than reading them again.
 */
export function useKnownRecipients(
  activities: ActivityEvent[] | undefined,
  isActivityLoading = false,
): {
  known: Set<string>;
  /** Names for known addresses, by lowercased address: contacts, then "your wallet". */
  names: ReadonlyMap<string, string>;
  isLoading: boolean;
} {
  const { data: addressBook, isLoading: isAddressBookLoading } = useQuery({
    queryKey: ['address-book'],
    queryFn: () => withRefreshToken(() => fetchAddressBook()),
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });
  const { data: knownAddresses } = useQuery({
    queryKey: ['known-addresses'],
    queryFn: () => withRefreshToken(() => fetchKnownAddresses()),
    staleTime: 60 * 60 * 1000,
    gcTime: 2 * 60 * 60 * 1000,
    retry: false,
  });

  const known = useMemo(() => {
    const contacts = [
      ...(addressBook ?? []),
      ...(knownAddresses ?? [])
        // Only the user's own wallets: a lookalike of one is still a poisoning
        // attempt. Solid's addresses are never a send recipient anyway.
        .filter(entry => entry?.kind === 'own' && typeof entry.address === 'string')
        .map(entry => ({ walletAddress: entry.address })),
    ];
    return knownRecipientAddresses(activities ?? [], contacts);
  }, [activities, addressBook, knownAddresses]);

  const names = useMemo(() => {
    const map = new Map<string, string>();
    for (const entry of knownAddresses ?? []) {
      if (entry?.kind === 'own' && entry.address && entry.name) {
        map.set(entry.address.toLowerCase(), entry.name);
      }
    }
    for (const entry of addressBook ?? []) {
      if (entry?.walletAddress && entry.name?.trim()) {
        map.set(entry.walletAddress.toLowerCase(), entry.name.trim());
      }
    }
    return map;
  }, [addressBook, knownAddresses]);

  return { known, names, isLoading: isActivityLoading || isAddressBookLoading };
}

export interface RecipientSafetyState extends RecipientSafety {
  /** The contact name of the address imitated, when the user saved one. */
  imitatesName?: string;
  /** The known recipients are still loading; hold the first-time note until they are. */
  isLoading: boolean;
}

/**
 * What the review screen should say about a recipient: whether it imitates
 * someone the user pays (address poisoning), and whether it is new. The
 * thresholds and switches come from the dashboard.
 */
export function useRecipientSafety(
  address: string | undefined,
  activities: ActivityEvent[] | undefined,
  isActivityLoading = false,
): RecipientSafetyState {
  const config = useAddressPoisoningConfig();
  const { known, names, isLoading } = useKnownRecipients(activities, isActivityLoading);

  return useMemo(() => {
    const safety = judgeRecipient(address ?? '', known, config);
    return {
      ...safety,
      imitatesName: safety.imitates ? names.get(safety.imitates) : undefined,
      isLoading,
    };
  }, [address, known, names, config, isLoading]);
}
