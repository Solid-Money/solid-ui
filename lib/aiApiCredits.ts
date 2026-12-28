import { Platform } from 'react-native';

/**
 * Buying AI API credits by card, which happens on Stripe's own page.
 *
 * Web only. Credits are digital goods, which the App Store and Google Play
 * don't let an app sell by card outside a few regions and programs, so the
 * native apps show a balance bought on the web but never a way to buy.
 */
export const CAN_BUY_AI_API_CREDITS = Platform.OS === 'web';

/** A new key's form, kept while the user is away paying. */
export type AiApiKeyDraft = {
  name: string;
  limit: number | null;
  isCustom: boolean;
  customText: string;
};

/** What the app needs to remember across the trip to Stripe: the page is left. */
export interface PendingCreditsPurchase {
  userId: string;
  /** The balance before paying. Credits have landed once it is above this. */
  balanceUsd: number;
  /**
   * All credits ever bought, before paying. Better than the balance, which
   * agents can spend back down before the page returns. Missing when the
   * backend didn't say.
   */
  purchasedUsd?: number;
  /** Set when credits were bought from the new-key sheet, to pick it up again. */
  draft?: AiApiKeyDraft;
}

const STORAGE_KEY = 'solid-ai-api-credits';

/** How long leaving can take before the button is offered again. */
const LEAVING_MS = 5000;

/**
 * Leave for Stripe's page in this tab: opened after a request, a new tab would
 * be blocked. Stays pending for a moment so the button keeps its spinner while
 * the browser goes, and recovers if the user comes straight back.
 */
export const openCreditsCheckout = async (
  url: string,
  pending: PendingCreditsPurchase,
): Promise<void> => {
  if (!CAN_BUY_AI_API_CREDITS) throw new Error('Credits can’t be bought in this app.');
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(pending));
  } catch {
    // Without it the return still works, only without the draft and the exact start.
  }
  window.location.assign(url);
  await new Promise(resolve => setTimeout(resolve, LEAVING_MS));
};

/** What was kept for this user, if they left from this tab. */
export const readPendingCreditsPurchase = (
  userId: string | undefined,
): PendingCreditsPurchase | null => {
  if (!CAN_BUY_AI_API_CREDITS || !userId) return null;
  try {
    const pending = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null');
    return pending?.userId === userId && typeof pending.balanceUsd === 'number' ? pending : null;
  } catch {
    return null;
  }
};

export const clearPendingCreditsPurchase = (): void => {
  if (!CAN_BUY_AI_API_CREDITS) return;
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing was kept.
  }
};
