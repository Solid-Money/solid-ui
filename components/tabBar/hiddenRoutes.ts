/**
 * Tab routes that render without the bottom bar.
 *
 * - `settings`: its own full-screen list.
 * - `sumsub-kyc`: the embedded Sumsub widget owns the whole viewport, and the
 *   bar sits on top of its "Agree and continue" button.
 */
const HIDDEN_TAB_ROUTES = new Set(['settings', 'sumsub-kyc']);

/**
 * Nested routes that render without the bottom bar, keyed by the deepest focused
 * route name inside the active tab.
 *
 * - `benefits`: the rewards benefits screen has its own bottom fade + CTA.
 * - `ready`: the card consent screen is a tall single-purpose form, and the bar
 *   covers its last checkbox on short screens.
 * - `main-currency`: the card's main currency picker; the bar covers its Switch button.
 * - `spend-order`, `collateral-order`: the card's order editors; the bar covers their Save
 *   button and the bottom band a lifted row auto-scrolls the page in.
 * - `credit`: the card's Credit page; the bar covers its loan actions and the end of the page.
 * - `assets`: Card assets uses its own header and a full-height scrolling list.
 * - `closing-withdraw`: the closing card's withdraw screen; the bar covers its Withdraw
 *   button, so the balance cannot be moved off the card.
 * - `new-card`: the move to the new card; the bar covers "Not now" and the lower edge of the
 *   button above it. Same pinned footer as `closing-withdraw`.
 * - `activate`, `pending`, `closed`, `country_selection`: the card onboarding screens pin their
 *   next step to the bottom edge (`WirexOnboardingLayout`'s footer). The bar sat on top of it: on
 *   Android, where the bar is taller, it covered "Continue verification" completely, so an
 *   applicant asked for another document could not reopen the check.
 * - `ai-api`, `ai-api-key`, `ai-api-setup`: the AI API screens end in their own
 *   full-width buttons, which the bar would sit on.
 * - `refer/*`: the referral v4 screens pin their share bar to the bottom edge.
 * - `cashback-asset`, `cashback-rewards`, `cashback-rewards-history`: the cashback asset
 *   picker (from Rewards and in card onboarding) ends in its own button, and Your rewards
 *   and its history in their own buttons and long lists.
 */
const HIDDEN_NESTED_ROUTES = new Set([
  'benefits',
  'ready',
  'main-currency',
  'spend-order',
  'collateral-order',
  'credit',
  'assets',
  'closing-withdraw',
  'new-card',
  'activate',
  'pending',
  'closed',
  'country_selection',
  'ai-api',
  'ai-api-key',
  'ai-api-setup',
  'refer/index',
  'refer/invites',
  'refer/[friendId]',
  'cashback-asset',
  'cashback-rewards',
  'cashback-rewards-history',
]);

/**
 * Whether the bottom bar is left out for the focused route: `tabRoute` is the active tab, and
 * `nestedRoute` the deepest focused route inside it.
 */
export function isTabBarHidden(tabRoute?: string, nestedRoute?: string): boolean {
  return Boolean(
    (tabRoute && HIDDEN_TAB_ROUTES.has(tabRoute)) ||
    (nestedRoute && HIDDEN_NESTED_ROUTES.has(nestedRoute)),
  );
}
