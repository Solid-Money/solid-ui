/** Why every key on the account is stopped at once. */
export type AiApiPauseReason = 'wallet_empty' | 'billing_mandate' | 'admin';

/** What a key reads as on the dashboard. */
export type AiApiKeyStatus = 'active' | 'limit_reached' | 'paused' | 'disabled';

/** Tokens used, split the way they are priced. */
export interface AiApiTokenSplit {
  /** Input read at the full price. */
  input: number;
  /** Input read from the provider's prompt cache. */
  cachedInput: number;
  /** Input written to the provider's prompt cache. */
  cacheWrite: number;
  output: number;
}

export interface AiApiKey {
  id: string;
  name: string;
  /** The last four characters, to tell keys apart. The key itself is never sent again. */
  last4: string;
  monthlyLimitUsd: number;
  spentThisMonthUsd: number;
  cashbackThisMonthUsd: number;
  requestsThisMonth: number;
  /** This month's tokens on this key. Missing on an older backend. */
  tokensThisMonth?: AiApiTokenSplit;
  status: AiApiKeyStatus;
  lastUsedAt: string | null;
  /** First successful generation. A failed attempt can also update lastUsedAt. */
  firstUsedAt?: string | null;
  createdAt: string;
}

export interface AiApiMandate {
  moduleEnabled: boolean;
  registered: boolean;
  paused: boolean;
  cancelled: boolean;
  maxPerPeriodUsd: number;
  periodSeconds: number;
}

/** What usage is paid from: USDC in the Wallet, or credits bought by card. One at a time. */
export type AiApiPaymentMethod = 'wallet' | 'card';

/** Prepaid credits, bought by card on Stripe's page. */
export interface AiApiCredits {
  /** Whether the user can buy credits right now. */
  canBuy: boolean;
  /** The amounts to choose from. Not relied on: without them nothing can be picked. */
  optionsUsd?: number[] | null;
  /** May be slightly below zero after requests that ran at once. */
  balanceUsd: number;
  /** What must be added for agents to run on credits: again, or instead of the Wallet. */
  shortfallUsd: number;
  /** All the credits ever bought. Only goes up. Missing on an older backend. */
  purchasedUsd?: number;
}

export interface AiApiBilling {
  /** Whether usage can be charged at all in this environment. */
  configured: boolean;
  chainId: number;
  moduleAddress: string | null;
  /** The period the mandate is signed with, in seconds. */
  periodSeconds: number;
  mandate: AiApiMandate | null;
  /** What the mandate must allow per period for the keys the user has now. */
  requiredMandateUsd: number;
  /** True when the user must sign (again) before charges can work. */
  needsMandate: boolean;
  /**
   * What the Wallet holds of the billing tokens on Base, in USD — USDC at par,
   * soUSD at its share price. The most one charge could take right now.
   */
  walletBalanceUsd: number | null;
  /** The tokens a charge is drawn from, in order: `["USDC"]`, later `["USDC", "soUSD"]`. */
  billingTokens: string[];
  /** Usage collected but not charged yet. */
  openChargeUsd: number;
  /**
   * The Wallet can't pay for what is used and not yet paid: requests are
   * refused until funds arrive, without the account being paused.
   */
  walletShort: boolean;
  /**
   * How much the Wallet must receive, in USD, for agents to run again, rounded
   * up to the cent: 0 when nothing is missing, null when the balance could not
   * be read. Absent from a backend that predates it.
   */
  walletShortfallUsd?: number | null;
  /** With `card`, the Wallet fields above are unset. Absent from an older backend. */
  paymentMethod?: AiApiPaymentMethod;
  /** Null (or absent, on an older backend) when paying by card is not offered. */
  credits?: AiApiCredits | null;
}

export const AI_API_MODEL_CAPABILITIES = [
  'chat',
  'coding',
  'reasoning',
  'vision',
  'tools',
  'web',
  'long-context',
  'translation',
  'image-video',
  'image',
  'audio',
  'decision',
] as const;

export type AiApiModelCapability = (typeof AI_API_MODEL_CAPABILITIES)[number];

export interface AiApiUnitPrice {
  unit: 'video_generations' | 'video_seconds' | 'output_images' | 'input_characters';
  priceUsd: number;
  match?: Record<string, string>;
}

/** One model on the price list. Text prices are USD per million tokens. */
export interface AiApiModel {
  id: string;
  name: string;
  /** Who makes it: "Anthropic". */
  provider: string | null;
  /** Its logo, uploaded from the admin dashboard; null shows its initial. */
  logoUrl: string | null;
  /** What Solid charges. */
  inputUsdPerMTok: number;
  outputUsdPerMTok: number;
  /** What Solid charges for cached input; null (or missing, on an older backend) shows none. */
  cachedInputUsdPerMTok?: number | null;
  /** Reference prices per 1M tokens. Venice is the fallback for unlisted models. */
  openRouterInputUsdPerMTok?: number;
  openRouterOutputUsdPerMTok?: number;
  openRouterMinPromptTokens?: number;
  veniceInputUsdPerMTok?: number;
  veniceOutputUsdPerMTok?: number;
  veniceUnitPrice?: AiApiUnitPrice;
  networkPricing?: boolean;
  sellerName?: string;
  serviceKind?: 'video' | 'image' | 'audio' | 'decision';
  unitPrices?: AiApiUnitPrice[];
  capabilities?: AiApiModelCapability[];
  /** The model maker's own list price; null when we don't show a discount. */
  officialInputUsdPerMTok: number | null;
  officialOutputUsdPerMTok: number | null;
  /**
   * Solid charges nothing for it, cache writes included: the backend's own
   * test, the one that sends it upstream under its free-only key. Missing on
   * an older backend, where the prices above decide.
   */
  free?: boolean;
  /**
   * Average output speed over the last ~24h of streamed requests, in tokens a
   * second. Null when too few requests were seen; missing on an older backend.
   */
  tokensPerSecond?: number | null;
  /**
   * Average time to the first token over the same requests, in milliseconds.
   * Null when too few requests were seen; missing on an older backend.
   */
  timeToFirstTokenMs?: number | null;
  /**
   * How many AntSeed sellers served it at the last read, for "Served by 2
   * sellers on AntSeed". Null when unknown; missing on an older backend.
   */
  sellers?: number | null;
}

/**
 * One company on the Models card, as the admin dashboard set it. Matched to
 * the models' provider whatever its case.
 */
export interface AiApiCompany {
  name: string;
  /** Uploaded from the admin dashboard; unset, its first model's logo stands in. */
  logoUrl?: string;
  /** `#D97757`: behind the initials when there is no logo. */
  color?: string;
  /** One or two characters, shown when there is no logo: `Mi`. */
  initials?: string;
}

/** The request savings are priced on, in million tokens. */
export interface AiApiSavingsBasis {
  inputMTok: number;
  outputMTok: number;
}

/** How the Models card groups and orders the models, from the admin dashboard. */
export interface AiApiModelList {
  companies: AiApiCompany[];
  /** Companies first on the Paid tab, in this order; the rest follow, most used first. */
  paidOrder: string[];
  /** The same for the Free tab. */
  freeOrder: string[];
  savingsBasis: AiApiSavingsBasis;
}

/** One tier's AI cashback terms. */
export interface AiApiCashbackTier {
  /** Core, Prime or Ultra. */
  tier: string;
  /** 0.5 is 50%. */
  rate: number;
  /** USD a month. 0 means no cap. */
  monthlyCapUsd: number;
}

export interface AiApiPublicPricing {
  available: boolean;
  models: AiApiModel[];
  baseUrl: string | null;
  cashbackTiers: AiApiCashbackTier[];
  cashbackSettlementDays: number;
  walletMinimumUsd?: number;
  freeRequestsPerDay?: number;
  /** Requests one key can have running at once; missing on an older backend. */
  maxConcurrentRequestsPerKey?: number;
}

export interface AiApiFirstRequest {
  model: string;
  tokens: number;
  billedUsd: number;
}

export interface AiApiOverview {
  walletMinimumUsd?: number;
  freeRequestsPerDay?: number;
  /** Requests one key can have running at once; missing on an older backend. */
  maxConcurrentRequestsPerKey?: number;
  available: boolean;
  /** The user's tier's AI cashback: 0.5 is 50%. */
  cashbackRate: number;
  /** Their tier's monthly AI cashback cap, USD. 0 means no cap. */
  cashbackMonthlyCapUsd: number;
  /** The tier those terms are for: Core, Prime or Ultra. */
  cashbackTier: string;
  /** Every tier's terms, lowest first. Missing on an older backend. */
  cashbackTiers?: AiApiCashbackTier[];
  /** Days each charge's cashback is held before it lands in USD Yield. */
  cashbackSettlementDays: number;
  /** Base URL without `/v1`; null means "use the API host". */
  baseUrl: string | null;
  limitOptionsUsd: number[];
  maxMonthlyLimitUsd: number;
  maxKeys: number;
  /** The models a key can call, most used across all users first. */
  models: AiApiModel[];
  /** How the Models card lays them out. Missing on an older backend. */
  modelList?: AiApiModelList;
  /** The model the setup guide suggests. */
  defaultModel: string | null;
  month: {
    key: string;
    spentUsd: number;
    cashbackUsd: number;
    requests: number;
    resetsAt: string;
    /** This month's tokens across every key. Missing on an older backend. */
    tokens?: AiApiTokenSplit;
  };
  /** One entry per day of the month so far, today last. */
  daily: { day: string; spentUsd: number }[];
  keys: AiApiKey[];
  topModels: {
    model: string;
    name: string;
    tokens: number;
    requests: number;
    spentUsd: number;
  }[];
  account: {
    paused: boolean;
    pausedReason: AiApiPauseReason | null;
    pausedAt: string | null;
  };
  billing: AiApiBilling;
  cashback: { pendingUsd: number; paidUsd: number };
}

export interface CreateAiApiKeyResponse {
  key: AiApiKey;
  /** The full key. Shown once; never stored or sent again. */
  secret: string;
}

/** The 409 body when credits must be bought before the payment method can change. */
export interface AiApiCreditsRequired {
  code: 'credits_required';
  message: string;
}

/** The 409 body when the Wallet mandate has to be signed (again) first. */
export interface AiApiMandateRequired {
  code: 'mandate_required';
  requiredMandateUsd: number;
  periodSeconds: number;
  /** The chain the mandate is signed on: Base. */
  chainId: number;
  moduleAddress: string | null;
  moduleEnabled: boolean;
  message: string;
}

/** What a daily AI API charge carries in its activity metadata. */
/** The metadata of the AI API's Activity row: one UTC day of usage. */
export interface AiApiChargeMetadata {
  /** The UTC day the row covers, `YYYY-MM-DD`. */
  day?: string;
  /** How many charges the day's usage was taken in. */
  chargeCount?: number;
  charges?: {
    chargeId: string;
    amountUsd: string;
    chargedAt: string | null;
    /** Null for a charge credits paid: nothing moved on the chain. */
    transactionHash: string | null;
    /** Missing on rows written before credits existed, which the Wallet paid. */
    paidWith?: 'wallet' | 'credits';
  }[];
  fromDay?: string;
  toDay?: string;
  requests?: number;
  keys?: { name: string; amountUsd: string; requests: number }[];
  cashbackRate?: number | null;
  cashbackUsd?: string | null;
  cashbackStatus?: 'none' | 'pending' | 'paid' | 'failed';
  cashbackPayoutAt?: string | null;
  cashbackPaidAt?: string | null;
  cashbackTxHash?: string | null;
  /** The chain `cashbackTxHash` is on: Base (8453) or Fuse (122). */
  cashbackChainId?: number | null;
  /** Some of the day's cashback went to Your rewards, to claim in the asset picked. */
  cashbackToRewards?: boolean;
}
