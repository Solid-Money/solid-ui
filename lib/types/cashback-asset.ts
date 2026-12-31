/**
 * The asset a user takes their cashback and referral rewards in (T-505),
 * as `GET/POST /accounts/v1/cashback-asset` serves it. Every value the picker
 * shows — the assets, their names, colours and payout tokens, and every line
 * of text — is admin config read from here.
 */
export type CashbackAssetKey = 'FUSE' | 'USD' | 'EUR' | 'BTC' | 'ANT' | 'SPCX' | 'AAPL' | 'NVDA';

export interface CashbackAssetOption {
  key: CashbackAssetKey;
  /** The name on the card. */
  label: string;
  /** One line under the name. */
  description: string;
  /** The yield-bearing token paid out, e.g. soBTC. */
  payoutToken: string;
  /** The card's tint, `#RRGGBB`. */
  color: string;
  /** The yield shown with the asset, in percent; null shows none. */
  apyPercent: number | null;
  /** Paid 100%, with no share for the referral pool (FUSE). */
  feeFree: boolean;
  /** Whether this user may pick it. Blocked where they live: shown, disabled. */
  available: boolean;
  unavailableReason: 'country' | null;
}

/**
 * Every line of text the picker, rewards, history and claim screens show
 * (T-505, T-506). Words in braces (`{asset}`, `{amount}`, ...) are filled in;
 * each line's admin help names the ones it takes.
 */
export interface CashbackAssetCopy {
  pickerTitle: string;
  onboardingTitle: string;
  exampleLead: string;
  exampleResult: string;
  feeFreeNote: string;
  poolNote: string;
  feeFreeBadge: string;
  confirmLabel: string;
  onboardingConfirmLabel: string;
  selectedLabel: string;
  limitReachedLabel: string;
  pickerFootnote: string;
  onboardingFootnote: string;
  unavailableBadge: string;
  unavailableReason: string;
  unavailableTitle: string;
  unavailableNote: string;
  changedToast: string;
  entryTitle: string;
  entrySubtitle: string;
  entryButton: string;
  settingsRowTitle: string;
  rewardsTitle: string;
  readyLabel: string;
  pendingPill: string;
  claimAllLabel: string;
  minClaimNote: string;
  assetRowTitle: string;
  assetRowFeeFree: string;
  assetRowPartial: string;
  changeLabel: string;
  pendingSection: string;
  claimLabel: string;
  pendingStatus: string;
  apyTag: string;
  marketClosedTag: string;
  convertingTag: string;
  marketClosedNote: string;
  convertingNote: string;
  historyLink: string;
  rewardsFootnote: string;
  emptyTitle: string;
  emptyBody: string;
  emptyPickButton: string;
  emptyInviteButton: string;
  historyTitle: string;
  filterAll: string;
  filterCard: string;
  filterReferral: string;
  /** Absent from a server older than AI API cashback in rewards. */
  filterAiApi?: string;
  sourceCard: string;
  sourceReferral: string;
  sourceAiApi?: string;
  statusReady: string;
  statusClaimed: string;
  statusProcessing: string;
  /** A reward held until the user picks an asset. */
  statusHeld?: string;
  historyEmpty: string;
  claimTitle: string;
  claimAllSubtitle: string;
  claimOneSubtitle: string;
  totalLabel: string;
  claimNote: string;
  claimPendingNote: string;
  /** On the confirmation shown again because more turned ready meanwhile. */
  claimChangedNote: string;
  claimConfirmLabel: string;
  cancelLabel: string;
  successTitle: string;
  successSubtitle: string;
  viewTransactionLabel: string;
  successButton: string;
  processingNote: string;
  claimPartialNote: string;
  failureTitle: string;
  failureBody: string;
  retryLabel: string;
  closeLabel: string;
  pendingSheetTitle: string;
  marketClosedBody: string;
  convertingBody: string;
  gotItLabel: string;
  /**
   * Rewards held because the old payouts ended before the user picked an
   * asset; `heldBody` takes `{amount}`. Absent from an older server.
   */
  heldTitle?: string;
  heldBody?: string;
  heldButton?: string;
  /** Before the old payouts end, to users who have not picked; takes `{date}`. */
  cutoffNotice?: string;
  /** The Activity row a claim writes (shown by the server, not here). */
  claimActivityTitle?: string;
}

export interface CashbackAssetChange {
  /** Whether the user may change now. */
  allowed: boolean;
  /** Changes left this month; null without a limit. */
  remaining: number | null;
  limit: number;
  /** When the month's changes reset (UTC); null without a limit. */
  resetsAt: string | null;
}

export type CashbackAssetState =
  | {
      available: false;
      reason: 'not-tagged' | 'disabled';
    }
  | {
      available: true;
      reason: 'team' | 'everyone';
      current: {
        asset: CashbackAssetKey;
        label: string;
        /** Paid in the default: never picked, or the pick is no longer offered. */
        isDefault: boolean;
        chosenAt: string | null;
        /** Their pick, when it is no longer offered to them. */
        unavailablePick: CashbackAssetKey | null;
      };
      /** Every asset in the carousel's order: offered, and blocked where they live. */
      assets: CashbackAssetOption[];
      copy: CashbackAssetCopy;
      change: CashbackAssetChange;
      /** What the picker's example is worked out with. */
      rules: {
        /** The referral pool's share of a reward in any asset but FUSE (0.1). */
        fuseShare: number;
        /** The cashback the example is worked out on, USD. */
        exampleUsd: number;
        /**
         * Rewards always paid in FUSE, whatever the user picks (referral
         * rewards, AI API cashback): the pick is for the rest. Absent from an
         * older server.
         */
        fuseOnlySources?: CashbackAssetRewardSource[];
      };
    };

export type AvailableCashbackAssetState = Extract<CashbackAssetState, { available: true }>;

/** Where a pick was made: the Rewards screen's Change, or card onboarding. */
export type CashbackAssetPickerSource = 'settings' | 'onboarding';

/** The error codes `POST /cashback-asset` answers with. */
export const CASHBACK_ASSET_ERROR_CODES = {
  LIMIT_REACHED: 'CASHBACK_ASSET_CHANGE_LIMIT_REACHED',
  NOT_AVAILABLE: 'CASHBACK_ASSET_NOT_AVAILABLE',
  /** More turned ready than the total the user confirmed; nothing was claimed. */
  CLAIM_CHANGED: 'CASHBACK_ASSET_CLAIM_CHANGED',
} as const;

// --- Rewards (T-506) --------------------------------------------------------

export type CashbackAssetPendingReason = 'converting' | 'market_closed';
export type CashbackAssetRewardSource = 'card_cashback' | 'referral' | 'ai_api_cashback';

/** One asset's rewards ready to claim (or claimed and confirming), added up. */
export interface CashbackAssetRewardGroup {
  asset: CashbackAssetKey;
  label: string;
  payoutToken: string;
  /** The token amount, a decimal string. */
  tokenAmount: string;
  usd: number;
  apyPercent: number | null;
  count: number;
}

/** One asset's pending rewards, added up, with why they wait. */
export interface CashbackAssetPendingGroup {
  asset: CashbackAssetKey;
  label: string;
  payoutToken: string;
  usd: number;
  reason: CashbackAssetPendingReason;
  count: number;
}

/** `GET /accounts/v1/cashback-asset/rewards`: the Your rewards screen. */
export type CashbackAssetRewardsView =
  | { available: false }
  | {
      available: true;
      claimEnabled: boolean;
      minClaimUsd: number;
      /** 0: no maximum. */
      maxClaimUsd: number;
      readyUsd: number;
      pendingUsd: number;
      processingUsd: number;
      /**
       * Held until the user picks an asset: the old payouts ended before they
       * did. Not in any asset yet, so neither ready nor pending. These five
       * are absent from a server older than the cutoff.
       */
      heldUsd?: number;
      heldCount?: number;
      /** Whether the user has picked an asset. */
      picked?: boolean;
      /** When the old payouts end for users who have not picked (ISO 8601); null: never. */
      legacyPayoutsEndAt?: string | null;
      legacyPayoutsEnded?: boolean;
      /** The asset new cashback is paid in, and the user's share of it (100, 90). */
      current: {
        asset: CashbackAssetKey;
        label: string;
        feeFree: boolean;
        userPercent: number;
      };
      /** Ready, per asset; `claimable` is false while no transfer pays that asset. */
      claimable: (CashbackAssetRewardGroup & { claimable: boolean })[];
      pending: CashbackAssetPendingGroup[];
      /** Claimed, transfer not confirmed yet. */
      processing: CashbackAssetRewardGroup[];
      hasHistory: boolean;
      copy: CashbackAssetCopy;
    };

export type AvailableCashbackAssetRewards = Extract<CashbackAssetRewardsView, { available: true }>;

export type CashbackAssetHistoryStatus = 'held' | 'pending' | 'ready' | 'processing' | 'claimed';

/** One row of the rewards history. */
export interface CashbackAssetHistoryItem {
  id: string;
  source: CashbackAssetRewardSource;
  asset: CashbackAssetKey;
  label: string;
  payoutToken: string;
  usd: number;
  /** Null until converted. */
  tokenAmount: string | null;
  status: CashbackAssetHistoryStatus;
  pendingReason: CashbackAssetPendingReason | null;
  earnedAt: string;
  claimedAt: string | null;
  txHash: string | null;
  chainId: number | null;
}

/** `GET /accounts/v1/cashback-asset/rewards/history` */
export interface CashbackAssetHistoryPage {
  entries: CashbackAssetHistoryItem[];
  /** Pass as `before` for the next page; null on the last. */
  nextCursor: string | null;
}

export type CashbackAssetHistoryFilter = 'all' | CashbackAssetRewardSource;

/** `POST /accounts/v1/cashback-asset/rewards/claim` */
export interface CashbackAssetClaimResult {
  claimId: string;
  claimedUsd: number;
  /** Sent, not confirmed: lands in the account shortly. */
  processingUsd: number;
  /** Not sent, and claimable again. */
  failedUsd: number;
  results: {
    asset: CashbackAssetKey;
    label: string;
    payoutToken: string;
    tokenAmount: string;
    usd: number;
    status: 'claimed' | 'processing' | 'failed';
    txHash: string | null;
    chainId: number | null;
  }[];
}

/** The error codes `POST /cashback-asset/rewards/claim` answers with. */
export const CASHBACK_ASSET_CLAIM_ERROR_CODES = {
  DISABLED: 'CASHBACK_ASSET_CLAIM_DISABLED',
  NOTHING: 'CASHBACK_ASSET_CLAIM_NOTHING',
  BELOW_MINIMUM: 'CASHBACK_ASSET_CLAIM_BELOW_MINIMUM',
  ABOVE_MAXIMUM: 'CASHBACK_ASSET_CLAIM_ABOVE_MAXIMUM',
  FAILED: 'CASHBACK_ASSET_CLAIM_FAILED',
} as const;
