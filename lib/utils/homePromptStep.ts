import { DigitalWalletType } from '@/constants/digital-wallet';
import { CardStatusResponse } from '@/lib/types';
import { canReplaceClosedCard, isClosedByIssuer } from '@/lib/utils/cardStatusRouting';
import { KycProgress, resolveKycProgress } from '@/lib/utils/kyc/verificationProgress';

import type { HomePromptKey } from '@/store/useHomePromptStore';

export interface HomePromptStepInput {
  /** Whether the user holds a usable (active/frozen, non-Bridge) card. */
  hasCard: boolean;
  /** Whether the user has funded their account. */
  depositCompleted: boolean;
  /** `/cards/status`, or null/undefined before it has answered. */
  cardStatus: CardStatusResponse | null | undefined;
  /** Local "the provider SDK was opened" marker — see `hasStartedKyc`. */
  kycStartedAt?: number | null;
  /** Whether the card already has spend against it. */
  hasSpentOnCard: boolean;
  /**
   * Whether the card history has answered yet — false only while the first page
   * is still in flight. A failed request counts as resolved: an unreachable
   * history must not withhold the wallet nudge indefinitely.
   */
  isCardSpendResolved: boolean;
  /**
   * The wallet this device can add the card to, or null off-device (desktop
   * web), where there is no wallet to provision into.
   */
  wallet: DigitalWalletType | null;
  /** Push-provisioning state, once asked for. */
  eligibility?: {
    alreadyInAppleWallet?: boolean;
    alreadyInGoogleWallet?: boolean;
  } | null;
  /**
   * Wirex: a card payment was declined for want of funds in the last 24 hours, the balance
   * still does not cover it, and its banner has not been closed. See `useDeclinedPaymentPrompt`.
   */
  hasUncoveredDecline?: boolean;
  /** Wirex: EURC on Base the card cannot spend because euro spending is off. */
  holdsUnusableEurc?: boolean;
  /** Wirex: dollars or crypto on Base the card cannot spend because Base is off. */
  holdsUnreachableBase?: boolean;
}

/**
 * Which rung of the card funnel the user is on, and therefore which CTA banner
 * the wallet screen shows under the card (Figma 25141:6965):
 *
 * 1. `get-card` — never entered verification.
 * 2. `verification` — entered it and walked away.
 * 3. `kyc-review` — submitted; waiting on a decision.
 * 4. `kyc-rejected` — declined.
 * 5. `activate-card` — verified, no card issued yet.
 *    `replace-card` — the same rung for a cardholder whose card was closed
 *    (e.g. after its details leaked) and who can order the next one.
 * 6. `fund` — card issued, account unfunded.
 * 7. `card-declined` — Wirex: a payment declined in the last day that the
 *    balance still does not cover (Figma 28856:9595).
 * 8. `euro-spending` — Wirex: EURC the card cannot spend until euro spending is
 *    on (Figma 28856:9637).
 * 9. `base-spending` — Wirex: dollars or crypto on Base the card cannot spend
 *    until Base is on. Not drawn; the euro banner's layout.
 * 10. `add-to-wallet` — funded card that isn't in Apple/Google Wallet.
 * 11. `cashback` — the card has been used; the terminal banner.
 *
 * Pure, so the ladder can be tested without mounting the screen. `useHomePrompt`
 * gathers the inputs, applies the snooze and hands the answer to
 * `HomePromptCard`.
 *
 * There is deliberately no fall-through between rungs: the step the user is
 * actually on is the only one worth showing, and no banner beats the wrong
 * banner. Both issuers feed this — `resolveKycProgress` folds Rain's application
 * status and the backend `kycStatus` (which is what the Wirex/Sumsub flow
 * reports) into one ladder, so neither provider needs a branch here.
 */
export function resolveHomePromptStep({
  hasCard,
  depositCompleted,
  cardStatus,
  kycStartedAt,
  hasSpentOnCard,
  isCardSpendResolved,
  wallet,
  eligibility,
  hasUncoveredDecline = false,
  holdsUnusableEurc = false,
  holdsUnreachableBase = false,
}: HomePromptStepInput): HomePromptKey | null {
  // Rain sunset: the sunset closed their card. Its own banner says so and offers
  // the withdrawal or the new card; read as "no card", the ladder would offer to
  // activate the card that was just closed.
  if (cardStatus?.rainSunset?.cardClosed) return null;

  // The card partner closed the account: no rung of the ladder can be climbed
  // (no card can be activated or ordered again), and the card tab explains why.
  if (isClosedByIssuer(cardStatus)) return null;

  // Verified long ago and spent on a card that is now gone: "Your Solid card is
  // ready! Activate" would be the wrong news, and was all this user was shown.
  if (canReplaceClosedCard(cardStatus)) return 'replace-card';

  if (!hasCard) return kycBanner(resolveKycProgress(cardStatus, kycStartedAt ?? null));

  if (!depositCompleted) return 'fund';

  // All ahead of the cashback banner — which a Wirex cardholder never sees anyway,
  // because the cashback tile hides it — so a funded cardholder who has used the
  // card, and so had no banner at all, is told why a payment failed and what their
  // Base balance is waiting for. A decline is the most urgent: it is a payment
  // they are trying to make, possibly at a till right now.
  if (hasUncoveredDecline) return 'card-declined';
  if (holdsUnusableEurc) return 'euro-spending';
  if (holdsUnreachableBase) return 'base-spending';

  // The card has been used, so every earlier step is behind the user. This
  // outranks the wallet nudge: the design treats "has transactions" as the last
  // rung of the ladder, and this banner is the one that then stays for good.
  if (hasSpentOnCard) return 'cashback';

  // Nothing until the history has answered, or a returning cardholder is shown
  // the wallet nudge — a step they are already past — for as long as the load
  // takes, and then watched it swap under them.
  if (!isCardSpendResolved) return null;

  // Only ask a device that has a wallet, and only once eligibility has answered
  // — an unknown answer must not be read as "not in the wallet yet".
  if (wallet && eligibility && !isCardInWallet(wallet, eligibility)) return 'add-to-wallet';

  return null;
}

/** The banner for a user with no card, keyed on how far verification got. */
function kycBanner(progress: KycProgress): HomePromptKey {
  switch (progress) {
    case 'not-started':
      return 'get-card';
    case 'unfinished':
      return 'verification';
    case 'in-review':
      return 'kyc-review';
    case 'rejected':
      return 'kyc-rejected';
    case 'approved':
      // Verified but no usable card yet. That covers a card the issuer has
      // ordered and not opened (`pending`) as well as one never ordered; both
      // resume at /card/activate, which is where the CTA sends them.
      return 'activate-card';
  }
}

/** Whether the card is already in the wallet this device would add it to. */
function isCardInWallet(
  wallet: DigitalWalletType,
  eligibility: NonNullable<HomePromptStepInput['eligibility']>,
): boolean {
  return wallet === DigitalWalletType.Google
    ? Boolean(eligibility.alreadyInGoogleWallet)
    : Boolean(eligibility.alreadyInAppleWallet);
}
