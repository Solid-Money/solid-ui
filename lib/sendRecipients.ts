import {
  AddressPoisoningAppConfig,
  DEFAULT_ADDRESS_POISONING_APP_CONFIG,
  isIndexerActivity,
  isZeroAmount,
  normalizeAddress,
} from '@/lib/addressPoisoning';
import { isBridgePaymasterAddress } from '@/lib/protocolAddresses';
import {
  ActivityEvent,
  AddressBookResponse,
  TransactionStatus,
  TransactionType,
} from '@/lib/types';

/**
 * A successful send to someone, as a recent recipient. A bridge's source leg
 * is indexed as a plain send to our BridgePaymaster; offering that address as
 * a recipient sent a user's funds to it, so it never counts.
 */
export function isRecentSendActivity(
  activity: ActivityEvent,
): activity is ActivityEvent & { toAddress: string } {
  return (
    [TransactionType.SEND, TransactionType.CROSS_CHAIN_SEND].includes(activity.type) &&
    activity.status === TransactionStatus.SUCCESS &&
    !!activity.toAddress &&
    !isBridgePaymasterAddress(activity.toAddress)
  );
}

/**
 * A send the user can be trusted to have made: the app made it, and it moved
 * something. An indexer row is never one, whatever its token: a scammer's
 * `transferFrom(victim, lookalike, 0)` and a fake "USDC" both arrive as indexer
 * rows from the victim's own address. These are the only sends that make an
 * address "someone you've paid".
 */
export function isAppMadeSend(
  activity: ActivityEvent,
): activity is ActivityEvent & { toAddress: string } {
  return (
    isRecentSendActivity(activity) &&
    !activity.deleted &&
    !isIndexerActivity(activity) &&
    !isZeroAmount(activity.amount)
  );
}

/** The sends Recent may offer, per the dashboard's setting. */
export function isTrustedRecentSend(
  activity: ActivityEvent,
  config: Pick<AddressPoisoningAppConfig, 'appRecentFromAppSendsOnly'>,
): activity is ActivityEvent & { toAddress: string } {
  return config.appRecentFromAppSendsOnly
    ? isAppMadeSend(activity)
    : isRecentSendActivity(activity);
}

/** The recipients of sends the app made (see `isAppMadeSend`), lower-cased. */
export function appPaidAddresses(activities: ActivityEvent[]): Set<string> {
  const paid = new Set<string>();
  for (const activity of Array.isArray(activities) ? activities : []) {
    if (!isAppMadeSend(activity)) continue;
    const address = normalizeAddress(activity.toAddress);
    if (address) paid.add(address);
  }
  return paid;
}

/**
 * Addresses the user is known to pay: saved contacts and the recipients of
 * sends the app made. What a lookalike is checked against.
 */
export function knownRecipientAddresses(
  activities: ActivityEvent[],
  contacts: { walletAddress: string }[],
): Set<string> {
  const known = appPaidAddresses(activities);
  for (const contact of contacts) {
    const address = normalizeAddress(contact.walletAddress);
    if (address) known.add(address);
  }
  return known;
}

export interface SendRecipient {
  walletAddress: string;
  name?: string;
  chainId?: number;
  saved: boolean;
  /**
   * Whether to offer saving this recipient as a contact: it is not saved yet
   * and the app has sent to it. A recipient seen only in indexer rows (Recent
   * shows those when the dashboard turns `appRecentFromAppSendsOnly` off) may
   * be a poisoner's lookalike, and saving it would make it trusted. A recipient
   * the app has paid is known, so it is never a lookalike itself.
   */
  canSave?: boolean;
}

/**
 * Successful sends, newest first, with case-insensitive contact matching.
 *
 * With `appRecentFromAppSendsOnly` on (the default, set on the dashboard),
 * only sends the app made count: an indexer row of a send the user never made
 * (a poisoner's zero-value `transferFrom`, a fake "USDC") would otherwise put
 * the scammer's lookalike at the top of Recent.
 */
export function getRecentSendRecipients(
  activities: ActivityEvent[],
  addressBook: AddressBookResponse[],
  config: Pick<
    AddressPoisoningAppConfig,
    'appRecentFromAppSendsOnly'
  > = DEFAULT_ADDRESS_POISONING_APP_CONFIG,
): SendRecipient[] {
  const contacts = new Map(addressBook.map(entry => [entry.walletAddress.toLowerCase(), entry]));
  const paid = appPaidAddresses(activities);
  const latest = new Map<string, ActivityEvent & { toAddress: string }>();
  for (const activity of activities) {
    if (!isTrustedRecentSend(activity, config)) {
      continue;
    }
    const key = activity.toAddress.toLowerCase();
    const current = latest.get(key);
    if (!current || Number(activity.timestamp) > Number(current.timestamp)) {
      latest.set(key, activity);
    }
  }
  return [...latest.values()]
    .sort((a, b) => Number(b.timestamp) - Number(a.timestamp))
    .map(activity => {
      const contact = contacts.get(activity.toAddress.toLowerCase());
      const destinationChainId = activity.metadata?.dstChainId;
      return {
        walletAddress: activity.toAddress,
        name: contact?.name,
        chainId:
          contact?.chainId ??
          (typeof destinationChainId === 'number' ? destinationChainId : activity.chainId),
        saved: !!contact,
        canSave: !contact && paid.has(activity.toAddress.toLowerCase()),
      };
    });
}
