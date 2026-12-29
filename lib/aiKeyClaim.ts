/**
 * The token that opens a bought key, kept by the browser that paid while it is
 * away on Stripe. Local, not session, storage: some browsers bring the buyer
 * back in another tab.
 */
const storageKey = (sessionId: string) => `solid-ai-key-claim:${sessionId}`;

export const keepAiKeyClaim = (sessionId: string, claimToken: string): boolean => {
  try {
    window.localStorage.setItem(storageKey(sessionId), claimToken);
    return true;
  } catch {
    return false;
  }
};

export const readAiKeyClaim = (sessionId: string): string | null => {
  try {
    return window.localStorage.getItem(storageKey(sessionId));
  } catch {
    return null;
  }
};

export const forgetAiKeyClaim = (sessionId: string): void => {
  try {
    window.localStorage.removeItem(storageKey(sessionId));
  } catch {
    // Nothing was kept.
  }
};
