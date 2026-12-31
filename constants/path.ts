import { Href, Route } from 'expo-router';

import { DigitalWalletType } from '@/constants/digital-wallet';

/**
 * Value of the wallet screen's `screen` query param that opens the card details
 * pane — i.e. `/?screen=card-info`. Exported so the wallet screen matches on the
 * same constant the links are built from.
 */
export const CARD_INFO_SCREEN = 'card-info';

/** Identifies a Credit page opened from the Spend mode drawer on Home. */
export const CREDIT_SOURCE_SPEND_MODE = 'spend-mode';

/**
 * Name of the query param that, alongside `screen=card-info`, opens the
 * "Add to Wallet" guide on the card details pane with the right tab selected —
 * i.e. `/?screen=card-info&wallet=apple`.
 *
 * It exists so a link can land on the guide, not merely near it: the home
 * "Add to Apple Pay" banner is a redirect and nothing else, so the popup it
 * promises has to be openable from the URL rather than from a tap handler.
 */
export const CARD_INFO_WALLET_PARAM = 'wallet';

type Path = {
  ONBOARDING: Href;
  WELCOME: Href;
  HOME: Href;
  ASSETS: Href;
  // Email-first signup flow
  SIGNUP_EMAIL: Href;
  SIGNUP_OTP: Href;
  SIGNUP_USERNAME: Href;
  SIGNUP_CREATING: Href;
  SIGNUP_PASSKEY: Href;
  SAVINGS: Href;
  /** Savings with the FUSE vault preselected (rewards "skip the line" CTA). */
  SAVINGS_FUSE: Href;
  SAVINGS_OLD: Href;
  ACTIVITY: Href;
  /** Spending by month and category, opened from the Activity summary card. */
  ACTIVITY_INSIGHTS: Href;
  DEPOSIT: Href;
  /** The Card tab landing page. */
  CARD: Href;
  USER_KYC_INFO: Href;
  BANK_TRANSFER: Href;
  KYC: Href;
  SUMSUB_KYC: Href;
  BRIDGE_KYC: Href;
  CARD_TERMS_OF_SERVICE: Route;
  /**
   * @deprecated Not a user-reachable page any more — `/card/details` is a
   * redirect shim onto `CARD_INFO` so old deep links, push payloads and
   * bookmarks keep working. Navigate to `CARD_INFO` instead.
   */
  CARD_DETAILS: Route;
  /**
   * The card details surface: the wallet screen with its card pane open. The
   * pane is a layer on the wallet rather than a route of its own (that's what
   * lets the card fly into place without a screen mounting underneath it), so
   * the "page" is addressed by a query param the wallet reads on mount.
   */
  CARD_INFO: Href;
  CARD_DEPOSIT: Route;
  CARD_TRANSACTIONS: Route;
  CARD_READY: Href;
  CARD_PENDING: Href;
  /**
   * Pending 3D Secure challenges on a Wirex card. Reachable from the card screen
   * as well as from the push, because Wirex never retries a webhook it failed to
   * deliver and a challenge nobody was told about still has to be answerable.
   */
  CARD_3DS: Href;
  CARD_MAIN_CURRENCY: Href;
  /** The credit page: total borrowed, loan statuses, available spending, collateral and interest. */
  CARD_CREDIT: Href;
  CARD_ASSETS: Href;
  CARD_LOAN_SAFETY: Href;
  /** The order a Wirex card spends balances in, from "Edit order" on Card assets. */
  CARD_SPEND_ORDER: Href;
  /** The order a Wirex card locks collateral in, from "Edit order" on the Credit panel. */
  CARD_COLLATERAL_ORDER: Href;
  CARD_ACTIVATE: Href;
  /**
   * Rain sunset: a Rain cardholder's move to their new (Wirex) card — the
   * "Get your new Solid card" screen, then the Wirex verification and issuance.
   */
  CARD_NEW_CARD: Href;
  /** Rain sunset: withdraw the whole balance on a closing card to the wallet. */
  CARD_CLOSING_WITHDRAW: Href;
  CARD_QUESTIONNAIRE: Href;
  /** Rain sunset: the card the sunset closed, for a holder with no new card to go to. */
  CARD_CLOSED: Href;
  CARD_COUNTRY_SELECTION: Href;
  EARN: Href;
  /** Every stock and stock yield, from See all under Earn's Stocks. */
  EARN_STOCKS: Href;
  SETTINGS: Href;
  NOTIFICATIONS: Href;
  PASSKEY_NOT_SUPPORTED: Href;
  WALLET_RETURN: Href;
  POINTS: Href;
  REFERRAL: Href;
  /**
   * Deep link to the referral program: the v4 Refer screen when the program is
   * live, today's referral popup on the rewards screen otherwise. The rewards
   * screen makes that call, which is why every entry point goes through here.
   */
  REFERRAL_PROGRAM: Href;
  /** Referral v4: the Refer & Earn screen. Falls back to `REFERRAL_PROGRAM` while v4 is off. */
  REFER: Href;
  /** Referral v4: every invited friend and what each has earned the user. */
  REFER_INVITES: Href;
  POINTS_LEADERBOARD: Href;
  REWARDS: Href;
  REWARDS_BENEFITS: Href;
  AI_API: Href;
  AI_API_KEY: Href;
  AI_KEY_LANDING: string;
  AI_KEY_DASHBOARD: Href;
  AI_KEY_ACCOUNT: Href;
  AI_KEY_KEYS: Href;
  AI_KEY_USAGE: Href;
  AI_KEY_CHAT: Href;
  /** A coding agent's sign-in, approved with the key in this browser: `?code=ABCD-EFGH`. */
  AI_KEY_CONNECT: Href;
  /** A ChatGPT or Claude connector's OAuth consent, with the request in the query. */
  AI_KEY_AUTHORIZE: Href;
  AI_API_SETUP: Href;
  /** The public Solid Business pre-order page, for links from the website. */
  BUSINESS: Href;
  /** The signed-in pre-order: the offer, or the user's pre-order once paid. */
  BUSINESS_PREORDER: Href;
  BUSINESS_PREORDER_PAY: Href;
  BUSINESS_PREORDER_COMPANY: Href;
  /** The cashback asset picker (T-505), for users the server gives it to. */
  CASHBACK_ASSET: Href;
  /** Your rewards (T-506): what is ready to claim, per asset, and what is pending. */
  CASHBACK_REWARDS: Href;
  /** Every cashback and referral reward, with its status. */
  CASHBACK_REWARDS_HISTORY: Href;
  /** The cashback asset picker, once, in card onboarding. */
  CARD_CASHBACK_ASSET: Href;
  /** The cashback asset picker, from its row in Settings. */
  SETTINGS_CASHBACK_ASSET: Href;
  OVERVIEW: Href;
  /**
   * @deprecated Same story as `CARD` — `/card-onboard` served the standalone card
   * waitlist page and is now a shim that resumes the current setup flow.
   */
  CARD_WAITLIST: Href;
  CARD_WAITLIST_SUCCESS: Href;
  CARD_COUNTRY_VERIFICATION_REQUIRED: Href;
  RECOVERY: Route;
  ADD_REFERRER: Href;
  /** Your gifts: the gift links the user sent, and what they earned. */
  GIFTS: Href;
  GIFT_SEND: Href;
  QUEST_WALLET: Route;
  QR_SCANNER: Route;
  RESCUE_TOKEN: Href;
  AGENT: Href;
  GOODDOLLAR: Href;
  STOCKS: Href;
  SUPPORT: Href;
  HELP: Href;
};

export const path: Path = {
  GIFTS: '/gifts' as Href,
  GIFT_SEND: '/gifts/send' as Href,
  ONBOARDING: '/onboarding',
  WELCOME: '/welcome',
  HOME: '/',
  ASSETS: '/all-assets' as Href,
  // Email-first signup flow
  SIGNUP_EMAIL: '/signup/email',
  SIGNUP_OTP: '/signup/otp',
  // Note: Type assertion needed because Expo Router types are regenerated at dev server start
  SIGNUP_USERNAME: '/signup/username' as Href,
  SIGNUP_CREATING: '/signup/creating',
  SIGNUP_PASSKEY: '/signup/passkey',
  SAVINGS: '/savings',
  SAVINGS_FUSE: { pathname: '/savings', params: { vault: 'fuse' } } as Href,
  SAVINGS_OLD: '/savings-old',
  ACTIVITY: '/activity',
  ACTIVITY_INSIGHTS: '/activity/insights' as Href,
  DEPOSIT: '/deposit',
  CARD: '/card',
  USER_KYC_INFO: '/user-kyc-info',
  KYC: '/kyc',
  SUMSUB_KYC: '/sumsub-kyc',
  BRIDGE_KYC: '/bridge-kyc',
  BANK_TRANSFER: '/bank-transfer',
  CARD_TERMS_OF_SERVICE: '/card/bridge_terms_of_service',
  CARD_DETAILS: '/card/details',
  CARD_INFO: { pathname: '/', params: { screen: CARD_INFO_SCREEN } } as Href,
  CARD_DEPOSIT: '/card/deposit',
  CARD_TRANSACTIONS: '/card/details/transactions',
  CARD_READY: '/card/ready' as Href,
  CARD_PENDING: '/card/pending' as Href,
  CARD_3DS: '/card/3ds' as Href,
  CARD_MAIN_CURRENCY: '/card/main-currency' as Href,
  CARD_CREDIT: '/card/credit' as Href,
  CARD_ASSETS: '/card/assets' as Href,
  CARD_LOAN_SAFETY: '/card/credit/loan-safety' as Href,
  CARD_SPEND_ORDER: '/card/spend-order' as Href,
  CARD_COLLATERAL_ORDER: '/card/collateral-order' as Href,
  CARD_ACTIVATE: '/card/activate',
  CARD_NEW_CARD: '/card/new-card' as Href,
  CARD_CLOSING_WITHDRAW: '/card/closing-withdraw' as Href,
  CARD_QUESTIONNAIRE: '/card/questionnaire' as Href,
  CARD_CLOSED: '/card/closed' as Href,
  CARD_COUNTRY_SELECTION: '/card-onboard/country_selection',
  EARN: '/earn',
  EARN_STOCKS: '/earn/stocks' as Href,
  SETTINGS: '/settings',
  NOTIFICATIONS: '/notifications',
  PASSKEY_NOT_SUPPORTED: '/passkey-not-supported',
  WALLET_RETURN: '/wallet-return',
  POINTS: '/points',
  REFERRAL: '/referral',
  REFERRAL_PROGRAM: { pathname: '/rewards', params: { referral: 'open' } } as Href,
  // Note: Type assertion needed because Expo Router types are regenerated at dev server start
  REFER: '/rewards/refer' as Href,
  REFER_INVITES: '/rewards/refer/invites' as Href,
  POINTS_LEADERBOARD: '/points/leaderboard',
  REWARDS: '/rewards',
  REWARDS_BENEFITS: '/rewards/benefits',
  // Note: Type assertion needed because Expo Router types are regenerated at dev server start
  AI_API: '/rewards/ai-api' as Href,
  // The new key, shown once. Never carries the key itself — see useAiApiRevealStore.
  AI_API_KEY: '/rewards/ai-api-key' as Href,
  AI_API_SETUP: '/rewards/ai-api-setup' as Href,
  // The landing page in front of the key's workspace. A page of its own, not a
  // route of the app: load it with a link or `leaveForAiLanding`, never the router.
  AI_KEY_LANDING: '/ai3',
  AI_KEY_DASHBOARD: '/ai-api-3/dashboard' as Href,
  AI_KEY_ACCOUNT: '/ai-api-3/account' as Href,
  AI_KEY_KEYS: '/ai-api-3/keys' as Href,
  AI_KEY_USAGE: '/ai-api-3/usage' as Href,
  AI_KEY_CHAT: '/ai-api-3/chat' as Href,
  AI_KEY_CONNECT: '/ai-api-3/connect' as Href,
  AI_KEY_AUTHORIZE: '/ai-api-3/authorize' as Href,
  // Note: Type assertion needed because Expo Router types are regenerated at dev server start
  BUSINESS: '/business' as Href,
  BUSINESS_PREORDER: '/business-preorder' as Href,
  BUSINESS_PREORDER_PAY: '/business-preorder/pay' as Href,
  BUSINESS_PREORDER_COMPANY: '/business-preorder/company' as Href,
  // The cashback asset picker (T-505), for users the server gives it to.
  CASHBACK_ASSET: '/rewards/cashback-asset' as Href,
  CASHBACK_REWARDS: '/rewards/cashback-rewards' as Href,
  CASHBACK_REWARDS_HISTORY: '/rewards/cashback-rewards-history' as Href,
  CARD_CASHBACK_ASSET: '/card/cashback-asset' as Href,
  SETTINGS_CASHBACK_ASSET: '/settings/cashback-asset' as Href,
  OVERVIEW: '/overview',
  CARD_WAITLIST: '/card-onboard',
  CARD_WAITLIST_SUCCESS: '/card-onboard/success',
  // Note: Type assertion needed because Expo Router types are regenerated at dev server start
  CARD_COUNTRY_VERIFICATION_REQUIRED: '/card-onboard/country-verification-required' as Href,
  RECOVERY: '/recovery',
  ADD_REFERRER: '/add-referrer',
  QUEST_WALLET: '/quest-wallet',
  // Note: Type assertion needed because Expo Router types are regenerated at dev server start
  QR_SCANNER: '/qr-scanner' as Route,
  RESCUE_TOKEN: '/rescue-token' as Href,
  AGENT: '/agent' as Href,
  GOODDOLLAR: '/gooddollar' as Href,
  STOCKS: '/stocks' as Href,
  // The in-house support chat (users with the `supportChat` feature).
  SUPPORT: '/support' as Href,
  // The in-house help center (same users as the chat).
  HELP: '/help' as Href,
};

/**
 * The decision screen for one 3D Secure challenge.
 *
 * A function rather than a constant because the transaction id is the whole
 * address: this is where a 3DS push lands, and it has to land on the challenge
 * the merchant is holding, not on the list.
 *
 * `preview` carries what the push already knew — the amount and the merchant —
 * so the screen has something to render while the authoritative pending list
 * loads behind it. A 3DS challenge is on the merchant's clock; a spinner spends
 * time the cardholder does not have. Undefined fields are dropped rather than
 * passed, so they never reach the URL as the string "undefined".
 */
/**
 * The card details surface with the "Add to Wallet" guide already open on
 * `wallet`'s tab — `CARD_INFO` plus {@link CARD_INFO_WALLET_PARAM}.
 *
 * A function rather than a constant because the tab is the whole point: an iOS
 * user asked to add the card to Apple Pay must not land on Google's
 * instructions.
 */
export const cardInfoWalletGuidePath = (wallet: DigitalWalletType): Href =>
  ({
    pathname: '/',
    params: { screen: CARD_INFO_SCREEN, [CARD_INFO_WALLET_PARAM]: wallet },
  }) as Href;

/**
 * One card transaction's own detail screen.
 *
 * The activity detail route is shared by wallet and card rows, and the `card-`
 * prefix on the id is what tells them apart: `/activity/[clientTxId]` reads it
 * off the front (`isCardTransaction`) and asks the issuer for the transaction
 * instead of looking for it on chain. Built here rather than spelled out at each
 * call site so a card push and a tapped feed row address the same screen the
 * same way.
 */
export const cardTransactionDetailPath = (transactionId: string): Href =>
  `/activity/card-${transactionId}` as Href;

/** Referral v4: one invited friend, by their user id. */
export const referFriendPath = (referredUserId: string): Href =>
  ({
    pathname: '/rewards/refer/[friendId]',
    params: { friendId: referredUserId },
    // Expo Router's generated route types are rebuilt when the dev server
    // starts, so a route added in the same change is not in them yet.
  }) as unknown as Href;

/**
 * The public invite page for a referral code — the in-app address of the
 * `https://app.solid.xyz/invite/CODE` link a referrer shares.
 */
export const invitePath = (code: string): Href => `/invite/${encodeURIComponent(code)}` as Href;

/** `?flow=wirex` on the country screen: step 1 of the Wirex onboarding, under its stepper. */
export const WIREX_ONBOARDING_FLOW = 'wirex';

/**
 * The country screen as step 1 of the Wirex card onboarding (Figma 1 · Country). The plain
 * `CARD_COUNTRY_SELECTION` keeps today's screen for every other entry point.
 */
export const wirexCountrySelectionPath = (): Href =>
  ({
    pathname: '/card-onboard/country_selection',
    params: { flow: WIREX_ONBOARDING_FLOW },
  }) as Href;

export const cardThreeDsRequestPath = (
  transactionId: string,
  preview?: {
    amount?: string;
    currency?: string;
    merchantName?: string;
    cardLast4?: string;
  },
): Href =>
  ({
    pathname: '/card/3ds/[transactionId]',
    params: {
      transactionId,
      ...Object.fromEntries(Object.entries(preview ?? {}).filter(([, value]) => Boolean(value))),
    },
    // Expo Router's generated route types are rebuilt when the dev server
    // starts, so a route added in the same change is not in them yet.
  }) as unknown as Href;

/** A stock's page (`/earn/stocks/AAPL`): its token and its yield, together. */
export const stockPagePath = (ticker: string): Href => `/earn/stocks/${ticker}` as Href;

/**
 * Where a signed-in user opens the gift their link holds. The number is a query
 * param, not a path segment, so the page survives a reload on the static web
 * export. `isNew` follows someone through signup: it only changes the greeting.
 */
export const openGiftPath = (index: number, { isNew = false } = {}): string =>
  `/gifts/open?index=${index}${isNew ? '&new=1' : ''}`;
