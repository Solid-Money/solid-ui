import { ActivityEvent, TransactionType } from '@/lib/types';
import { isListedToken, ListedTokens } from '@/lib/utils/tokenAllowlist';

/**
 * Address poisoning: a scammer sends a worthless "USDC" or a zero-value
 * transfer from an address that shares its first and last characters with
 * one the user really pays, so that address lands in the feed and in Recent,
 * and is copied for the next send.
 *
 * Every threshold and switch here is set on the admin dashboard
 * (Config → Address poisoning) and read from
 * `GET /accounts/v1/app-config/address-poisoning`. The values below are only
 * what the app falls back to while that request is loading or has failed;
 * they mirror the backend's defaults so both sides agree when nobody has
 * changed anything. The backend has its own copy of the matcher with the same
 * rule (libs/common/src/address-poisoning/lookalike.ts).
 */
export interface AddressPoisoningAppConfig {
  /** Hide indexer-made sends of tokens the curated list does not name. */
  filterUnlistedSends: boolean;
  /** Hide indexer-made zero-value transfers, in or out. */
  filterZeroValueTransfers: boolean;
  /** Hex characters after 0x that a lookalike shares with a real recipient. */
  lookalikePrefixLength: number;
  /** Hex characters at the end that a lookalike shares with a real recipient. */
  lookalikeSuffixLength: number;
  /** Build Recent only from sends the app itself made. */
  appRecentFromAppSendsOnly: boolean;
  /** Warn on the review screen when the recipient imitates a known one. */
  appLookalikeWarning: boolean;
  /** Keep Send disabled until the user confirms they checked a lookalike. */
  appLookalikeRequiresConfirmation: boolean;
  /** Note on the review screen when the user has never paid this address. */
  appNewRecipientWarning: boolean;
  /** Characters of an address shown before the ellipsis, 0x included. */
  appAddressStartChars: number;
  /** Characters of an address shown after the ellipsis. */
  appAddressEndChars: number;
}

type BooleanField = {
  [K in keyof AddressPoisoningAppConfig]: AddressPoisoningAppConfig[K] extends boolean ? K : never;
}[keyof AddressPoisoningAppConfig];
type NumberField = Exclude<keyof AddressPoisoningAppConfig, BooleanField>;

export const DEFAULT_ADDRESS_POISONING_APP_CONFIG: AddressPoisoningAppConfig = {
  filterUnlistedSends: true,
  filterZeroValueTransfers: true,
  lookalikePrefixLength: 3,
  lookalikeSuffixLength: 4,
  appRecentFromAppSendsOnly: true,
  appLookalikeWarning: true,
  appLookalikeRequiresConfirmation: true,
  appNewRecipientWarning: true,
  appAddressStartChars: 10,
  appAddressEndChars: 8,
};

/** The ranges the backend accepts; a value outside one falls back to the default. */
const NUMBER_LIMITS: Record<NumberField, { min: number; max: number }> = {
  lookalikePrefixLength: { min: 2, max: 10 },
  lookalikeSuffixLength: { min: 2, max: 10 },
  appAddressStartChars: { min: 6, max: 22 },
  appAddressEndChars: { min: 4, max: 20 },
};

const BOOLEAN_FIELDS: BooleanField[] = [
  'filterUnlistedSends',
  'filterZeroValueTransfers',
  'appRecentFromAppSendsOnly',
  'appLookalikeWarning',
  'appLookalikeRequiresConfirmation',
  'appNewRecipientWarning',
];

/**
 * The server's answer as a full config. Field by field: a missing or
 * malformed value keeps its default, so an older or newer backend can never
 * switch a protection off by leaving a field out.
 */
export function parseAddressPoisoningConfig(raw: unknown): AddressPoisoningAppConfig {
  const config = { ...DEFAULT_ADDRESS_POISONING_APP_CONFIG };
  if (!raw || typeof raw !== 'object') return config;
  const source = raw as Record<string, unknown>;

  for (const field of BOOLEAN_FIELDS) {
    if (typeof source[field] === 'boolean') config[field] = source[field];
  }
  for (const [field, { min, max }] of Object.entries(NUMBER_LIMITS) as [
    NumberField,
    { min: number; max: number },
  ][]) {
    const value = source[field];
    if (typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max) {
      config[field] = value;
    }
  }
  // A confirmation belongs to a warning: without the warning there is nothing to confirm.
  if (!config.appLookalikeWarning) config.appLookalikeRequiresConfirmation = false;
  return config;
}

// ---------------------------------------------------------------------------
// Addresses
// ---------------------------------------------------------------------------

const ADDRESS = /^0x[0-9a-f]{40}$/;

/** A lower-cased 0x address, or null when the value is not one. */
export function normalizeAddress(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const lower = value.trim().toLowerCase();
  return ADDRESS.test(lower) ? lower : null;
}

function lookalikeKey(address: string, prefixLength: number, suffixLength: number): string {
  return `${address.slice(2, 2 + prefixLength)}…${address.slice(-suffixLength)}`;
}

/**
 * Whether `candidate` imitates `known`: a different address with the same
 * `prefixLength` hex characters after 0x and the same `suffixLength` at the
 * end. Case never matters.
 */
export function isLookalikeAddress(
  candidate: unknown,
  known: unknown,
  prefixLength: number,
  suffixLength: number,
): boolean {
  const a = normalizeAddress(candidate);
  const b = normalizeAddress(known);
  if (!a || !b || a === b) return false;
  return (
    lookalikeKey(a, prefixLength, suffixLength) === lookalikeKey(b, prefixLength, suffixLength)
  );
}

/**
 * The known recipient `candidate` imitates, or null. A known recipient never
 * imitates another one: two contacts that happen to share their ends are the
 * user's own business.
 */
export function findImitatedAddress(
  candidate: unknown,
  known: Iterable<unknown>,
  prefixLength: number,
  suffixLength: number,
): string | null {
  const address = normalizeAddress(candidate);
  if (!address) return null;
  const key = lookalikeKey(address, prefixLength, suffixLength);
  let match: string | null = null;
  for (const value of known) {
    const other = normalizeAddress(value);
    if (!other) continue;
    if (other === address) return null;
    if (!match && lookalikeKey(other, prefixLength, suffixLength) === key) match = other;
  }
  return match;
}

/**
 * An address as the app shows it when no contact names it: the number of
 * characters on each side is set on the dashboard. Longer than the old
 * `0x1234…abcd`, which a vanity generator matches in minutes.
 */
export function formatAddress(
  address: string,
  config: Pick<AddressPoisoningAppConfig, 'appAddressStartChars' | 'appAddressEndChars'>,
): string {
  const start = config.appAddressStartChars;
  const end = config.appAddressEndChars;
  if (address.length <= start + end + 1) return address;
  return `${address.slice(0, start)}…${address.slice(-end)}`;
}

/**
 * The address split where the user should look: the ends a truncated display
 * shows, and the middle a lookalike gets wrong. The review screen draws the
 * middle stronger so the full address is read, not just its ends.
 */
export function splitAddressForReview(
  address: string,
  config: Pick<AddressPoisoningAppConfig, 'appAddressStartChars' | 'appAddressEndChars'>,
): { start: string; middle: string; end: string } {
  const start = Math.min(config.appAddressStartChars, address.length);
  const end = Math.min(config.appAddressEndChars, Math.max(address.length - start, 0));
  return {
    start: address.slice(0, start),
    middle: address.slice(start, address.length - end),
    end: address.slice(address.length - end),
  };
}

// ---------------------------------------------------------------------------
// Activity rows
// ---------------------------------------------------------------------------

/** Rows the backend's indexers wrote from chain data, as opposed to sends the app made. */
const INDEXER_CLIENT_TX_ID = /^(webhook|blockscout)_/;
const INDEXER_SOURCES = new Set(['webhook', 'blockscout']);

export function isIndexerActivity(activity: ActivityEvent): boolean {
  if (INDEXER_CLIENT_TX_ID.test(activity.clientTxId ?? '')) return true;
  const source: unknown = activity.metadata?.source;
  return typeof source === 'string' && INDEXER_SOURCES.has(source);
}

/**
 * Whether a transfer amount is zero. Amounts are decimal strings or
 * base-unit integers depending on the writer; either reads as zero only when
 * every digit is 0. Anything unparseable is not zero, so a malformed row is
 * never hidden by this rule.
 */
export function isZeroAmount(value: unknown): boolean {
  if (typeof value === 'number') return value === 0;
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return /^[+-]?0*(\.0*)?$/.test(trimmed) && /0/.test(trimmed);
}

const TRANSFER_TYPES = new Set<TransactionType>([TransactionType.SEND, TransactionType.RECEIVE]);

/**
 * Whether the feed should hide this row as poisoning. Only rows an indexer
 * wrote are judged; what the app sent itself always shows:
 * - a zero-value transfer in or out (`transferFrom(victim, lookalike, 0)`);
 * - a send of a token the curated list does not name (the fake "USDC").
 * Receives of unlisted tokens are hidden by `isUnlistedTokenReceive` already.
 */
export function isPoisonedActivity(
  activity: ActivityEvent,
  listed: ListedTokens | null,
  config: AddressPoisoningAppConfig,
): boolean {
  if (!TRANSFER_TYPES.has(activity.type) || !isIndexerActivity(activity)) return false;
  if (config.filterZeroValueTransfers && isZeroAmount(activity.amount)) return true;
  if (config.filterUnlistedSends && activity.type === TransactionType.SEND) {
    return isListedToken(activity, listed) === false;
  }
  return false;
}

export interface RecipientSafety {
  /** The user has paid or saved this address before. */
  isKnown: boolean;
  /** The known recipient this address imitates, if any. */
  imitates: string | null;
  /** Show the lookalike warning. */
  showLookalikeWarning: boolean;
  /** Keep Send disabled until the user confirms. */
  requiresConfirmation: boolean;
  /** Show the first-time note. */
  showNewRecipientNote: boolean;
}

/** What the review screen should say about a recipient. */
export function judgeRecipient(
  address: string,
  known: Set<string>,
  config: AddressPoisoningAppConfig,
): RecipientSafety {
  const normalized = normalizeAddress(address);
  const isKnown = !!normalized && known.has(normalized);
  const imitates = isKnown
    ? null
    : findImitatedAddress(
        address,
        known,
        config.lookalikePrefixLength,
        config.lookalikeSuffixLength,
      );
  const showLookalikeWarning = !!imitates && config.appLookalikeWarning;
  return {
    isKnown,
    imitates,
    showLookalikeWarning,
    requiresConfirmation: showLookalikeWarning && config.appLookalikeRequiresConfirmation,
    showNewRecipientNote: !isKnown && !showLookalikeWarning && config.appNewRecipientWarning,
  };
}
