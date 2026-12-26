import { useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';

import { useAddressPoisoningConfig } from '@/hooks/useAddressPoisoningConfig';
import { judgeRecipient, RecipientSafety } from '@/lib/addressPoisoning';
import { fetchAddressBook, fetchKnownAddresses, fetchPaidRecipients } from '@/lib/api';
import { knownRecipientAddresses } from '@/lib/sendRecipients';
import { ActivityEvent } from '@/lib/types';
import { withRefreshToken } from '@/lib/utils';

/**
 * Who the user is known to pay: saved contacts, the user's own wallets, and
 * the recipients of sends the app made. Shares the `['address-book']` and
 * `['known-addresses']` caches with the rest of the send flow and the feed.
 * The sends come from the server's list (`['paid-recipients']`, the one its own
 * check uses) and from the screen's `useActivity()` rows: the rows hold only
 * the pages loaded so far, so a recipient paid further back would be missing.
 */
export function useKnownRecipients(
  activities: ActivityEvent[] | undefined,
  isActivityLoading = false,
): {
  known: Set<string>;
  /** Names for known addresses, by lowercased address: contacts, then "your wallet". */
  names: ReadonlyMap<string, string>;
  /** A list the known set comes from has not loaded yet. */
  isLoading: boolean;
  /** The contacts, the user's own wallets or the paid recipients could not be loaded, so `known` lacks them. */
  isIncomplete: boolean;
  /** Load the lists again after a failure. */
  retry: () => void;
  isRetrying: boolean;
} {
  const {
    data: addressBook,
    isLoading: isAddressBookLoading,
    isError: isAddressBookError,
    isFetching: isAddressBookFetching,
    refetch: refetchAddressBook,
  } = useQuery({
    queryKey: ['address-book'],
    queryFn: () => withRefreshToken(() => fetchAddressBook()),
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });
  const {
    data: knownAddresses,
    isLoading: isKnownAddressesLoading,
    isError: isKnownAddressesError,
    isFetching: isKnownAddressesFetching,
    refetch: refetchKnownAddresses,
  } = useQuery({
    queryKey: ['known-addresses'],
    queryFn: () => withRefreshToken(() => fetchKnownAddresses()),
    staleTime: 60 * 60 * 1000,
    gcTime: 2 * 60 * 60 * 1000,
    retry: false,
  });
  const {
    data: paidRecipients,
    isLoading: isPaidRecipientsLoading,
    isError: isPaidRecipientsError,
    isFetching: isPaidRecipientsFetching,
    refetch: refetchPaidRecipients,
  } = useQuery({
    queryKey: ['paid-recipients'],
    queryFn: () => withRefreshToken(() => fetchPaidRecipients()),
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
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
      ...(paidRecipients ?? []).map(address => ({ walletAddress: address })),
    ];
    return knownRecipientAddresses(activities ?? [], contacts);
  }, [activities, addressBook, knownAddresses, paidRecipients]);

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

  const retry = useCallback(() => {
    if (isAddressBookError) void refetchAddressBook();
    if (isKnownAddressesError) void refetchKnownAddresses();
    if (isPaidRecipientsError) void refetchPaidRecipients();
  }, [
    isAddressBookError,
    isKnownAddressesError,
    isPaidRecipientsError,
    refetchAddressBook,
    refetchKnownAddresses,
    refetchPaidRecipients,
  ]);

  return {
    known,
    names,
    isLoading:
      isActivityLoading ||
      isAddressBookLoading ||
      isKnownAddressesLoading ||
      isPaidRecipientsLoading,
    // A failed refetch keeps the last list it had: only a list never loaded is missing.
    isIncomplete:
      (isAddressBookError && !addressBook) ||
      (isKnownAddressesError && !knownAddresses) ||
      (isPaidRecipientsError && !paidRecipients),
    retry,
    isRetrying: isAddressBookFetching || isKnownAddressesFetching || isPaidRecipientsFetching,
  };
}

export interface RecipientSafetyState extends RecipientSafety {
  /** The contact name of the address imitated, when the user saved one. */
  imitatesName?: string;
  /** The known recipients are still loading; hold the first-time note until they are. */
  isLoading: boolean;
  /**
   * The lookalike check is waiting for the known recipients: keep Send disabled.
   * Until they load, a lookalike of a contact is not recognised as one.
   */
  isChecking: boolean;
  /**
   * The known recipients could not be loaded, so the lookalike check could not
   * run in full. When the dashboard requires confirming a lookalike, the user
   * confirms the full address instead (`requiresConfirmation` is set), or tries
   * again with `retry`.
   */
  isUnchecked: boolean;
  /** Saving the recipient as a contact is safe: it imitates no one and the check ran in full. */
  canSaveContact: boolean;
  retry: () => void;
  isRetrying: boolean;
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
  const { known, names, isLoading, isIncomplete, retry, isRetrying } = useKnownRecipients(
    activities,
    isActivityLoading,
  );

  return useMemo(() => {
    const safety = judgeRecipient(address ?? '', known, config);
    // A recipient already known, or already caught as a lookalike, needs nothing more.
    const isOpen = config.appLookalikeWarning && !safety.isKnown && !safety.imitates;
    const isChecking = isOpen && isLoading;
    const isUnchecked = isOpen && !isLoading && isIncomplete;
    return {
      ...safety,
      imitatesName: safety.imitates ? names.get(safety.imitates) : undefined,
      requiresConfirmation:
        safety.requiresConfirmation || (isUnchecked && config.appLookalikeRequiresConfirmation),
      showNewRecipientNote: safety.showNewRecipientNote && !isUnchecked,
      isLoading,
      isChecking,
      isUnchecked,
      canSaveContact: !safety.imitates && !isChecking && !isUnchecked,
      retry,
      isRetrying,
    };
  }, [address, known, names, config, isLoading, isIncomplete, retry, isRetrying]);
}
