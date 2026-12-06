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
}

/** Every line of text the picker shows. `{asset}` and `{date}` are filled in. */
export interface CashbackAssetCopy {
  entryTitle: string;
  entrySubtitle: string;
  pickerTitle: string;
  pickerSubtitle: string;
  confirmLabel: string;
  selectedLabel: string;
  limitReachedLabel: string;
  successTitle: string;
  successSubtitle: string;
  successButton: string;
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
      /** The assets offered to this user, in order. */
      assets: CashbackAssetOption[];
      copy: CashbackAssetCopy;
      change: CashbackAssetChange;
    };

export type AvailableCashbackAssetState = Extract<CashbackAssetState, { available: true }>;

/** The error codes `POST /cashback-asset` answers with. */
export const CASHBACK_ASSET_ERROR_CODES = {
  LIMIT_REACHED: 'CASHBACK_ASSET_CHANGE_LIMIT_REACHED',
  NOT_AVAILABLE: 'CASHBACK_ASSET_NOT_AVAILABLE',
} as const;
