/**
 * Bottom-tab visibility configuration.
 *
 * The bottom tab bar is driven by two gates: the `href` on each `Tabs.Screen`
 * in `app/(protected)/(tabs)/_layout.tsx`, and the visible-name lists below
 * (consumed by the tab bar components). Keeping the lists here gives both the
 * legacy bar (`CustomTabBar`) and the redesigned bar (`NewCustomTabBar`) a
 * single source of truth.
 */

/** Tabs shown on the legacy bar (production) — current behavior. */
export const PUBLIC_TAB_NAMES = ['index', 'savings', 'card'] as const;

export const ACCOUNT_TAB_NAMES = ['index', 'earn', 'rewards'] as const;
export const REFRESHED_ACCOUNT_TAB_NAMES = ['index', 'card', 'earn', 'rewards'] as const;

export const ACCOUNT_TAB_LABELS: Record<string, string> = { index: 'Wallet', earn: 'Earn' };
