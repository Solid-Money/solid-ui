import { base } from 'viem/chains';

import { explorerUrls } from '@/constants/explorers';
import {
  type AvailableCashbackAssetRewards,
  type AvailableCashbackAssetState,
  CASHBACK_ASSET_ERROR_CODES,
  type CashbackAssetClaimResult,
  type CashbackAssetCopy,
  type CashbackAssetHistoryItem,
  type CashbackAssetHistoryPage,
  type CashbackAssetKey,
  type CashbackAssetOption,
  type CashbackAssetRewardGroup,
  type CashbackAssetRewardsView,
  type CashbackAssetState,
} from '@/lib/types/cashback-asset';

/**
 * The cashback asset picker's and rewards screens' rules (T-505, T-506), kept
 * free of React so they are tested once. Every name, colour, number and line
 * of text comes from the API.
 */

/** The brand green, used when a colour from the API cannot be read. */
export const CASHBACK_ASSET_FALLBACK_COLOR = '#94F27F';

const HEX = /^#([0-9a-f]{6})$/i;

const toRgb = (hex: string): [number, number, number] => {
  const match = HEX.exec(hex.trim());
  const value = match ? match[1] : CASHBACK_ASSET_FALLBACK_COLOR.slice(1);
  return [0, 2, 4].map(at => parseInt(value.slice(at, at + 2), 16)) as [number, number, number];
};

const toHex = (rgb: number[]) =>
  `#${rgb.map(channel => Math.round(channel).toString(16).padStart(2, '0')).join('')}`;

/** `a` mixed toward `b` by `t` (0 = a, 1 = b). */
export const mixHex = (a: string, b: string, t: number): string => {
  const from = toRgb(a);
  const to = toRgb(b);
  return toHex(from.map((channel, index) => channel + (to[index] - channel) * t));
};

/** `#RRGGBB` with an alpha, as `#RRGGBBAA`. */
export const withAlpha = (hex: string, alpha: number): string =>
  `${toHex(toRgb(hex))}${Math.round(Math.min(Math.max(alpha, 0), 1) * 255)
    .toString(16)
    .padStart(2, '0')}`;

/**
 * A line of copy with its placeholders (`{asset}`, `{amount}`, ...) filled
 * in. A placeholder with no value is dropped rather than shown in braces.
 */
export const fillCashbackAssetCopy = (
  template: string,
  values: Record<string, string | undefined>,
): string =>
  // A line the server left out reads as empty rather than throwing.
  (typeof template === 'string' ? template : '').replace(
    /\{(\w+)\}/g,
    (_, name: string) => values[name] ?? '',
  );

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Mar 1" for when the month's changes reset. The month turns in UTC, so the date is UTC. */
export const formatResetDate = (iso: string | null | undefined): string => {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}`;
};

/** "$47.32": a reward, to the cent. */
export const formatRewardUsd = (value: number): string =>
  `$${(Number.isFinite(value) ? value : 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

/** "$9", "$10" or "$9.50": the picker's example, without cents when whole. */
export const formatExampleUsd = (value: number): string => {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded)
    ? `$${rounded.toLocaleString('en-US')}`
    : formatRewardUsd(rounded);
};

/** "10%" for 0.1; "7.5%" for 7.5 with `fromFraction` false. */
export const formatPercent = (value: number, fromFraction = true): string =>
  `${(Math.round((fromFraction ? value * 100 : value) * 100) / 100).toLocaleString('en-US')}%`;

/** "FUSE, USD, EUR and Bitcoin". */
/**
 * What rewards paid in FUSE arrive as: the FUSE asset's payout token, as the
 * server sends it ("soFUSE" once FUSE pays its yield version), or "FUSE".
 */
export const fusePayoutToken = (assets: readonly { key: string; payoutToken: string }[]): string =>
  assets.find(entry => entry.key === 'FUSE')?.payoutToken || 'FUSE';

export const joinNames = (names: string[]): string =>
  names.length <= 1
    ? names.join('')
    : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;

/**
 * Where the carousel opens: on the user's current asset, else the first one
 * they may pick, else the first card.
 */
export const initialCashbackAssetIndex = (state: AvailableCashbackAssetState): number => {
  const current = state.assets.findIndex(entry => entry.key === state.current.asset);
  if (current !== -1) return current;
  return Math.max(
    0,
    state.assets.findIndex(entry => entry.available),
  );
};

/** What the picker says under the card in view: the example, or why it can't be picked. */
export interface CashbackAssetCardText {
  /** The tag on the card's corner: "90%", "100% · no fee", "Not available". */
  badge: string;
  /** The payout token and any supporting text beneath the asset name. */
  cardLine: string;
  lead: string;
  headline: string;
  note: string | null;
}

export const cashbackAssetCardText = (
  state: AvailableCashbackAssetState,
  option: CashbackAssetOption,
): CashbackAssetCardText => {
  const { copy, rules } = state;
  const { key, payoutToken } = option;
  const description = (option.available ? option.description : copy.unavailableReason).trim();
  const cardLine =
    description && ![key, payoutToken.toUpperCase()].includes(description.toUpperCase())
      ? `${payoutToken} · ${description}`
      : payoutToken;
  if (!option.available) {
    return {
      badge: copy.unavailableBadge,
      cardLine,
      lead: copy.unavailableReason,
      headline: copy.unavailableTitle,
      note: fillCashbackAssetCopy(copy.unavailableNote, {
        assets: joinNames(state.assets.filter(entry => entry.available).map(entry => entry.label)),
      }),
    };
  }
  const userShare = option.feeFree ? 1 : 1 - rules.fuseShare;
  return {
    badge: option.feeFree ? copy.feeFreeBadge : formatPercent(userShare),
    cardLine,
    lead: fillCashbackAssetCopy(copy.exampleLead, {
      example: formatExampleUsd(rules.exampleUsd),
    }),
    headline: fillCashbackAssetCopy(copy.exampleResult, {
      amount: formatExampleUsd(rules.exampleUsd * userShare),
      asset: payoutToken,
    }),
    note: null,
  };
};

export type CashbackAssetPickerVariant = 'settings' | 'onboarding';

export type CashbackAssetButton =
  | { kind: 'confirm' | 'continue'; label: string; disabled: false }
  | { kind: 'selected' | 'limit' | 'unavailable'; label: string; disabled: true };

/**
 * The button under the card in view.
 *
 * - Settings: "Get cashback in soUSD", or dimmed: the user's current payout token
 *   ("You get cashback in soFUSE"), the month's changes used ("You can change
 *   again on…"), or an asset blocked where they live. A user who never picked
 *   can confirm the default they are shown, which records their first pick.
 * - Onboarding: "Continue", which takes the card in view, even the current
 *   one (a first pick is free); dimmed on a blocked asset, and for a user who
 *   picked before, on a different asset once the month's changes are used.
 */
export const cashbackAssetButton = (
  state: AvailableCashbackAssetState,
  inView: CashbackAssetOption | undefined,
  variant: CashbackAssetPickerVariant = 'settings',
): CashbackAssetButton => {
  const { copy } = state;
  const asset = (inView ?? state.assets.find(option => option.key === state.current.asset))
    ?.payoutToken;
  if (inView && !inView.available) {
    return {
      kind: 'unavailable',
      label:
        variant === 'onboarding'
          ? copy.onboardingConfirmLabel
          : fillCashbackAssetCopy(copy.confirmLabel, { asset }),
      disabled: true,
    };
  }
  const limitReached: CashbackAssetButton = {
    kind: 'limit',
    label: fillCashbackAssetCopy(copy.limitReachedLabel, {
      date: formatResetDate(state.change.resetsAt),
    }),
    disabled: true,
  };
  if (variant === 'onboarding') {
    // Another asset for a user who picked before is a change, and the server
    // refuses it once the month's changes are used.
    const isChange =
      !!inView && state.current.chosenAt !== null && inView.key !== state.current.asset;
    return isChange && !state.change.allowed
      ? limitReached
      : { kind: 'continue', label: copy.onboardingConfirmLabel, disabled: false };
  }
  if (!inView || inView.key === state.current.asset) {
    // A user who never picked sees the default as their current asset. They
    // must still be able to pick it: otherwise the only way to release their
    // held rewards is another asset, at 90%. A first pick is free, so the
    // month's changes don't apply.
    if (inView && state.current.chosenAt === null) {
      return {
        kind: 'confirm',
        label: fillCashbackAssetCopy(copy.confirmLabel, { asset }),
        disabled: false,
      };
    }
    return {
      kind: 'selected',
      label: asset ? fillCashbackAssetCopy(copy.selectedLabel, { asset }) : copy.unavailableBadge,
      disabled: true,
    };
  }
  if (!state.change.allowed) return limitReached;
  return {
    kind: 'confirm',
    label: fillCashbackAssetCopy(copy.confirmLabel, { asset }),
    disabled: false,
  };
};

/**
 * Whether Continue in onboarding needs to save anything: a user who never
 * picked records their first pick, even of the asset they are on; one who
 * picked already only saves a different one.
 */
export const onboardingNeedsSave = (
  state: AvailableCashbackAssetState,
  inView: CashbackAssetKey,
): boolean => state.current.chosenAt === null || inView !== state.current.asset;

/** A refused change, read from the API's answer. */
export interface CashbackAssetError {
  status: number | null;
  code: string | null;
  message: string;
  resetsAt: string | null;
  limitReached: boolean;
}

/**
 * A failed response's JSON body, when it is an object. Anything else — not
 * JSON, or JSON `null`, a string, a list — reads as no fields, leaving the
 * status alone to go on.
 */
const readErrorBody = async (response: Response): Promise<Record<string, unknown>> => {
  try {
    const body: unknown = await response.clone().json();
    return isRecord(body) ? body : {};
  } catch {
    return {};
  }
};

/** Reads a thrown Response (or anything else) into what the screen can say. */
export const readCashbackAssetError = async (error: unknown): Promise<CashbackAssetError> => {
  const fallback = 'Your cashback asset could not be changed. Please try again.';
  if (typeof Response === 'undefined' || !(error instanceof Response)) {
    return { status: null, code: null, message: fallback, resetsAt: null, limitReached: false };
  }
  const body = await readErrorBody(error);
  const code = typeof body.code === 'string' ? body.code : null;
  const message = typeof body.message === 'string' && body.message.trim() ? body.message : fallback;
  return {
    status: error.status,
    code,
    message,
    resetsAt: typeof body.resetsAt === 'string' ? body.resetsAt : null,
    limitReached: code === CASHBACK_ASSET_ERROR_CODES.LIMIT_REACHED || error.status === 429,
  };
};

// --- Rewards (T-506) --------------------------------------------------------

/**
 * "1,070.00 soFUSE", "9.90 soUSD", "0.0166 soAAPL": a token amount, with two
 * decimals from 1 up and four significant ones below it.
 */
export const formatTokenAmount = (amount: string | null, token: string): string => {
  const value = Number(amount);
  if (!amount || !Number.isFinite(value)) return token;
  if (value >= 1 || value === 0) {
    return `${value.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} ${token}`;
  }
  return `${value.toLocaleString('en-US', {
    maximumSignificantDigits: 4,
    minimumSignificantDigits: 3,
  })} ${token}`;
};

export type CashbackClaimBlock = 'disabled' | 'nothing' | 'below_minimum' | 'above_maximum';

export interface CashbackClaimPlan {
  /** The groups the claim would send. */
  groups: (CashbackAssetRewardGroup & { claimable: boolean })[];
  usd: number;
  /** Why it cannot go ahead; null when it can. The server checks the same. */
  blocked: CashbackClaimBlock | null;
}

const roundUsd = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

/**
 * What a claim of every ready asset (or only `asset`) would send, and whether
 * the settings let it: only assets a transfer pays (`claimable`), at least the
 * minimum, at most the maximum.
 */
export const cashbackClaimPlan = (
  view: AvailableCashbackAssetRewards,
  asset?: CashbackAssetKey,
): CashbackClaimPlan => {
  const groups = view.claimable.filter(
    group => group.claimable && (asset === undefined || group.asset === asset),
  );
  const usd = roundUsd(groups.reduce((sum, group) => sum + group.usd, 0));
  let blocked: CashbackClaimBlock | null = null;
  if (!view.claimEnabled) blocked = 'disabled';
  else if (groups.length === 0 || usd <= 0) blocked = 'nothing';
  else if (usd < view.minClaimUsd) blocked = 'below_minimum';
  else if (view.maxClaimUsd > 0 && usd > view.maxClaimUsd) blocked = 'above_maximum';
  return { groups, usd, blocked };
};

/** Nothing earned yet, nothing in flight or held, and no history: the empty state. */
export const isCashbackRewardsEmpty = (view: AvailableCashbackAssetRewards): boolean =>
  view.claimable.length === 0 &&
  view.pending.length === 0 &&
  view.processing.length === 0 &&
  !((view.heldUsd ?? 0) > 0) &&
  !view.hasHistory;

/**
 * Rewards still owed to the user, held ones included (theirs once they pick an
 * asset). Processing transfers have already been claimed.
 */
export const cashbackRewardsTotalUsd = (
  view: Pick<AvailableCashbackAssetRewards, 'readyUsd' | 'pendingUsd' | 'heldUsd'>,
): number => roundUsd(view.readyUsd + view.pendingUsd + (view.heldUsd ?? 0));

/**
 * What the Rewards screen asks of a user who has not picked an asset: to pick
 * one for the rewards held already, or, before the old payouts end, to pick
 * one before they do. Nothing once they picked (rewards held before the pick
 * are released into their asset shortly), after the end for one with nothing
 * held, or with no end date.
 */
export const cashbackPickPrompt = (
  view: AvailableCashbackAssetRewards,
):
  | { kind: 'held'; title: string; body: string; button: string }
  | { kind: 'cutoff'; body: string }
  | null => {
  const copy = view.copy;
  const heldUsd = view.heldUsd ?? 0;
  // A server older than `picked` sends no field: the held prompt still shows.
  if (view.picked !== true && heldUsd > 0 && copy.heldTitle && copy.heldBody && copy.heldButton) {
    return {
      kind: 'held',
      title: copy.heldTitle,
      body: fillCashbackAssetCopy(copy.heldBody, { amount: formatRewardUsd(heldUsd) }),
      button: copy.heldButton,
    };
  }
  if (
    view.picked === false &&
    view.legacyPayoutsEnded !== true &&
    view.legacyPayoutsEndAt &&
    copy.cutoffNotice
  ) {
    const date = formatCutoffDate(view.legacyPayoutsEndAt);
    if (date) return { kind: 'cutoff', body: fillCashbackAssetCopy(copy.cutoffNotice, { date }) };
  }
  return null;
};

/** "January 15, 2027", in the user's own time zone; empty when unreadable. */
export const formatCutoffDate = (iso: string): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${MONTH_NAMES[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
};

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** "Dec 5", in the user's own time zone (when they earned it). */
export const formatHistoryDate = (iso: string): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${MONTHS[date.getMonth()]} ${date.getDate()}`;
};

/**
 * The history in month sections, newest first: "December", or "December
 * 2025" for a month of another year than `now`'s.
 */
export const groupCashbackHistory = (
  entries: CashbackAssetHistoryItem[],
  now: Date = new Date(),
): { key: string; title: string; entries: CashbackAssetHistoryItem[] }[] => {
  const sections: { key: string; title: string; entries: CashbackAssetHistoryItem[] }[] = [];
  for (const entry of entries) {
    const date = new Date(entry.earnedAt);
    if (Number.isNaN(date.getTime())) continue;
    const key = `${date.getFullYear()}-${date.getMonth()}`;
    let section = sections[sections.length - 1];
    if (!section || section.key !== key) {
      const month = MONTH_NAMES[date.getMonth()];
      section = {
        key,
        title: date.getFullYear() === now.getFullYear() ? month : `${month} ${date.getFullYear()}`,
        entries: [],
      };
      sections.push(section);
    }
    section.entries.push(entry);
  }
  return sections;
};

/**
 * A claim's transfer on its chain's explorer: Blockscout where the app has
 * one (Fuse), Basescan for Base, as the card's own transactions link.
 */
export const cashbackTxUrl = (
  chainId: number | null | undefined,
  hash: string | null | undefined,
): string | undefined => {
  if (!chainId || !hash) return undefined;
  const explorer =
    explorerUrls[chainId]?.blockscout ??
    (chainId === base.id ? base.blockExplorers.default.url : undefined);
  return explorer ? `${explorer}/tx/${hash}` : undefined;
};

/** A refused or failed claim, read from the API's answer. */
export interface CashbackClaimError {
  status: number | null;
  code: string | null;
  message: string | null;
}

export const readCashbackClaimError = async (error: unknown): Promise<CashbackClaimError> => {
  if (typeof Response === 'undefined' || !(error instanceof Response)) {
    return { status: null, code: null, message: null };
  }
  const body = await readErrorBody(error);
  return {
    status: error.status,
    code: typeof body.code === 'string' ? body.code : null,
    message: typeof body.message === 'string' && body.message.trim() ? body.message : null,
  };
};

// --- Response checks --------------------------------------------------------
//
// What the server sends is checked before the screens read it: a payload
// missing a field they rely on fails the request (and shows its error state)
// instead of throwing while rendering.

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string';
const isAmount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);
const isFlag = (value: unknown): value is boolean => typeof value === 'boolean';
const isTextOrNull = (value: unknown) => value === null || isText(value);
const isAmountOrNull = (value: unknown) => value === null || isAmount(value);
const isListOf = (value: unknown, check: (entry: Record<string, unknown>) => boolean) =>
  Array.isArray(value) && value.every(entry => isRecord(entry) && check(entry));
const isOneOf =
  <T extends string>(...allowed: T[]) =>
  (value: unknown): value is T =>
    typeof value === 'string' && (allowed as string[]).includes(value);
const isOneOfOrNull =
  <T extends string>(...allowed: T[]) =>
  (value: unknown): value is T | null =>
    value === null || isOneOf(...allowed)(value);

/** The keys of `T` that are not optional. */
type RequiredKeys<T> = {
  [K in keyof T]-?: Record<string, never> extends Pick<T, K> ? never : K;
}[keyof T];

/**
 * Every line of copy the screens read. Typed as a record of the interface's
 * keys, so adding a line to `CashbackAssetCopy` without listing it here fails
 * to compile. The server fills a line an admin never set with its default, so
 * it always sends all of them; the optional ones are newer than some servers,
 * and are checked only when sent.
 */
const COPY_LINES: Record<RequiredKeys<CashbackAssetCopy>, true> = {
  pickerTitle: true,
  onboardingTitle: true,
  exampleLead: true,
  exampleResult: true,
  feeFreeNote: true,
  poolNote: true,
  feeFreeBadge: true,
  confirmLabel: true,
  onboardingConfirmLabel: true,
  selectedLabel: true,
  limitReachedLabel: true,
  pickerFootnote: true,
  onboardingFootnote: true,
  unavailableBadge: true,
  unavailableReason: true,
  unavailableTitle: true,
  unavailableNote: true,
  changedToast: true,
  entryTitle: true,
  entrySubtitle: true,
  entryButton: true,
  settingsRowTitle: true,
  rewardsTitle: true,
  readyLabel: true,
  pendingPill: true,
  claimAllLabel: true,
  minClaimNote: true,
  assetRowTitle: true,
  assetRowFeeFree: true,
  assetRowPartial: true,
  changeLabel: true,
  pendingSection: true,
  claimLabel: true,
  pendingStatus: true,
  apyTag: true,
  marketClosedTag: true,
  convertingTag: true,
  marketClosedNote: true,
  convertingNote: true,
  historyLink: true,
  rewardsFootnote: true,
  emptyTitle: true,
  emptyBody: true,
  emptyPickButton: true,
  emptyInviteButton: true,
  historyTitle: true,
  filterAll: true,
  filterCard: true,
  filterReferral: true,
  sourceCard: true,
  sourceReferral: true,
  statusReady: true,
  statusClaimed: true,
  statusProcessing: true,
  historyEmpty: true,
  claimTitle: true,
  claimAllSubtitle: true,
  claimOneSubtitle: true,
  totalLabel: true,
  claimNote: true,
  claimPendingNote: true,
  claimChangedNote: true,
  claimConfirmLabel: true,
  cancelLabel: true,
  successTitle: true,
  successSubtitle: true,
  viewTransactionLabel: true,
  successButton: true,
  processingNote: true,
  claimPartialNote: true,
  failureTitle: true,
  failureBody: true,
  retryLabel: true,
  closeLabel: true,
  pendingSheetTitle: true,
  marketClosedBody: true,
  convertingBody: true,
  gotItLabel: true,
};
const OPTIONAL_COPY_LINES: Record<
  Exclude<keyof CashbackAssetCopy, RequiredKeys<CashbackAssetCopy>>,
  true
> = {
  filterAiApi: true,
  sourceAiApi: true,
  statusHeld: true,
  heldTitle: true,
  heldBody: true,
  heldButton: true,
  cutoffNotice: true,
  claimActivityTitle: true,
};
const isCopy = (value: unknown) =>
  isRecord(value) &&
  Object.keys(COPY_LINES).every(line => isText(value[line])) &&
  Object.keys(OPTIONAL_COPY_LINES).every(line => value[line] === undefined || isText(value[line]));

const isPendingReason = isOneOf('converting', 'market_closed');

const isOption = (entry: Record<string, unknown>) =>
  isText(entry.key) &&
  isText(entry.label) &&
  isText(entry.description) &&
  isText(entry.payoutToken) &&
  isText(entry.color) &&
  isAmountOrNull(entry.apyPercent) &&
  isFlag(entry.feeFree) &&
  isFlag(entry.available) &&
  isOneOfOrNull('country')(entry.unavailableReason);

export const isCashbackAssetState = (value: unknown): value is CashbackAssetState => {
  if (!isRecord(value) || !isFlag(value.available)) return false;
  if (!value.available) return isOneOf('not-tagged', 'disabled')(value.reason);
  const { current, change, rules } = value;
  return (
    isOneOf('team', 'everyone')(value.reason) &&
    isRecord(current) &&
    isText(current.asset) &&
    isText(current.label) &&
    isFlag(current.isDefault) &&
    isTextOrNull(current.chosenAt) &&
    isTextOrNull(current.unavailablePick) &&
    isListOf(value.assets, isOption) &&
    isCopy(value.copy) &&
    isRecord(change) &&
    isFlag(change.allowed) &&
    isAmountOrNull(change.remaining) &&
    isAmount(change.limit) &&
    isTextOrNull(change.resetsAt) &&
    isRecord(rules) &&
    isAmount(rules.fuseShare) &&
    isAmount(rules.exampleUsd) &&
    (rules.fuseOnlySources === undefined ||
      (Array.isArray(rules.fuseOnlySources) && rules.fuseOnlySources.every(isText)))
  );
};

const isGroup = (entry: Record<string, unknown>) =>
  isText(entry.asset) &&
  isText(entry.label) &&
  isText(entry.payoutToken) &&
  isText(entry.tokenAmount) &&
  isAmount(entry.usd) &&
  isAmountOrNull(entry.apyPercent) &&
  isAmount(entry.count);

export const isCashbackAssetRewardsView = (value: unknown): value is CashbackAssetRewardsView => {
  if (!isRecord(value) || !isFlag(value.available)) return false;
  if (!value.available) return true;
  const { current } = value;
  return (
    isFlag(value.claimEnabled) &&
    isAmount(value.minClaimUsd) &&
    isAmount(value.maxClaimUsd) &&
    isAmount(value.readyUsd) &&
    isAmount(value.pendingUsd) &&
    isAmount(value.processingUsd) &&
    isRecord(current) &&
    isText(current.asset) &&
    isText(current.label) &&
    isFlag(current.feeFree) &&
    isAmount(current.userPercent) &&
    isListOf(value.claimable, entry => isGroup(entry) && isFlag(entry.claimable)) &&
    isListOf(
      value.pending,
      entry =>
        isText(entry.asset) &&
        isText(entry.label) &&
        isText(entry.payoutToken) &&
        isAmount(entry.usd) &&
        isPendingReason(entry.reason) &&
        isAmount(entry.count),
    ) &&
    isListOf(value.processing, isGroup) &&
    isFlag(value.hasHistory) &&
    isCopy(value.copy) &&
    // Newer than some servers: checked only when sent.
    (value.heldUsd === undefined || isAmount(value.heldUsd)) &&
    (value.heldCount === undefined || isAmount(value.heldCount)) &&
    (value.picked === undefined || isFlag(value.picked)) &&
    (value.legacyPayoutsEndAt === undefined || isTextOrNull(value.legacyPayoutsEndAt)) &&
    (value.legacyPayoutsEnded === undefined || isFlag(value.legacyPayoutsEnded))
  );
};

export const isCashbackAssetHistoryPage = (value: unknown): value is CashbackAssetHistoryPage =>
  isRecord(value) &&
  isTextOrNull(value.nextCursor) &&
  isListOf(
    value.entries,
    entry =>
      isText(entry.id) &&
      isOneOf('card_cashback', 'referral', 'ai_api_cashback')(entry.source) &&
      isText(entry.asset) &&
      isText(entry.label) &&
      isText(entry.payoutToken) &&
      isAmount(entry.usd) &&
      isTextOrNull(entry.tokenAmount) &&
      isOneOf('held', 'pending', 'ready', 'processing', 'claimed')(entry.status) &&
      (entry.pendingReason === null || isPendingReason(entry.pendingReason)) &&
      isText(entry.earnedAt) &&
      isTextOrNull(entry.claimedAt) &&
      isTextOrNull(entry.txHash) &&
      isAmountOrNull(entry.chainId),
  );

export const isCashbackAssetClaimResult = (value: unknown): value is CashbackAssetClaimResult =>
  isRecord(value) &&
  isText(value.claimId) &&
  isAmount(value.claimedUsd) &&
  isAmount(value.processingUsd) &&
  isAmount(value.failedUsd) &&
  isListOf(
    value.results,
    entry =>
      isText(entry.asset) &&
      isText(entry.label) &&
      isText(entry.payoutToken) &&
      isText(entry.tokenAmount) &&
      isAmount(entry.usd) &&
      isOneOf('claimed', 'processing', 'failed')(entry.status) &&
      isTextOrNull(entry.txHash) &&
      isAmountOrNull(entry.chainId),
  );
