import {
  type AvailableCashbackAssetState,
  CASHBACK_ASSET_ERROR_CODES,
  type CashbackAssetCopy,
  type CashbackAssetKey,
} from '@/lib/types/cashback-asset';

/**
 * The cashback asset picker's rules (T-505), kept free of React so they are
 * tested once. Every name, colour and line of text comes from the API; only
 * each asset's coin artwork is bundled (`constants/cashbackAssetIcons.ts`).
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
 * The envelope's colours for an asset: the pocket fades from the asset's
 * colour at the top to white at the bottom, the back panel behind the coin is
 * a deeper tint of it.
 */
export const envelopeColors = (color: string) => ({
  pocketTop: mixHex(color, '#FFFFFF', 0.25),
  pocketMid: mixHex(color, '#FFFFFF', 0.72),
  pocketBottom: '#FFFFFF',
  backTop: mixHex(color, '#FFFFFF', 0.1),
  backBottom: mixHex(color, '#FFFFFF', 0.45),
  glow: withAlpha(color, 0.35),
});

/** A line of copy with `{asset}` and `{date}` filled in. */
export const fillCashbackAssetCopy = (
  template: string,
  values: { asset?: string; date?: string },
): string =>
  template.replace(/\{asset\}/g, values.asset ?? '').replace(/\{date\}/g, values.date ?? '');

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Mar 1" for when the month's changes reset. The month turns in UTC, so the date is UTC. */
export const formatResetDate = (iso: string | null | undefined): string => {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}`;
};

/** Where the carousel opens: on the user's current asset, else the first card. */
export const initialCashbackAssetIndex = (state: AvailableCashbackAssetState): number =>
  Math.max(
    0,
    state.assets.findIndex(entry => entry.key === state.current.asset),
  );

export type CashbackAssetButton =
  | { kind: 'confirm'; label: string; disabled: false }
  | { kind: 'selected' | 'limit'; label: string; disabled: true };

/**
 * The button under the card in view: Confirm, or dimmed — the user's current
 * asset ("Selected"), or the month's changes used ("You can change again on…").
 */
export const cashbackAssetButton = (
  state: AvailableCashbackAssetState,
  inView: CashbackAssetKey | undefined,
): CashbackAssetButton => {
  const copy: CashbackAssetCopy = state.copy;
  if (!inView || inView === state.current.asset) {
    return { kind: 'selected', label: copy.selectedLabel, disabled: true };
  }
  if (!state.change.allowed) {
    return {
      kind: 'limit',
      label: fillCashbackAssetCopy(copy.limitReachedLabel, {
        date: formatResetDate(state.change.resetsAt),
      }),
      disabled: true,
    };
  }
  return { kind: 'confirm', label: copy.confirmLabel, disabled: false };
};

/** A refused change, read from the API's answer. */
export interface CashbackAssetError {
  status: number | null;
  code: string | null;
  message: string;
  resetsAt: string | null;
  limitReached: boolean;
}

/** Reads a thrown Response (or anything else) into what the screen can say. */
export const readCashbackAssetError = async (error: unknown): Promise<CashbackAssetError> => {
  const fallback = 'Your cashback asset could not be changed. Please try again.';
  if (typeof Response === 'undefined' || !(error instanceof Response)) {
    return { status: null, code: null, message: fallback, resetsAt: null, limitReached: false };
  }
  let body: { message?: unknown; code?: unknown; resetsAt?: unknown } = {};
  try {
    body = await error.clone().json();
  } catch {
    // Not JSON: the status alone.
  }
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
