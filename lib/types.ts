import { Reward } from '@merkl/api';
import { Address, Hex } from 'viem';

import { EndorsementStatus } from '@/components/BankTransfer/enums';
import { DigitalWalletType } from '@/constants/digital-wallet';
import {
  DEPOSIT_FROM_SAFE_ACCOUNT_MODAL,
  DEPOSIT_MODAL,
  SEND_MODAL,
  STAKE_MODAL,
  SWAP_MODAL,
  UNSTAKE_MODAL,
  WITHDRAW_MODAL,
} from '@/constants/modals';

import type { AssetPath } from './assets';

export interface CountryInfo {
  countryCode: string;
  countryName: string;
  /**
   * Whether the **card** is available here. Virtual account availability is a
   * separate list — ask `resolveCountryAccess('virtual_account')` for it rather
   * than reading this field.
   */
  isAvailable: boolean;
  source?: 'ip' | 'manual';
  /** State / province, when the IP lookup resolved one. */
  state?: string;
  city?: string;
}

/** Products gated on where the user is. */
export type GatedProduct = 'card' | 'virtual_account';

/**
 * Products the "not in your region yet" screen is shown for. The wallet top-up
 * is gated by the backend on the country Wirex verified, not by a country the
 * app picks, so it is not a `GatedProduct`.
 */
export type RegionInterestProduct = GatedProduct | 'wallet_topup';

/** Body of `POST /accounts/v1/region-interest`. */
export interface RegionInterestPayload {
  product: RegionInterestProduct;
  countryCode: string;
  countryName?: string;
  state?: string;
  city?: string;
  detectionSource?: 'ip' | 'manual' | 'kyc';
  source?: string;
}

export interface CardAccessResponse {
  hasAccess: boolean;
  countryCode: string;
}

export interface VaAccessResponse extends CardAccessResponse {
  /**
   * Which provider the user's account comes from. When it is `wirex`,
   * `hasAccess` is false — there is no Rain account to open — and the user
   * belongs on the Wirex bank screen instead. Absent from older servers.
   */
  provider?: 'wirex' | 'rain';
}

export interface CardWaitlistResponse {
  isInWaitlist: boolean;
  email?: string;
  countryCode?: string;
  joinedAt?: Date;
}

/**
 * Where a direct-deposit session's address delivers: savings (`PROTOCOL`), the
 * card (`RAIN_CARD`, which for a Wirex cardholder is their Safe), or the wallet
 * (`WALLET`: the Safe on Base).
 */
export type DirectDepositDestinationType = 'PROTOCOL' | 'RAIN_CARD' | 'WALLET';

export interface DirectDepositSessionResponse {
  sessionId: string;
  walletAddress: string;
  /**
   * The Safe this deposit address delivers to: the account the server authenticated the request
   * as. Absent from backends before the Fuse-to-Base migration.
   */
  safeAddress?: string;
  chainId: number;
  status: 'pending' | 'detected' | 'processing' | 'completed' | 'failed' | 'expired';
  expiresAt: number;
  minDeposit: string;
  maxDeposit: string;
  fee: string;
  detectedAmount?: string;
  transactionHash?: string;
  clientTxId?: string;
}

/** Poll response for a deposit landing on the user's direct deposit address. */
export interface DetectedDirectDepositResponse {
  detected: boolean;
  clientTxId?: string;
  status?: string;
  depositStep?: string;
  amount?: string;
  symbol?: string;
  chainId?: number;
  transactionHash?: string;
  detectedAt?: string;
}

/**
 * What `/deposit/fee-quote` says a deposit would pay, from the same assessment
 * the deposit workflows charge with.
 */
export interface DepositFeeQuote {
  /** Whether the deposit bridge fee is taken on this deposit. */
  applies: boolean;
  /** Why it is or is not (a backend `DepositFeeReason`). */
  reason: string;
  /**
   * The rate, in parts per million (0.03% = 300). 0 when free, and 0 for a
   * tier that pays only the flat fee.
   */
  ratePpm: number;
  /**
   * The flat fee the user's tier pays on top of the rate, in USD. 0 (or absent,
   * from a backend that predates it) when there is none.
   */
  flatFeeUsd?: number;
  /** Chain the deposit is delivered on; deposits sent from it are free. */
  deliveryChainId: number;
}

/** One (chain, token) the deposit pipeline credits, as `/deposit/assets` gives it. */
export interface DepositAsset {
  chainId: number;
  chainName: string;
  symbol: string;
  name?: string;
  /**
   * The contract the pipeline credits on this chain. Detection matches on the
   * address, not the ticker, and some chains carry more than one contract
   * calling itself USDC.
   */
  address: string;
  decimals: number;
  /** Smallest deposit worth sending, in whole token units ("10", "0.004"). */
  minimum: string;
}

export interface DepositAssetsResponse {
  /** The dollar figure every asset's `minimum` is derived from. */
  minimumUsd: number;
  assets: DepositAsset[];
  /**
   * What the deposit screen offers that lands in the Safe as sent (cbBTC, cbZEC,
   * SOL, ...), apart from `assets` because the pipeline credits none of them.
   * Absent from a backend older than these tokens.
   */
  walletAssets?: DepositAsset[];
  /** False when a minimum is a conservative fallback, not a live conversion. */
  pricesResolved: boolean;
}

/**
 * Where a rhino.fi deposit is paid out: the same strings the direct-deposit
 * session takes as `destinationType` (`PROTOCOL` is savings, `RAIN_CARD` the
 * card), plus `WALLET` for the user's Safe, and `AI_API` for the same Safe as
 * USDC on Base only, which is what AI API charges are paid from: whatever is
 * sent for it (USDC, USDT, ETH, BTC) is converted to USDC on the way.
 */
export type RhinoDestinationType = 'WALLET' | 'PROTOCOL' | 'RAIN_CARD' | 'AI_API';

/** The address format a rhino.fi chain uses. Only `EVM` is a 0x address. */
export type RhinoAddressType = 'EVM' | 'TRON' | 'SOL' | 'BTC';

/** What a token sent on a rhino.fi chain turns into at one destination. */
export interface RhinoDepositRoute {
  destinationType: RhinoDestinationType;
  /** What lands: `USDC`, `USDT`, `ETH` or `EURC`. */
  receiveSymbol: string;
  /** 8453 (Base) or 1 (Ethereum). */
  receiveChainId: number;
  /** The savings vault it is deposited into. Set only for `PROTOCOL`. */
  vault?: 'soUSD' | 'soETH' | 'soEURC';
  minimumUsd: number;
  maximumUsd: number;
}

export interface RhinoDepositToken {
  /** The token the user sends: `USDC`, `USDT`, `ETH` or `EURC`. */
  symbol: string;
  /** Its contract on that chain, in the chain's own format (not always 0x). */
  address: string;
  routes: RhinoDepositRoute[];
}

export interface RhinoDepositChain {
  /** rhino.fi's chain id, e.g. `TRON`, `SOLANA`, `OPTIMISM`. */
  chain: string;
  /**
   * The EVM chain id, for EVM chains (ETHEREUM 1, OPTIMISM 10, BASE 8453, …).
   * What matches a rhino.fi chain to a network row the app already lists.
   */
  chainId?: number;
  /** Display name, e.g. `Tron`. */
  name: string;
  addressType: RhinoAddressType;
  tokens: RhinoDepositToken[];
}

/** `GET /deposit/rhino/assets` — the chains rhino.fi accepts deposits on. */
export interface RhinoDepositAssetsResponse {
  /** False when rhino.fi is not configured server-side: nothing rhino is offered. */
  enabled: boolean;
  chains: RhinoDepositChain[];
}

/**
 * Funds in the user's Safe on a network the app does not run on (Plasma), and
 * the recovery that moves them back into Solid. See `safe-recovery` in the
 * backend.
 */
export type SafeRecoveryStatus =
  | 'awaiting_signature'
  | 'submitting'
  | 'submitted'
  | 'succeeded'
  | 'failed'
  | 'expired';

export interface SafeRecovery {
  id: string;
  chainId: number;
  network: string;
  tokenAddress: string;
  symbol: string;
  decimals: number;
  /** Base units. */
  amount: string;
  amountFormatted: string;
  destinationAddress: string;
  status: SafeRecoveryStatus;
  transactionHash?: string;
  explorerUrl?: string;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SafeRecoveryBalance {
  chainId: number;
  network: string;
  safeAddress: string;
  tokenAddress: string;
  symbol: string;
  decimals: number;
  /** Base units. */
  amount: string;
  amountFormatted: string;
  /** A recovery of this token still on its way, if any. */
  recovery?: SafeRecovery;
}

/** `GET /safe-recovery/balances` */
export interface SafeRecoveryBalancesResponse {
  /** False when recoveries are switched off server-side. */
  enabled: boolean;
  items: SafeRecoveryBalance[];
}

/** A Safe transaction as the Safe hashes it; numbers are decimal strings. */
export interface SafeRecoverySafeTx {
  to: string;
  value: string;
  data: string;
  operation: number;
  safeTxGas: string;
  baseGas: string;
  gasPrice: string;
  gasToken: string;
  refundReceiver: string;
  nonce: string;
}

/** `POST /safe-recovery/prepare` — what the user signs. */
export interface SafeRecoveryPrepared {
  id: string;
  chainId: number;
  network: string;
  safeAddress: string;
  tokenAddress: string;
  symbol: string;
  decimals: number;
  amount: string;
  amountFormatted: string;
  /** The user's rhino.fi address on that network, paying their Solid wallet. */
  destinationAddress: string;
  receiveSymbol: string;
  receiveNetwork: string;
  safeTx: SafeRecoverySafeTx;
  safeTxHash: string;
  expiresAt: string;
}

export interface RhinoDepositAddressRequest {
  chain: string;
  tokenSymbol: string;
  destinationType: RhinoDestinationType;
}

/** `POST /deposit/rhino/address` — the user's rhino.fi address for a destination. */
export interface RhinoDepositAddressResponse {
  /** The address to send to. Tron (`T…`) and Solana (base58) are not 0x. */
  depositAddress: string;
  chain: string;
  chainName: string;
  addressType: RhinoAddressType;
  tokenSymbol: string;
  tokenAddress: string;
  destinationType: RhinoDestinationType;
  receiveSymbol: string;
  receiveChainId: number;
  vault?: string;
  minimumUsd: number;
  maximumUsd: number;
}

/**
 * Where a rhino.fi deposit is. `EXECUTED` means the payout has been sent to the
 * Solid destination; `REFUNDED` that a rejected deposit went back to the sender.
 */
export type RhinoDepositStatus =
  | 'DETECTED'
  | 'ACCEPTED'
  | 'DELAYED'
  | 'EXECUTED'
  | 'REJECTED'
  | 'REFUNDED';

export interface RhinoDeposit {
  id: string;
  chain: string;
  depositAddress: string;
  txHash: string;
  tokenSymbol: string;
  amount: string;
  amountUsd?: number;
  status: RhinoDepositStatus;
  /**
   * Why rhino.fi rejected it: `UNDER_MIN`, `OVER_MAX`, `UNSUPPORTED_TOKEN`,
   * `OPERATION_UNAVAILABLE`, `TERMINAL_PROCESSING_ISSUE`, `NO_ROUTE_FOUND`,
   * `SDA_PAUSED` or `SETTLEMENT_REJECTED`.
   */
  rejectReason?: string;
  payoutTxHash?: string;
  /** Set once a rejected deposit has been sent back (`REFUNDED`). */
  refundTxHash?: string;
  destinationType: RhinoDestinationType;
  receiveSymbol: string;
  receiveChainId: number;
  createdAt: string;
  updatedAt: string;
}

/** `GET /deposit/rhino/deposits?since=` */
export interface RhinoDepositsResponse {
  deposits: RhinoDeposit[];
}

export interface CardDepositBonusConfig {
  isEnabled: boolean;
  percentage: number;
  cap: number;
}

export interface LandingPageApyWindows {
  allTime: number;
  sevenDay: number;
  fifteenDay: number;
  thirtyDay: number;
}

/** Response of GET /accounts/v1/app-config/landing-page-apy — admin-managed APY. */
export interface LandingPageApyConfig {
  overrideEnabled: boolean;
  mode: 'simple' | 'advanced';
  apy: number;
  apys: {
    usdc: LandingPageApyWindows;
    fuse: LandingPageApyWindows;
    eth: LandingPageApyWindows;
  };
}

export interface CardWithdrawalDestination {
  chain: string;
  address: string;
  memo?: string;
}

export interface CardWithdrawal {
  amount: string;
  destination: CardWithdrawalDestination;
  clientNote?: string;
}

export interface CardWithdrawalResponse {
  id: string;
  amount: string;
  currency: string;
  destination: CardWithdrawalDestination & {
    tx_hash?: string;
    gas_fee?: { amount: string; currency: string };
  };
  status?: string;
  created_at?: string;
  updated_at?: string;
  client_note?: string;
  type?: 'top_up_balance_withdrawal' | 'fee';
}

export interface WithdrawFromCardToSavingsResponse {
  withdrawalId: string;
  status: 'pending';
  amount: string;
}

/** Rain: request withdrawal signature data. amount = token smallest units (e.g. USDC 6 decimals). */
export interface WithdrawCollateralRequest {
  amount: string;
  recipientAddress: string;
  adminAddress: string;
  chainId?: number;
  tokenAddress?: string;
}

/** Rain withdrawal signature data returned by backend for frontend to execute the on-chain tx. */
export interface WithdrawCollateralSignatureResponse {
  collateralProxy: string;
  assetAddress: string;
  amount: string;
  recipient: string;
  expiresAt: number;
  executorPublisherSalt: string;
  executorPublisherSig: string;
  coordinatorAddress: string;
  chainId: number;
}

export interface HoldingFundsPointsMultiplierConfig {
  holdingFundsPointsMultiplier: number;
}

export enum Status {
  IDLE = 'idle',
  PENDING = 'pending',
  SUCCESS = 'success',
  ERROR = 'error',
}

export enum InviteCodeStatus {
  CHECKING = 'checking',
  VALID = 'valid',
  INVALID = 'invalid',
  NONE = 'none',
}

// from @safe-global/protocol-kit as the package
// is throwing static class blocks error
export type PasskeyCoordinates = {
  x: string;
  y: string;
};

export type PasskeyArgType = {
  rawId: string;
  coordinates: PasskeyCoordinates;
  credentialId: string;
};

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface User {
  username: string;
  safeAddress: Address;
  walletAddress?: string;
  hasPasskey?: boolean;
  selected: boolean;
  signWith: string;
  suborgId: string;
  userId: string;
  /** Account signup date from the existing authentication response. */
  createdAt?: string;
  referralCode?: string;
  isDeposited?: boolean;
  tokens?: AuthTokens;
  email?: string;
  turnkeyUserId?: string;
  leaderboardPosition?: number;
  points?: number;
  credentialId?: string;
  /**
   * Every WebAuthn credential Turnkey holds for this account. Recovery *adds* a
   * passkey rather than replacing the lost one, so a single value cannot
   * describe the account — these feed `allowCredentials` on every passkey
   * prompt, and pinning to one credential the authenticator no longer holds
   * breaks every in-app action while login (unfiltered) keeps working.
   */
  credentialIds?: string[];
  externalWalletAddress?: string;
}

export type BlockscoutTransaction = {
  to: {
    hash: Address;
    name: string;
  };
  token: {
    address: Address;
    symbol: string;
    icon_url: string;
  };
  total: {
    decimals: string;
    value: string;
  };
  transaction_hash: string;
  timestamp: string;
  type: string;
};

export interface BlockscoutTransactions {
  items: BlockscoutTransaction[];
}

export type Token = {
  name: string;
  address: Address;
  symbol: string;
  decimals: number;
  imageId: string;
  isComingSoon?: boolean;
};

export type TokenWithBalance = Token & {
  balance: number;
  balanceUSD: number;
};

export type TokenMap = {
  [key in number]: Token[];
};

export type TokenPriceUsd = {
  data: {
    symbol: string;
    prices: {
      currency: string;
      value: string;
      lastUpdatedAt: string;
    }[];
  }[];
};

/** Alchemy Prices API `tokens/by-address` response. */
export type TokenPriceByAddress = {
  data: {
    network: string;
    address: string;
    prices: {
      currency: string;
      value: string;
      lastUpdatedAt: string;
    }[];
    error?: string | null;
  }[];
};

export enum RainConsumerType {
  US = 'us',
  INTERNATIONAL = 'international',
}

export type KycLinkAgreements = {
  agreedToEsign: boolean;
  agreedToTerms: boolean;
  agreedToAccountOpeningPrivacy?: boolean;
  agreedToCertify: boolean;
  agreedToNoSolicitation: boolean;
};

export type KycLink = {
  kycLinkId: string;
  link: string;
  tosLink: string;
};

export type KycRejectionReason = { reason: string };

export type KycLinkFromBridgeResponse = {
  id: string;
  full_name: string;
  email: string;
  type: string;
  kyc_link: string;
  tos_link: string;
  kyc_status: string;
  rejection_reasons: KycRejectionReason[];
  tos_status: string;
  customer_id: string;
};

export type KycLinkForExistingCustomer = {
  url: string;
};

export type BridgeCustomerResponse = {
  bridgeCustomerId: string;
  kycStatus: KycStatus;
  tosStatus: TermsOfServiceStatus;
  kycLinkId: string;
};

export type BridgeRejectionReason = {
  developer_reason: string;
  reason: string;
  created_at: string;
};

export interface CustomerFromBridgeResponse {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  status: string;
  type: string;
  has_accepted_terms_of_service: boolean;
  rejection_reasons: BridgeRejectionReason[];
  requirements_due: string[];
  future_requirements_due: string[];
  endorsements: BridgeCustomerEndorsement[];
}

// Issue can be a string like "endorsement_not_available_in_customers_region"
// or an object like { id_front_photo: "id_expired" }
export type BridgeEndorsementIssue = string | Record<string, string>;

export type BridgeEndorsementRequirements = {
  complete: string[];
  pending: string[];
  missing: Record<string, unknown>;
  issues: BridgeEndorsementIssue[];
};

export type BridgeCustomerEndorsement = {
  name: string;
  status: EndorsementStatus;
  additional_requirements?: string[];
  requirements?: BridgeEndorsementRequirements;
};

export enum KycStatus {
  NOT_STARTED = 'not_started',
  INCOMPLETE = 'incomplete',
  AWAITING_QUESTIONNAIRE = 'awaiting_questionnaire',
  AWAITING_UBO = 'awaiting_ubo',
  UNDER_REVIEW = 'under_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  PAUSED = 'paused',
  OFFBOARDED = 'offboarded',
}

export enum TermsOfServiceStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
}

export enum CardStatus {
  ACTIVE = 'active',
  PENDING = 'pending',
  INACTIVE = 'inactive',
  FROZEN = 'frozen',
}

enum FreezeReason {
  LOST_OR_STOLEN = 'lost_or_stolen',
  SUSPICIOUS_ACTIVITY = 'suspicious_activity',
  PLANNED_INACTIVITY = 'planned_inactivity',
  SUSPECTED_FRAUD = 'suspected_fraud',
  OTHER = 'other',
}

export enum FreezeInitiator {
  BRIDGE = 'bridge',
  DEVELOPER = 'developer',
  CUSTOMER = 'customer',
}

interface CardDetails {
  last_4: string;
  expiry: string;
  bin: string;
}

interface Balance {
  amount: string;
  currency: string;
}

interface Balances {
  available: Balance;
  hold: Balance;
  /**
   * `available` in the card's own currency, at Wirex's latest quote for it — what
   * the till will accept. Wirex cards only, and only when the card is billed in
   * something other than dollars and the quote is under a day old.
   */
  available_in_card_currency?: CardCurrencyAmount;
  /**
   * `available` in euros at the price the card spends EURC at, with that rate. Wirex cards only;
   * what a euro main currency shows. Absent when the backend could not read the EURC price.
   */
  available_in_eur?: CardEurAmount;
  /**
   * What each network can put toward one payment, once the cardholder spends from more than one.
   * `available` is the largest of these, never their sum: one payment is paid from one network.
   */
  available_by_network?: CardSpendByNetwork[];
  /** Set when the balance is split across networks enough to tell the cardholder. */
  split_across_networks?: CardSplitAcrossNetworks;
}

/** One network's share of a Wirex card's balance: what it can put toward one payment. */
export interface CardSpendByNetwork {
  chain_id: number;
  /** "Fuse", "Base". */
  network: string;
  /** Decimal USD string: "9.17". */
  amount: string;
  currency: 'usd';
}

/**
 * A Wirex card balance split across networks (the backend decides when, from the admin
 * dashboard's split notice settings). One payment is paid from one network, so `stranded` is
 * money the cardholder holds that is not in Available to spend.
 */
export interface CardSplitAcrossNetworks {
  stranded: { amount: string; currency: 'usd' };
  /** The network Available to spend is paid from. */
  largest_network: string;
  /** The networks holding the rest, largest first. */
  other_networks: { network: string; amount: string; currency: 'usd' }[];
}

/**
 * The currency a Wirex cardholder picked as their main one: the currency their balances show in
 * and that a purchase in a third currency is paid from first. Euro and dollar shops ignore it.
 */
export type MainCurrency = 'USD' | 'EUR';

/** A Wirex card's spendable figure in euros, at the EURC price. */
export interface CardEurAmount {
  /** Decimal string, rounded down to the cent: "211.45". */
  amount: string;
  currency: 'eur';
  /** USD per euro — the price the card spends EURC at, no card spread. */
  usd_per_eur: number;
}

/** A Wirex card's spendable figure in the currency it is billed in. */
export interface CardCurrencyAmount {
  /** Decimal string, rounded down to the cent: "983.47". */
  amount: string;
  /** ISO 4217, upper case: "EUR". */
  currency: string;
  /** USD per one unit of `currency` — Wirex's quote, its spread included. */
  rate: number;
  /** When that quote was taken, ISO 8601. */
  rate_at: string;
}

/** `GET /wirex/spendable`: the card-details `balances` figures, cheap enough to poll. */
export interface CardSpendableResponse {
  available: { amount: string; currency: 'usd' };
  available_in_card_currency?: CardCurrencyAmount;
  available_in_eur?: CardEurAmount;
  available_by_network?: CardSpendByNetwork[];
  split_across_networks?: CardSplitAcrossNetworks;
  main_currency?: MainCurrency;
}

/**
 * A Wirex cardholder's spend order: every asset key ranked, and the ones the card never uses.
 * Keys are `SpendAssetKey` (lib/utils/spendOrder) but typed as strings, since a newer backend may
 * send one this build does not know.
 */
export interface CardSpendOrder {
  spendOrder?: string[];
  spendExcluded?: string[];
  spendOrderCustomized?: boolean;
  /**
   * Whether this cardholder is offered "Edit order" (the backend's internal-team cohort, tag
   * "Spend & collateral order"). Absent reads as no: the button stays hidden.
   */
  canEdit?: boolean;
}

/** One asset's share of a previewed purchase. */
export interface CardSpendOrderPreviewLine {
  /** A spend asset key ("USDC", "USD_YIELD"). */
  asset: string;
  amount_usd: string;
  /** Set on EURC and EUR_YIELD lines: the same share in euros. */
  amount_eur?: string;
}

/**
 * GET /accounts/v1/wirex/spend-order/preview — how a purchase would be paid, from the same
 * selection the sweep runs.
 */
export interface CardSpendOrderPreviewResponse {
  currency: string;
  amount: string;
  amount_usd: string;
  chain_id: number;
  covered: boolean;
  /** Paid 1:1 from EURC: a euro shop that EURC alone covers. */
  one_to_one: boolean;
  shortfall_usd: string;
  /**
   * Card bonus that would pay first, in USD; `lines` are then the Safe's share of the rest. Absent
   * when there is none.
   */
  card_credit_usd?: string;
  lines: CardSpendOrderPreviewLine[];
}

/**
 * GET/POST /accounts/v1/wirex/collateral-order — the order a Wirex card locks collateral in when
 * it borrows. Keys are `CollateralAssetKey` (lib/utils/collateralOrder) but typed as strings, since
 * a newer backend may send one this build does not know. Optional for the same reason: an older
 * backend answers without them.
 */
export interface CardCollateralOrder {
  /** Every collateral key, ranked; the default when the cardholder never saved one. */
  collateralOrder?: string[];
  collateralOrderCustomized?: boolean;
  defaultCollateralOrder?: string[];
  /** Whether this cardholder is offered "Edit order"; absent reads as no. */
  canEdit?: boolean;
}

/** One collateral a previewed purchase would newly lock. */
export interface CardCollateralOrderPreviewLine {
  /** A collateral asset key ("USD_YIELD", "BTC"). */
  asset: string;
  /** The token locked ("soUSD", "cbBTC"). */
  symbol: string;
  locked_usd: string;
  /** In token units, as a decimal string. */
  locked_amount: string;
}

/**
 * GET /accounts/v1/wirex/collateral-order/preview — what a purchase would lock, simulated by the
 * backend from the contract's own greedy lock math.
 */
export interface CardCollateralOrderPreviewResponse {
  currency: string;
  amount: string;
  amount_usd: string;
  chain_id: number;
  /** False when the credit line can't take the purchase. */
  covered: boolean;
  shortfall_usd: string;
  /**
   * Card bonus that would pay first, in USD; the lock is for the rest. Absent when there is none.
   */
  card_credit_usd?: string;
  /**
   * Only non-zero locks, in lock order. Already-escrowed collateral is not listed. When `covered`
   * is false these are what the order would draw before running out: the purchase would decline
   * and lock nothing.
   */
  lines: CardCollateralOrderPreviewLine[];
}

interface CryptoAccount {
  type: string;
  address: string;
}

interface FundingInstructions {
  currency: string;
  chain: string;
  address: string;
  memo: string;
}

interface AdditionalFundingInstructions {
  currency: string;
  chain: string;
  address: string;
}

interface Freeze {
  initiator: FreezeInitiator;
  card_account_id: string;
  reason: FreezeReason;
  reason_detail?: string;
  starting_at?: string;
  ending_at?: string;
  created_at: string;
}

export interface CardHolderName {
  first_name: string;
  last_name: string;
}

export interface CardResponse {
  id: string;
  client_reference_id: string;
  customer_id: string;
  card_image_url: string;
  status: CardStatus;
  status_reason: string;
  card_details: CardDetails;
  cardholder_name: CardHolderName;
  balances: Balances;
  freezes: Freeze[];
  crypto_account: CryptoAccount;
  funding_instructions: FundingInstructions;
  additional_funding_instructions?: AdditionalFundingInstructions[];
}

/**
 * The currency a cashback row is earned, capped and paid in: dollars (soUSD on Fuse) or, for a
 * Wirex cardholder whose main currency is EUR, euros (soEUR on Base). The API reports totals
 * separately for each currency.
 */
export type CashbackCurrency = 'USD' | 'EUR';

/** Card details' euro cashback figures, all in EUR. Euro rows only. */
export interface CashbackEurData {
  monthlySoEurAmount: number;
  monthlyEurValue: number;
  monthlyPendingEurValue: number;
  totalSoEurAmount: number;
  totalEurValue: number;
}

export interface CashbackData {
  /** The USD figures below count USD rows only; euro rows are in {@link eur}. */
  monthlySoUsdAmount: number;
  monthlyUsdValue: number;
  /**
   * Cashback earned this month that is still escrowed, projected in USD.
   * Absent on backends that predate the pending projection.
   */
  monthlyPendingUsdValue?: number;
  totalSoUsdAmount: number;
  totalUsdValue: number;
  percentage: number;
  /** The cardholder's cashback currency. Absent on older backends, which is USD. */
  currency?: CashbackCurrency;
  /** Present when the cardholder has euro cashback or `currency` is EUR. */
  eur?: CashbackEurData;
}

/** Card issuance provider; backend may add to details/status */
export enum CardProvider {
  BRIDGE = 'bridge',
  RAIN = 'rain',
  WIREX = 'wirex',
}

/**
 * Identity-verification provider. Didit backs the Rain flow; Sumsub backs the
 * Wirex (EU/EEA) flow. Chosen by jurisdiction at the /card/activate KYC step.
 */
export enum KycProvider {
  DIDIT = 'didit',
  SUMSUB = 'sumsub',
}

/** Card deposit activity metadata processing status */
export enum CardDepositProcessingStatus {
  SENDING = 'sending',
  AWAITING_BRIDGE = 'awaiting_bridge',
  AWAITING_RAIN = 'awaiting_rain',
}

export interface CardDetailsResponseDto extends CardResponse {
  cashback: CashbackData;
  /** Set by backend when available */
  provider?: CardProvider;
  /**
   * ISO 3166-1 alpha-2 of the address the card was issued against, read from the
   * provider's consumer record. Distinct from `CardStatusResponse.country`, which is
   * the user's KYC residence.
   */
  issuing_country?: string;
  /** Wirex cards only: the cardholder's main currency. Absent reads as dollars. */
  main_currency?: MainCurrency;
}

/**
 * A single warning entry surfaced for a user's KYC. Mirrors Didit's per-block warning shape:
 * `risk` is the tag (DOCUMENT_EXPIRED, DATE_OF_BIRTH_NOT_DETECTED, ...) — same key space as
 * DIDIT_WARNING_DESCRIPTIONS overrides; `short_description` / `long_description` are Didit's
 * pre-formatted user-facing copy. Backend also synthesises one of these (with
 * `risk: 'CARD_ACTIVATION_FAILED'`) when Rain rejects the forwarded application.
 */
export interface KycWarning {
  risk: string;
  log_type?: string;
  short_description?: string;
  long_description?: string;
  feature?: string;
  node_id?: string;
}

/**
 * Why the last card activation attempt did not produce a card.
 *
 * `activationBlockedReason` only ever arrived alongside the sticky
 * `activationBlocked` flag, so the failures that do NOT set it — an unsupported
 * document country, a name the issuer could not read, an issuer-side decline —
 * reached this client as nothing at all, and the card screen fell back to
 * "There was an issue activating your card. Please contact support."
 */
export interface CardActivationFailure {
  /** Server-side `CardActivationBlockCode`. Branch on this, not on prose. */
  code: string;
  /** One-line headline, already written for the user. */
  reason: string;
  /** What happened and what to do about it. */
  detail?: string;
  /** False when retrying is genuinely worth a try; true when it cannot help. */
  terminal: boolean;
  occurredAt?: string | null;
  /**
   * When the server reopens card activation by itself, for a card name error
   * the issuer's card system raised. Missing when nothing will reopen it, and
   * from servers that predate it.
   */
  retryAt?: string | null;
}

/**
 * Rain sunset: the card a user holds is closing, and — where the new card
 * partner serves them — they can get their new Solid card now. Present on
 * `/cards/status` only for a user this affects, and gone once they have moved.
 *
 * Copy rule from the design: the app never names Rain. It is "your card" and
 * "your new Solid card"; the new partner (Wirex) is named once, on the new-card
 * screen, to explain the new identity check.
 */
export interface RainSunsetStatus {
  /** They still hold the closing card (active, frozen or pending). */
  hasRainCard: boolean;
  /**
   * Their card was closed for good by the sunset (they never got the new
   * card). The top-level status reads `inactive`; this says why, so the app
   * shows "your card was closed" — with the way to a new card and to any money
   * left on it — instead of a card that no longer works.
   */
  cardClosed?: boolean;
  /** When that card was closed (ISO). */
  cardClosedAt?: string;
  /** Show the closing notice on Home and the card screen. */
  notice: boolean;
  /** The day the closing cards stop working (YYYY-MM-DD), or null if not announced. */
  closesAt: string | null;
  /** They can get the new card now. */
  newCardAvailable: boolean;
  /**
   * Their new-card application once started, shaped like a card status so the
   * Wirex onboarding screens read it unchanged. The top-level status keeps
   * describing the closing card until the new one exists.
   */
  migration?: CardStatusResponse;
  /** The most balance (USD) the new card is issued over; withdraw anything above it first. */
  maxLeftoverUsd: number;
}

/**
 * Wirex's KYC questionnaire, for a Wirex cardholder who has to answer it.
 * Present on `/cards/status` only while it asks something of the user:
 * `required` (not answered) or `processing` (answered, on its way to Wirex).
 * Gone once Wirex has the answers, or when the rollout does not cover them.
 */
export interface WirexQuestionnaireStatus {
  questionnaireId: string;
  state: 'required' | 'processing';
  /** The last day to answer (YYYY-MM-DD), or null when none is set. */
  deadline: string | null;
  /** The notice's copy, deadline already filled in. */
  title: string;
  body: string;
  /** The notice may be closed for the session. */
  dismissible: boolean;
}

export interface WirexQuestionnaireCondition {
  sectionId: string;
  itemId: string;
  operator: 'equals' | 'notEquals';
  value: string;
}

export type WirexQuestionnaireItemType =
  | 'select'
  | 'selectDropdown'
  | 'multiSelect'
  | 'text'
  | 'textArea';

export interface WirexQuestionnaireItem {
  id: string;
  title: string;
  description: string;
  placeholder: string;
  type: WirexQuestionnaireItemType;
  required: boolean;
  condition: WirexQuestionnaireCondition | null;
  options: { value: string; title: string }[];
}

export interface WirexQuestionnaireSection {
  id: string;
  title: string;
  description: string;
  condition: WirexQuestionnaireCondition | null;
  items: WirexQuestionnaireItem[];
}

export interface WirexQuestionnaireDefinition {
  id: string;
  title: string;
  sections: WirexQuestionnaireSection[];
}

/** Answers by section id, then item id: always a list, one entry for a single choice. */
export type WirexQuestionnaireAnswers = Record<string, Record<string, string[]>>;

/** `GET /cards/wirex-questionnaire`. */
export interface WirexQuestionnaireForUser {
  questionnaire: WirexQuestionnaireDefinition;
  state: 'required' | 'processing' | 'submitted';
  deadline: string | null;
  title: string;
  body: string;
  dismissible: boolean;
  /** The longest a typed answer may be. */
  textMaxLength: number;
}

/** One answer the server refused, by question. */
export interface WirexQuestionnaireAnswerError {
  sectionId: string;
  itemId: string;
  message: string;
}

export interface CardStatusResponse {
  /** Rain sunset — see {@link RainSunsetStatus}. */
  rainSunset?: RainSunsetStatus;
  /** Wirex's KYC questionnaire — see {@link WirexQuestionnaireStatus}. */
  wirexQuestionnaire?: WirexQuestionnaireStatus;
  status?: CardStatus;
  activationBlocked?: boolean;
  activationBlockedReason?: string;
  activationFailedAt?: string;
  /**
   * The last activation failure, classified. Present whether or not
   * `activationBlocked` is set — see {@link CardActivationFailure}.
   */
  activationFailure?: CardActivationFailure;
  /** Set by backend when available; used to branch Bridge vs Rain flows */
  provider?: CardProvider;
  /**
   * The card is permanently closed and the cardholder can order a new one
   * themselves (`POST /cards`). Set only for a closed Wirex card — a closed
   * Rain card is replaced by support. See `canReplaceClosedCard`.
   */
  canRequestNewCard?: boolean;
  /**
   * Why a closed card was closed, when Solid closed it: `dormant` for a Wirex
   * card closed for going unused (an admin's dormant card run). Only with
   * `canRequestNewCard`; absent for a card closed any other way.
   */
  closedReason?: 'dormant';
  /** When it was closed (ISO), with `closedReason`. */
  closedAt?: string | null;
  /** The line to show the cardholder about it, as the dashboard words it. */
  closedMessage?: string;
  /** Internal KYC status (covers Didit rejection before Rain is reached) */
  kycStatus?: KycStatus;
  /** Warning entries from Didit verification (e.g. DOCUMENT_EXPIRED) and Rain forward failures. */
  kycWarnings?: KycWarning[];
  /**
   * Wirex/Sumsub only: `RETRY` when Sumsub asked for a resubmission, `FINAL` for a terminal
   * decline. `kycStatus: incomplete` alone cannot say which screen to show — a failed hand-off to
   * Wirex writes the same status, and that is not a document the applicant can fix.
   */
  kycRejectType?: 'RETRY' | 'FINAL' | string;
  /**
   * Wirex/Sumsub only: Sumsub's review status (`init`, `pending`, `completed`, …). Present once
   * the applicant has opened the identity check, so it tells "opened it and left" from "never
   * started" on any device.
   */
  kycReviewStatus?: string;
  /** Rain KYC: application status from Rain */
  rainApplicationStatus?: RainApplicationStatus;
  /**
   * True once a provider (Rain) consumer exists for this user. Creating a new
   * Didit/Sumsub session in that state is refused with 409 KYC_ALREADY_EXISTS,
   * so never offer a "start KYC" action when this is set — a resubmission has
   * to go through `applicationExternalVerificationLink` instead.
   */
  kycApplicationEstablished?: boolean;
  /**
   * Whether a RAIN consumer exists, as opposed to any card customer at all.
   *
   * The virtual-account flow's version of {@link kycApplicationEstablished}:
   * that one reads the primary card-customer row, which for a Wirex cardholder
   * is their Wirex card, so it reports an "application" for someone with no
   * Rain anything. This asks the Rain row — the same one the server checks
   * before opening a `va` verification session.
   */
  rainKycApplicationEstablished?: boolean;
  /** Rain: link for needsVerification redirect */
  applicationExternalVerificationLink?: { url: string; params: Record<string, string> };
  /**
   * The Rain row's application state, always, however the two fields above
   * were resolved.
   *
   * Those come from the primary card-customer row, and for a Wirex cardholder
   * that is their Wirex card — a row with no Rain fields on it. So a Wirex
   * cardholder opening a Rain virtual account reported no Rain application and
   * no verification link, and the pending page, which renders its "continue
   * verification" CTA off exactly those, left them on the passive screen with
   * nothing to press.
   *
   * Separate from the flat fields because `useCardSteps` reads their presence
   * as "this user is a Rain cardholder" — filling them in for a Wirex
   * cardholder would send their card journey to Didit instead of Sumsub.
   */
  rainApplication?: {
    status?: RainApplicationStatus | string;
    externalVerificationLink?: { url: string; params: Record<string, string> };
    /**
     * The Rain row's own KYC status. For a Wirex cardholder the flat
     * `kycStatus` is their Wirex card's, so a Didit decline on their
     * virtual-account verification is only visible here.
     */
    kycStatus?: KycStatus | string;
    /** Didit approved, but the hand-off to Rain is held on the savings deposit. */
    forwardPendingDeposit?: boolean;
    /**
     * Didit approved, but Rain can never accept the answers (a US SSN that is
     * not 9 digits), so the applicant has to verify again — the server allows a
     * new Didit session for exactly this.
     */
    resubmitVerification?: boolean;
  };
  /**
   * User's KYC residence country (ISO 3166-1 alpha-2, e.g. "BD"). Taken from the
   * Didit decision, which runs proof of address, so it is evidenced rather than
   * an IP guess.
   */
  country?: string;
  /**
   * Total Rain collateral the user has deposited to their card, in cents. The
   * deposit step completes from the savings (soUSD) balance instead; this
   * remains as a backward-compatible fallback so users who funded a card under
   * the old flow still count as having met the deposit.
   */
  cardCollateralDeposited?: number;
  /**
   * Whether this applicant has to deposit before their card application is
   * paid for. True for every Rain applicant, in every jurisdiction Rain serves;
   * false for Wirex and the deprecated bridge.xyz card. Server-authoritative —
   * a client that decides for itself is a client a VPN can talk out of it.
   */
  depositRequired?: boolean;
  /** The savings (soUSD) minimum the deposit step asks for, in USD. */
  minimumDepositUsd?: number;
  /**
   * Identity verification passed, but the application has NOT been sent to the
   * issuer because the applicant is no longer holding the minimum — typically
   * they deposited to clear the first step and then moved the funds straight
   * out. Renders the "deposit and hold" step, which submits the application via
   * `resumeRainKycForward` once the money is back.
   */
  rainForwardPendingDeposit?: boolean;
}

/** Outcome of {@link resumeRainKycForward}. */
export interface ResumeRainForwardResponse {
  status: 'forwarded' | 'already_forwarded' | 'deposit_required' | 'not_ready' | 'failed';
  reason?: string;
  /** The soUSD position the server read, in USD. Present on `deposit_required`. */
  balanceUsd?: number;
  minimumUsd: number;
  providerCustomerId?: string;
  kycStatus?: KycStatus;
  rainApplicationStatus?: string;
}

export interface SubmitPersonaKycRequest {
  personaInquiryId: string;
}

export interface SubmitPersonaKycResponse {
  consumerId: string;
  kycStatus: KycStatus;
}

// --- Rain KYC (in-house API) ---
export interface RainKycAddress {
  street: string;
  city: string;
  region: string;
  postalCode: string;
  country: string;
}

/** Rain KYC application states (consumer program) */
export enum RainApplicationStatus {
  APPROVED = 'approved',
  PENDING = 'pending',
  MANUAL_REVIEW = 'manualReview',
  DENIED = 'denied',
  LOCKED = 'locked',
  CANCELED = 'canceled',
  NEEDS_VERIFICATION = 'needsVerification',
  NEEDS_INFORMATION = 'needsInformation',
  NOT_STARTED = 'notStarted',
}

export interface RainKycSubmitResponse {
  applicationStatus: RainApplicationStatus;
  rainUserId?: string;
  applicationExternalVerificationLink?: {
    url: string;
    params: { userId: string; [key: string]: string };
  };
}

export interface RainKycStatusResponse {
  applicationStatus: RainApplicationStatus;
  applicationExternalVerificationLink?: {
    url: string;
    params: { userId: string; [key: string]: string };
  };
}

/** Document type for Rain KYC upload */
export type RainDocumentType = 'idCard' | 'passport' | 'drivers' | 'residencePermit' | 'selfie';

// --- Didit identity verification ---

/** Response from POST /accounts/v1/didit/session. Backend may return Didit's raw `url` or our `verification_url`. */
export interface DiditSessionResponse {
  session_id: string;
  session_token: string;
  /** Preferred; if missing, use `url` (Didit API shape). */
  verification_url?: string;
  /** Didit API returns this; use when verification_url is absent. */
  url?: string;
  status: string;
}

/** Response from GET /accounts/v1/didit/status. */
export interface DiditVerificationStatusResponse {
  status: string;
  kycStatus: KycStatus;
  sessionId?: string;
}

/**
 * Which product a Sumsub session belongs to. 'card' is the Wirex card flow;
 * 'onramp' is buy-crypto (TransFi). The backend uses this to decide what it
 * records on the card customer — the SDK experience is identical.
 */
/**
 * Which product asked for a Sumsub session. Mirrors the backend enum.
 *
 * `virtual_account` is gated on Wirex's BANK availability rather than the card
 * list and is not silenced by the card switch — routing is per feature, so a
 * user can be a Wirex bank customer in a country whose card goes to Rain.
 */
export type SumsubSessionFlow = 'card' | 'onramp' | 'virtual_account';

/** Response from POST /accounts/v1/sumsub/session. Access token for the WebSDK. */
export interface SumsubSessionResponse {
  /** WebSDK access token passed to snsWebSdk.init(). */
  token: string;
  /** externalUserId bound to the token (our internal userId). */
  userId: string;
  /** Verification level the token was minted for. */
  levelName: string;
  /** Which product the session was created for. */
  flow?: SumsubSessionFlow;
}

/** Response from GET /accounts/v1/sumsub/status. */
export interface SumsubVerificationStatusResponse {
  /** GREEN | RED (Sumsub review answer), if reviewed. */
  reviewAnswer?: string;
  /** Sumsub review status (init | pending | completed | onHold …). */
  reviewStatus?: string;
  /** Canonical backend KYC status (reflects Sumsub + Wirex). */
  kycStatus?: KycStatus;
  applicantId?: string;
}

/** Response from GET /accounts/v1/sumsub/provider-routing. */
export interface ProviderRoutingResponse {
  countryCode: string | null;
  cardProvider: CardProvider;
  kycProvider: KycProvider;
}

// --- Rain balance (cents) ---
export interface CardBalanceResponseDto {
  creditLimit?: number;
  pendingCharges?: number;
  postedCharges?: number;
  balanceDue?: number;
  spendingPower?: number;
}

export interface WalletEligibilityResponse {
  eligible: boolean;
  alreadyInAppleWallet?: boolean;
  alreadyInGoogleWallet?: boolean;
  reason?: string;
}

export interface ProvisioningSessionRequest {
  wallet?: DigitalWalletType;
}

export interface ProvisioningSessionResponse {
  sessionId: string;
  expiresAt: string;
}

export interface MppCredentialsResponse {
  cardId: string;
  cardSecret: string;
}

export interface WebProvisioningTokenResponse {
  token?: string;
  [key: string]: unknown;
}

export interface ExtensionCardEntry {
  cardId: string;
  cardSecret: string;
  cardholderName: string;
  lastFour: string;
  artUrl?: string;
}

export interface ExtensionCardsResponse {
  cards: ExtensionCardEntry[];
}

// --- Rain card secrets (reveal PAN/CVC) ---
export interface CardSecretsEncryptedField {
  iv: string;
  data: string;
}

export interface CardSecretsResponseDto {
  encryptedPan: CardSecretsEncryptedField;
  encryptedCvc: CardSecretsEncryptedField;
}

// --- Rain card PIN ---
export interface CardPinResponseDto {
  encryptedPin: CardSecretsEncryptedField;
}

// --- Wirex card reveal ---
/**
 * A short-lived, user-scoped Wirex session minted by our backend so this client
 * can read its own card's PAN/CVV directly from Wirex.
 *
 * Wirex requires sensitive card data to be fetched client-side unless the
 * proxying backend is PCI DSS compliant, so the card number travels from Wirex
 * straight to the device and never through our servers. `accessToken` is a
 * secret: keep it in memory for the duration of the reveal and never persist it.
 */
export interface WirexRevealSessionResponse {
  accessToken: string;
  expiresAt?: number;
  /** Wirex API origin, supplied by the backend so envs can move without a release. */
  apiBaseUrl: string;
  chainId: string;
  cardId: string;
  /** The EOA that must sign the confirmation message. */
  walletAddress: string;
  /** Action the signature is scoped to (`GetCardDetails`). */
  actionType: string;
  /** Message to sign, containing a `{nonce}` placeholder to substitute. */
  messageTemplate: string;
}

// --- Wirex 3D Secure ---
/**
 * A 3D Secure challenge waiting on the cardholder.
 *
 * When a merchant asks for 3DS, Wirex holds the transaction until it is approved
 * or declined — the user is standing at the terminal while it waits. `amount` is
 * a decimal string in `currency`'s major units ("127.15"): it comes off the wire
 * that way and is only ever formatted for display, never used in arithmetic.
 */
export interface WirexThreeDsRequest {
  /** Issuer transaction id — what the approve/decline calls are keyed on. */
  transactionId: string;
  cardId: string;
  cardLast4: string;
  amount: string;
  /** ISO 4217. */
  currency: string;
  merchantName: string;
}

export interface WirexThreeDsRequestsResponse {
  requests: WirexThreeDsRequest[];
  /**
   * The exact message the wallet must sign to approve, with `{nonce}` to be
   * replaced by the unix-seconds timestamp at signing time. From the backend so
   * the wording cannot drift from what Wirex verifies.
   */
  messageTemplate: string;
}

export enum WirexThreeDsDecisionOutcome {
  APPROVED = 'approved',
  DECLINED = 'declined',
  /**
   * The challenge is gone — it timed out at the terminal, or was already
   * decided. Not an error: the screen says so and refreshes.
   */
  EXPIRED = 'expired',
}

export interface WirexThreeDsDecisionResponse {
  transactionId: string;
  outcome: WirexThreeDsDecisionOutcome;
}

/**
 * A Wirex cardholder's `SolidCashModule` registration, as the backend reads it.
 *
 * A Wirex card is not prefunded like a Rain card. Wirex pays the merchant from its own
 * Master Account and our backend reimburses itself by debiting the user's Safe on each
 * settlement — so there is no card balance to top up, and the user's savings balance
 * *is* their card balance. What they grant instead is standing permission to take it,
 * bounded by the on-chain caps this describes.
 *
 * The chain is the source of truth — `SolidCashModule.isRegistered` and the Safe's own
 * module list decide whether spending works, not this record. The backend stores it so
 * the app, the sweep engine and support all see the same answer without each doing its
 * own multicall, and so a registration can be reconciled after the fact.
 *
 * Limits are decimal USD strings rather than numbers: they are 6-decimal on-chain
 * values and float rounding on a spending cap is not worth the convenience.
 */
/**
 * Whether the app may offer the spend-mode picker and the borrow position to this user.
 *
 * Server-decided, because the first cohort is a Mongo collection (`wirexTeamMembers`) that
 * has to be editable without a release — adding the next tester must not mean shipping a
 * build. It is a visibility gate and nothing more: the mode is changed by a `setMode`
 * UserOperation the Safe signs for itself, so this decides what the app offers, never what
 * the chain allows.
 */
/**
 * Features held back from the public. The server's whitelist decides who has
 * them — see useHasFeature.
 */
export type WhitelistedFeature =
  | 'cashApp'
  | 'onramper'
  | 'cashout'
  | 'supportChat'
  | 'swap'
  /** Scan to Pay: paying merchant QR codes (PIX, VietQR, QRIS, QR Ph) with USDC. */
  | 'qrPay';

/** `GET /accounts/v1/feature-access`. */
export interface FeatureAccessResponse {
  features: Partial<Record<WhitelistedFeature, boolean>>;
}

/** One month a statement can be downloaded for. */
export interface StatementMonth {
  /** `YYYY-MM`, a UTC calendar month. */
  month: string;
  /** Settled card purchases less refunds, in dollars, e.g. `"1102.18"`. */
  cardSpendUsd: string;
  /** The current month, which runs to today. */
  partial: boolean;
}

/** `GET /accounts/v1/statements/available`. */
export interface AvailableStatementsResponse {
  /** Newest first. The first is the current month. */
  months: StatementMonth[];
}

/** A statement's two forms: a PDF to read, or a CSV for spreadsheets. */
export type StatementFormat = 'pdf' | 'csv';

/** A statement fetched from `GET /accounts/v1/statements`, ready to save. */
export interface StatementDownload {
  filename: string;
  /** CSV text, or the PDF's bytes. */
  content: string | Uint8Array;
  /** The plain type, without parameters: `application/pdf` or `text/csv`. */
  mimeType: string;
}

/** Whether the stock vaults may be offered to this user. See useStockVaultsAccess. */
export interface StockVaultsAccessResponse {
  enabled: boolean;
}

/** Whether the new deposit tokens may be offered to this user. See useDepositTokensAccess. */
export interface DepositTokensAccessResponse {
  enabled: boolean;
  /** `cohort` — tagged on the internal team. `open` — rolled out to everyone. `not-in-cohort` — hidden. */
  reason: 'cohort' | 'open' | 'not-in-cohort';
}

/** `GET /accounts/v1/wirex/stocks/access`. Whether to offer Turn on Stocks. See useStocksAccess. */
export interface StocksAccessResponse {
  enabled: boolean;
  /** `cohort` — tagged "Stocks" on the internal team. `open` — rolled out to everyone. */
  reason: 'cohort' | 'open' | 'not-in-cohort';
}

export interface CardSpendModeAccessResponse {
  /** Whether to render the spend-mode card and the borrow position at all. */
  enabled: boolean;
  /**
   * `cohort` — on the list. `open` — the gate is lifted for everyone.
   * `not-in-cohort` — off, working as intended. `unavailable` — the lookup failed and we
   * defaulted to closed, which is a bug rather than the feature.
   */
  reason: 'cohort' | 'open' | 'not-in-cohort' | 'unavailable';
}

/**
 * One spend-module deployment, as the card screen needs to see it.
 *
 * `available` and `enabled` answer different questions and the enable card needs both: the first
 * is "does this environment have a working deployment here", the second is "has this user already
 * consented to it". The card shows when `available && !enabled`.
 */
export interface CardSpendDeployment {
  chainId: number;
  /** Human name for the chain chip — "Fuse", "Base". */
  name: string;
  /**
   * The accounting unit of the instance.
   *
   * `USD` for Base too: Base is the EURC deployment, but its unit is dollars and EURC is priced
   * within it as a floating asset. Rendering this as the currency of a balance is correct; reading
   * it as "this is the euro card" is not.
   */
  currency: 'USD' | 'EUR';
  /** The address to `enableModule` and `registerSafe` against. Null when unavailable. */
  moduleAddress: string | null;
  /** Whether this environment can support enabling here at all. */
  available: boolean;
  /**
   * Whether the backend has recorded this user enabling the module here.
   *
   * Served from the durable record rather than from a chain read, deliberately: an enable card
   * that reappears after a successful enablement — because an RPC was slow — would offer a
   * transaction that reverts with `AlreadyRegistered`.
   */
  enabled: boolean;
  enabledAt: string | null;
  enableTxHash: string | null;
  safeAddress: string | null;
  /** Assets this instance may draw from, lowercased, in draw order. The v2 core's list on Base. */
  spendTokens: string[];
  /**
   * Base's v3 core and its lens, beside `moduleAddress` (which stays the v2 core). Null until the
   * backend configures v3; absent on an older backend.
   */
  moduleV3Address?: string | null;
  spendLensV3Address?: string | null;
  /**
   * What only the v3 core spends (the stocks and Stock Yield shares), drawn after `spendTokens` by
   * a Safe on v3 and never by one on v2. Empty until v3 lists priced stocks; absent on an older
   * backend.
   */
  v3SpendTokens?: string[];
}

export interface CardSpendDeploymentsResponse {
  /** Whether this user is in the rollout cohort (`wirexTeamMembers`) at all. */
  cohortEnabled: boolean;
  cohortReason: 'cohort' | 'open' | 'not-in-cohort' | 'unavailable';
  deployments: CardSpendDeployment[];
}

/**
 * Rain Real-Time Funding (RTF).
 *
 * RTF changes what a card authorization spends: instead of drawing on a
 * pre-funded Rain collateral balance, Rain pulls the full authorization amount
 * out of the cardholder's own wallet at the moment of the swipe, using an
 * ERC-20 allowance the wallet granted in advance. No allowance means every
 * authorization is declined — which is why the approval is a first-class
 * surface on the card screen rather than a setting.
 */

/** Who an allowance is granted to. */
export type RainRtfSpenderKind =
  /** The cardholder's own Rain collateral contract — reversal-enabled (v2.04+). */
  | 'collateral'
  /** The tenant-wide Rain operator contract — the pre-upgrade spender. */
  | 'operator';

export interface RainRtfSpender {
  kind: RainRtfSpenderKind;
  /** The address to pass as `spender` to `approve`. */
  address: string;
  /**
   * Allowance already granted, in the token's smallest units, as a decimal
   * string. `'0'` when none, `null` when the chain could not be read.
   *
   * A string because an unlimited allowance is `uint256` max, which `number`
   * rounds — and a rounded allowance compared against a threshold is a wrong
   * answer that looks right.
   */
  currentAllowance: string | null;
  /** Whether that allowance is large enough that we should not re-prompt. */
  isApproved: boolean;
}

/**
 * One asset on one chain — the unit of approval.
 *
 * An ERC-20 allowance is scoped to exactly one (token, owner, spender)
 * triple, so a chain with two assets and two spenders owes four `approve`
 * calls. All of them batch into a single user operation, because they are all
 * on the one chain from the one wallet.
 */
export interface RainRtfAsset {
  /** Display symbol — "USDC", or "USDT0" on Plasma. */
  symbol: string;
  tokenAddress: string;
  tokenDecimals: number;
  /** Every spender to approve for this asset, in the order to batch them. */
  spenders: RainRtfSpender[];
  /** Balance of this asset in the wallet, smallest units, as a string. */
  walletBalance: string | null;
  /** Every spender on this asset holds a healthy allowance. */
  isApproved: boolean;
}

/** One chain the cardholder holds a Rain collateral contract on. */
export interface RainRtfChain {
  chainId: number;
  /** Human name for the chain chip — "Base", "Base Sepolia". */
  name: string;
  environment: 'sandbox' | 'production';
  /** The cardholder's Rain collateral contract (`proxyAddress`), when provisioned. */
  collateralAddress: string | null;
  /** Every asset Rain may pull here, each with its own spenders. */
  assets: RainRtfAsset[];
  /** The wallet that grants the allowances: the cardholder's Safe. */
  walletAddress: string | null;
  /**
   * How many `approve` calls this chain still needs — the figure the approval
   * screen promises ("4 approvals in one signature"). Served by the backend so
   * the promise and the batch cannot disagree.
   */
  pendingApprovals: number;
  /** Every spender on every asset holds a healthy allowance. */
  isApproved: boolean;
  /** The backend holds a consent record for this chain. */
  hasConsent: boolean;
  consentAt: string | null;
  transactionHash: string | null;
  /**
   * Set when the allowances could not be read. The chain is still offered: an
   * RPC outage must not make the feature vanish, and a redundant approval is a
   * cheap transaction while a hidden one is a feature nobody can reach.
   */
  unavailableReason: string | null;
}

export interface RainRtfStatus {
  /** Rain has enabled Real-Time Funding for our tenant in this environment. */
  tenantEnabled: boolean;
  /** This cardholder can be offered it. */
  eligible: boolean;
  /** Why not, when `eligible` is false. For logs and support, not for display. */
  ineligibleReason: string | null;
  /** The allowance to request: `uint256` max, as a decimal string. */
  maxAllowance: string;
  /** The Real-Time Funding Terms, served by the backend so the wording shown
   *  and the wording recorded cannot drift. */
  terms: {
    version: string;
    url: string;
    body: string;
    consentLabel: string;
  };
  /**
   * Every chain to authorize. One signature each, unavoidably: a user
   * operation is executed by one chain's EntryPoint, so approvals on
   * different chains cannot share one. Everything within a chain batches.
   */
  chains: RainRtfChain[];
}

/** What the app reports once its approve user operation lands. */
export interface RainRtfConfirmRequest {
  chainId: number;
  /** Refused server-side when false — the acknowledgement is the record. */
  termsAccepted: boolean;
  /** Which wording was displayed. Defaulted server-side when absent. */
  termsVersion?: string;
  transactionHash?: string;
}

/** What the app reports after its enable + register user operation lands on a chain. */
export interface CardSpendDeploymentConfirmRequest {
  transactionHash?: string;
  /** Cross-checked server-side against the module that chain is configured with. */
  moduleAddress?: string;
}

export interface WirexCardRegistrationResponse {
  /** Both halves done: the module is enabled on the Safe *and* the Safe is registered. */
  registered: boolean;
  /**
   * The raw `isRegistered` flag, kept apart from {@link registered}.
   *
   * The two come apart in a state the UI has to handle differently: registration is
   * permanent (`registerSafe` reverts `AlreadyRegistered`, and there is no deregister)
   * but module consent can be withdrawn at any time. A Safe that registered and then
   * disabled the module is `registeredOnChain` yet not `registered`, and the fix is to
   * re-enable the module — not to register again, which cannot succeed.
   */
  registeredOnChain: boolean;
  /** Whether the module is enabled on the Safe. False once a user revokes consent. */
  moduleEnabled: boolean;
  /** Whether registration is offered at all in this environment. */
  available: boolean;
  /** The Safe's own daily cap, decimal USD. Null before registration. */
  dailyLimitUsd: string | null;
  /** The Safe's own monthly cap, decimal USD. Null before registration. */
  monthlyLimitUsd: string | null;
  /** Live org ceiling a Safe's daily cap is clamped to on every read. */
  maxDailyLimitUsd: string;
  /** Live org ceiling a Safe's monthly cap is clamped to on every read. */
  maxMonthlyLimitUsd: string;
  /** Applied when a Safe registers passing 0. */
  defaultDailyLimitUsd: string;
  defaultMonthlyLimitUsd: string;
  /** Hard cap on a single card transaction, independent of the rolling windows. */
  maxPerTxUsd: string;
  /** Headroom left under the tighter of the two windows right now. */
  limitRemainingUsd: string | null;
  /** Global guardian pause. Spending is off for everyone while true. */
  modulePaused: boolean;
  /** Per-Safe guardian pause — arrears or a fraud hold. */
  safePaused: boolean;
  /** `SolidCashModule` address the app must enable and register against. */
  moduleAddress: string;
  /** Chain the module lives on. Always Fuse (122). */
  chainId: number;
  /** Seconds from UTC the Safe's rolling windows reset at. Null before registration. */
  timezoneOffset: number | null;
  /**
   * What the card can spend right now, in decimal USD: the live on-chain figure less
   * anything already committed to a transaction Wirex has authorized but not settled.
   *
   * Null when the chain could not be read — a zero would read as "no money" rather
   * than "we do not know".
   */
  spendableUsd: string | null;
  /**
   * USD committed to authorizations Wirex has not settled yet, in decimal USD.
   *
   * The honest explanation for a spendable figure below the user's visible balance:
   * the money is still in the Safe, but it is already promised.
   */
  heldUsd: string;
  /**
   * Addresses the card may draw from, in the order settlements draw from them
   * (USDC, then USDT, then soUSD).
   *
   * From the backend rather than app config: the allowlist is on-chain state an admin
   * changes without a deploy, and the draw order is backend policy. A client-side copy
   * of either would go stale silently and mis-describe which of the user's assets gets
   * spent.
   */
  spendableTokens: string[];
}

/**
 * What the app tells the backend after a `registerSafe` user operation lands.
 *
 * None of it is trusted: the backend verifies the registration against the chain before
 * recording anything, and stores the chain's limits rather than these. They are sent so
 * a disagreement between what the app asked for and what the module holds is visible in
 * the logs, which it would not be if only one side were ever recorded.
 */
export interface WirexCardRegistrationConfirmRequest {
  transactionHash: string;
  dailyLimitUsd: string;
  monthlyLimitUsd: string;
  timezoneOffset: number;
  /**
   * The spend module the Safe is now registered on.
   *
   * Sent so the backend records which generation this cardholder is on rather than
   * inferring it from its own config, which is wrong for exactly as long as the two
   * cohorts coexist. Omitted means v1, which is what every pre-v2 caller means.
   */
  moduleAddress?: string;
}

// --- Rain contracts (funding) ---
export interface RainContractTokenDto {
  address: string;
  balance?: string;
  exchangeRate?: number;
  advanceRate?: number;
}

export interface RainOnrampBankDetailsDto {
  beneficiaryName: string;
  beneficiaryAddress: string;
  accountNumber: string;
  routingNumber: string;
  beneficiaryBankName?: string;
  beneficiaryBankAddress?: string;
}

export interface RainContractOnrampDto {
  ach?: RainOnrampBankDetailsDto;
  rtp?: RainOnrampBankDetailsDto;
  wire?: RainOnrampBankDetailsDto;
}

export interface RainContractResponseDto {
  id: string;
  chainId: number;
  controllerAddress: string;
  proxyAddress: string;
  tokens: RainContractTokenDto[];
  contractVersion: number;
  programAddress: string | null;
  depositAddress?: string;
  onramp?: RainContractOnrampDto;
}

/**
 * On-chain collateral held by one Rain collateral proxy, for ONE token.
 *
 * A proxy can hold several assets at once. Rain credits card spending power
 * against all of them, but a withdrawal moves a single named token, so each is
 * offered and capped separately.
 */
export interface CardCollateralTokenBalanceDto {
  rainCollateralContractId: string;
  chainId: number;
  collateralProxy: string;
  tokenAddress: string;
  /** ERC-20 symbol read on-chain, e.g. "USDC"/"USDT". Empty when unreadable. */
  symbol: string;
  decimals: number;
  /** Proxy's token balance in smallest units. */
  rawBalance: string;
  /** Same balance in dollars, floored to the cent. */
  balanceUsd: number;
  /** Set when the balance could not be read (RPC failure, unsupported chain). */
  unavailableReason?: string;
}

/**
 * GET /cards/collateral/available — what can actually be withdrawn from the
 * card to the wallet right now. Distinct from `CardBalanceResponseDto`, which
 * carries Rain's credit-side spending power: that figure can exceed the
 * collateral on-chain, and a withdrawal above this one is rejected.
 */
export interface CardCollateralAvailableDto {
  /** Withdrawable dollars for the default asset, floored to the cent. */
  availableUsd: number;
  /** `availableUsd` in the default token's smallest units. */
  availableRaw: string;
  /** On-chain collateral of the default asset, in dollars. */
  onChainCollateralUsd: number;
  /** On-chain collateral summed across every asset and contract, in dollars. */
  totalCollateralUsd: number;
  /** Rain's credit-side spending power, in dollars, when known. */
  spendingPowerUsd?: number;
  /** Which of the two caps is currently binding for the default asset. */
  limitedBy: 'collateral' | 'spendingPower' | 'none';
  /**
   * Set when the default asset's balance could not be read (RPC failure,
   * unsupported chain). `availableUsd` is 0 then because the backend will not
   * quote a figure it did not read — NOT because the card is empty. A screen
   * that renders this as "$0 available" tells a funded cardholder their money
   * is gone; show it as unknown and let them retry.
   */
  unavailableReason?: string;
  /** Default asset a withdrawal draws from; absent when the user has none. */
  chainId?: number;
  collateralProxy?: string;
  tokenAddress?: string;
  symbol?: string;
  decimals?: number;
  /** Every collateral asset, richest first — the source for the asset picker. */
  tokens: CardCollateralTokenBalanceDto[];
}

export type OnrampAutomationRail = 'ach' | 'wire';

export interface OnrampAutomationDepositAddressDto {
  type: 'fiat';
  beneficiaryName: string;
  beneficiaryAddress: string;
  beneficiaryBankName: string;
  beneficiaryBankAddress: string;
  accountNumber: string;
  routingNumber: string;
}

export interface OnrampAutomationSourceDto {
  currency: 'usd';
  rail: OnrampAutomationRail;
}

export interface OnrampAutomationDestinationDto {
  currency: string;
  rail: string;
  address: { type: 'onchain'; address: string };
}

export interface OnrampAutomationResponseDto {
  id: string;
  rainAutomationId: string;
  status: 'active' | 'deleted' | 'failed';
  source: OnrampAutomationSourceDto;
  destination: OnrampAutomationDestinationDto;
  depositAddress: OnrampAutomationDepositAddressDto;
  createdAt: string;
  updatedAt: string;
}

export enum LayerZeroTransactionStatus {
  INFLIGHT = 'INFLIGHT',
  CONFIRMING = 'CONFIRMING',
  FAILED = 'FAILED',
  DELIVERED = 'DELIVERED',
  BLOCKED = 'BLOCKED',
  PAYLOAD_STORED = 'PAYLOAD_STORED',
  APPLICATION_BURNED = 'APPLICATION_BURNED',
  APPLICATION_SKIPPED = 'APPLICATION_SKIPPED',
  UNRESOLVABLE_COMMAND = 'UNRESOLVABLE_COMMAND',
  MALFORMED_COMMAND = 'MALFORMED_COMMAND',
}

export type LayerZeroTransaction = {
  data: {
    status: {
      name: LayerZeroTransactionStatus;
    };
    destination?: {
      tx?: {
        txHash: string;
      };
    };
  }[];
};

export enum TransactionType {
  DEPOSIT = 'deposit',
  UNSTAKE = 'unstake',
  WITHDRAW = 'withdraw',
  SEND = 'send',
  /**
   * A stablecoin bridged from Fuse to another network through the
   * BridgePaymaster. The Fuse receipt only means it left; the backend tracker
   * marks it SUCCESS once LayerZero delivers on the destination.
   */
  CROSS_CHAIN_SEND = 'cross_chain_send',
  RECEIVE = 'receive', // Incoming token/native transfers from external sources
  BRIDGE = 'bridge',
  CANCEL_WITHDRAW = 'cancel_withdraw',
  BRIDGE_DEPOSIT = 'bridge_deposit',
  BORROW_AND_DEPOSIT_TO_CARD = 'borrow_and_deposit_to_card',
  CARD_DEPOSIT = 'card_deposit',
  BRIDGE_TRANSFER = 'bridge_transfer',
  BANK_TRANSFER = 'bank_transfer',
  /**
   * Wirex bank rails (EUR SEPA / USD ACH) on the user's own virtual account.
   *
   * Separate from BANK_TRANSFER, which is the Bridge rail: a tap on that type
   * opens the Bridge transfer-preview modal (see ActivityTransactions), which
   * has no Wirex equivalent, and it is hard-coded inbound so a payout under it
   * would render with the wrong sign.
   */
  WIREX_BANK_DEPOSIT = 'wirex_bank_deposit',
  WIREX_BANK_PAYOUT = 'wirex_bank_payout',
  /**
   * An Apple Pay / Google Pay top-up through Wirex's checkout: the card is
   * charged by Wirex, and the backend pays the same amount of USDC or EURC into
   * the Safe on Base. Inbound, like a Wirex bank deposit.
   */
  WIREX_WALLET_TOPUP = 'wirex_wallet_topup',
  CARD_TRANSACTION = 'card_transaction',
  CARD_WITHDRAWAL = 'card_withdrawal',
  MERCURYO_TRANSACTION = 'mercuryo_transaction',
  SWAP = 'swap',
  WRAP = 'wrap',
  UNWRAP = 'unwrap',
  MERKL_CLAIM = 'merkl_claim',
  /**
   * A tiered yield boost payout: soFUSE the backend sends from its payout
   * wallet, so the row is written server-side and carries no user operation.
   */
  YIELD_BOOST_CLAIM = 'yield_boost_claim',
  /**
   * Rewards claimed from Your rewards (card cashback, referral rewards, AI API
   * cashback in the asset the user picked): sent from the payout wallet, so
   * the row is written server-side once the transfer is confirmed.
   */
  REWARD_CLAIM = 'reward_claim',
  /** soFUSE for a new friend's first card purchase, paid to either side of a gift link. */
  GIFT_BONUS = 'gift_bonus',
  /**
   * A gift link's money leaving the sender, reaching whoever opened it, or
   * coming back. Written server-side once the chain confirms each step.
   */
  GIFT_SENT = 'gift_sent',
  GIFT_RECEIVED = 'gift_received',
  GIFT_RETURNED = 'gift_returned',
  CARD_WELCOME_BONUS = 'card_welcome_bonus',
  DEPOSIT_BONUS = 'deposit_bonus',
  FUND = 'fund',
  FAST_WITHDRAW = 'fast_withdraw',
  REPAY_AND_WITHDRAW_COLLATERAL = 'repay_and_withdraw_collateral',
  WITHDRAW_COLLATERAL = 'withdraw_collateral',
  RESCUE_TOKEN = 'rescue_token',
  AGENT_X402_PAYMENT = 'agent_x402_payment',
  AGENT_WALLET_DEPOSIT = 'agent_wallet_deposit',
  GOODDOLLAR_CLAIM = 'gooddollar_claim',
  GOODDOLLAR_SWEEP = 'gooddollar_sweep',
  /**
   * The two ways a rewards v3 membership tier is bought.
   *
   * `TIER_LOCK` is soFUSE committed to the lock for a fixed term — the user
   * still owns it and gets it back, so it reads as a movement out of the wallet
   * rather than a charge. `TIER_SUBSCRIPTION` is the annual USDC the
   * subscription module draws, which is spent.
   */
  TIER_LOCK = 'tier_lock',
  TIER_SUBSCRIPTION = 'tier_subscription',
  /**
   * A paid membership refunded by Solid: the USDC sent back to the Safe on
   * Fuse from the Tier Refund Payout Wallet. Incoming money.
   */
  TIER_REFUND = 'tier_refund',
  /**
   * One day of AI API usage, charged from the Wallet's USDC by the AI API's
   * billing module. Every key's usage that day is one row.
   */
  AI_API_CHARGE = 'ai_api_charge',
  /**
   * A one-time fee paid from the Wallet: the card setup fee, the bank account
   * setup fee, or a Solid Business pre-order. Written by the server once the
   * payment is credited. Not SEND: Solid's treasury is not a recipient to
   * offer among recent contacts.
   */
  FEE_PAYMENT = 'fee_payment',
  /** A fee paid back, e.g. a refunded Solid Business pre-order. Incoming money. */
  FEE_REFUND = 'fee_refund',
  /**
   * Cash-out to a bank account or mobile wallet: the USDC sent from the Safe to
   * a TransFi deposit address. Not SEND — a deposit address is not a contact,
   * and under SEND it would be offered as a recent recipient.
   */
  CASH_OUT = 'cash_out',
  /**
   * Scan to Pay: the USDC sent from the Safe to Solid's collection wallet to
   * pay a merchant's QR code (PIX, VietQR, QRIS, QR Ph) through TransFi. Its
   * own type for the same reason as CASH_OUT: the collection wallet is not a
   * recipient to offer among recent contacts. Mirrors the backend's
   * `ActivityType.QR_PAYMENT`.
   */
  QR_PAYMENT = 'qr_payment',
}

export enum TransactionDirection {
  IN = '+',
  OUT = '-',
  FAILED = '',
  CANCELLED = '⊘',
}

export enum TransactionCategory {
  SAVINGS_ACCOUNT = 'Savings account',
  FAST_WITHDRAW = 'Fast withdraw',
  WALLET_TRANSFER = 'Wallet transfer',
  EXTERNAL_WALLET_TRANSFER = 'External wallet transfer',
  BANK_DEPOSIT = 'Bank deposit',
  BANK_WITHDRAWAL = 'Bank withdraw',
  CARD_DEPOSIT = 'Card deposit',
  CARD_WITHDRAWAL = 'Card withdraw',
  REWARD = 'Reward',
  SEND = 'Send',
  SWAP = 'Swap',
  WRAP = 'Wrap',
  UNWRAP = 'Unwrap',
  MERKL_CLAIM = 'Merkl claim',
  CARD_WELCOME_BONUS = 'Card welcome bonus',
  DEPOSIT_BONUS = 'Deposit bonus',
  GOODDOLLAR_UBI = 'GoodDollar UBI',
  TIER_MEMBERSHIP = 'Tier membership',
  RECEIVE = 'Receive',
  AI_API = 'AI API',
  SCAN_TO_PAY = 'Scan to pay',
  FEE = 'One-time fee',
}

export enum TransactionStatus {
  PENDING = 'pending',
  DETECTED = 'detected',
  PROCESSING = 'processing',
  SUCCESS = 'success',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  EXPIRED = 'expired',
  REFUNDED = 'refunded',
  TRANSFERRED_TO_SAFE = 'transferred_to_safe',
}

/**
 * Progress of a deposit, in order.
 * `received` means the transfer was seen on chain but is not confirmed yet
 * (unconfirmed webhook). `detected` is the legacy alias for it.
 */
export type DepositStep = 'received' | 'confirmed' | 'depositing' | 'minting' | 'complete';

export type Transaction = {
  title: string;
  shortTitle?: string;
  timestamp: string;
  amount: string;
  status: TransactionStatus;
  chainId?: number;
  hash?: string;
  url?: string;
  type: TransactionType;
  symbol: string;
  fromAddress?: string;
  toAddress?: string;
  sourceDepositInstructions?: SourceDepositInstructions;
  trackingId?: string;
  failureReason?: string;
};

export type Faq = {
  question: string;
  answer: string;
};

export type StatusInfo = {
  status: Status;
  message?: string;
};

export type DepositModal = (typeof DEPOSIT_MODAL)[keyof typeof DEPOSIT_MODAL];
export type SendModal = (typeof SEND_MODAL)[keyof typeof SEND_MODAL];
export type SwapModal = (typeof SWAP_MODAL)[keyof typeof SWAP_MODAL];
export type WithdrawModal = (typeof WITHDRAW_MODAL)[keyof typeof WITHDRAW_MODAL];
export type UnstakeModal = (typeof UNSTAKE_MODAL)[keyof typeof UNSTAKE_MODAL];
export type StakeModal = (typeof STAKE_MODAL)[keyof typeof STAKE_MODAL];
export type DepositFromSafeAccountModal =
  (typeof DEPOSIT_FROM_SAFE_ACCOUNT_MODAL)[keyof typeof DEPOSIT_FROM_SAFE_ACCOUNT_MODAL];

/**
 * Why the savings direct-deposit flow was opened.
 *
 * `card_deposit` is the card minimum-deposit gate ("Deposit at least $10"),
 * which completes off the soUSD balance alone — so that entry point only offers
 * the stablecoins that mint soUSD.
 */
export type SavingsFundIntent = 'savings' | 'card_deposit';

export type TransactionStatusModal = {
  amount?: number;
  address?: Address;
  trackingId?: string;
  symbol?: string;
};

export type TokenIcon = {
  type: 'image' | 'component';
  source?: any;
  component?: React.ReactNode;
  /**
   * The image draws its own shape, with see-through edges (the soUSD mark and its dot),
   * so it gets no placeholder fill and no round clip.
   */
  bare?: boolean;
};

export type Explorers = {
  blockscout?: string;
  etherscan?: string;
  layerzeroscan?: string;
  lifiscan?: string;
};

export enum SavingMode {
  TOTAL = 'total',
  TOTAL_USD = 'total-usd',
  INTEREST_ONLY = 'interest-only',
  BALANCE_ONLY = 'balance-only',
  CURRENT = 'current',
  ALL_TIME = 'all-time',
}

export type BridgeDeposit = {
  srcToken: string;
  eoaAddress: Address;
  srcChainId: number;
  amount: string;
  permitSignature?: {
    v: number;
    r: string;
    s: string;
    deadline: number;
  };
  trackingId?: string;
  category?: DepositCategory;
};

export type BridgeTransactionRequest = {
  eoaAddress: Address;
  srcChainId: number;
  amount: string;
  toAmount?: string;
  fromAmount?: string;
  toAmountMin?: string;
  bridgeTxHash: Address;
};

export type Deposit = {
  eoaAddress: Address;
  amount: string;
  permitSignature?: {
    v: number;
    r: string;
    s: string;
    deadline: number;
  };
  trackingId?: string;
  vault?: VaultType;
  category?: DepositCategory;
};

export enum DepositCategory {
  SAVINGS = 'SAVINGS',
  CARD = 'CARD',
}

export enum DepositTransactionStatus {
  PENDING = 'pending',
  FAILED = 'failed',
  PERMIT_COMPLETED = 'permit_completed',
  TRANSFER_COMPLETED = 'transfer_completed',
  DEPOSIT_INITIATED = 'deposit_initiated',
  DEPOSIT_COMPLETED = 'deposit_completed',
  DEPOSIT_FAILED = 'deposit_failed',
}

export interface DepositTransaction {
  amount: string;
  decimals: number;
  depositTxHash?: string;
  status: DepositTransactionStatus;
  createdAt: Date;
  trackingId?: string;
  errorMessage?: string;
}

export enum BridgeTransactionStatus {
  PENDING = 'pending',
  FAILED = 'failed',
  PERMIT_COMPLETED = 'permit_completed',
  TRANSFER_COMPLETED = 'transfer_completed',
  APPROVAL_COMPLETED = 'approval_completed',
  BRIDGE_INITIATED = 'bridge_initiated',
  BRIDGE_COMPLETED = 'bridge_completed',
  BRIDGE_FAILED = 'bridge_failed',
  DEPOSIT_INITIATED = 'deposit_initiated',
  DEPOSIT_COMPLETED = 'deposit_completed',
  DEPOSIT_FAILED = 'deposit_failed',
}

export enum BankTransferStatus {
  AWAITING_FUNDS = 'awaiting_funds',
  FUNDS_RECEIVED = 'funds_received',
  PAYMENT_PROCESSED = 'payment_processed',
}

export type BankTransferPaymentRail = 'ach_push' | 'wire' | 'sepa' | 'spei' | 'fps';

export interface BankTransferListItemDto {
  id: string;
  amount: string; // decimal string
  currency: string; // e.g., "usd", "eur"
  payment_rail: BankTransferPaymentRail;
  state: BankTransferStatus;
  created_at: string; // ISO string
  updated_at?: string; // ISO string
  url?: string;
}

export type GetBankTransfersResponseDto = BankTransferListItemDto[];

// Normalized bank transfer item used by the Activity feed (frontend)
export type BankTransferActivityItem = {
  id: string;
  amount: number;
  currency: string;
  method: BankTransferPaymentRail;
  status: BankTransferStatus;
  timestamp: number; // unix seconds
  url?: string;
  sourceDepositInstructions?: SourceDepositInstructions;
};

export interface BridgeTransaction {
  srcChainId: number;
  dstChainId: number;
  fromAmount: string;
  toAmount: string;
  decimals: number;
  bridgeTxHash?: string;
  depositTxHash?: string;
  status: BridgeTransactionStatus;
  createdAt: Date;
  trackingId?: string;
  errorMessage?: string;
}

export enum ActivityTab {
  /** Wallet and card activity in one feed — the Activity screen's default. */
  ALL = 'all',
  WALLET = 'wallet',
  PROGRESS = 'progress',
  CARD = 'card',
}

export enum CashbackStatus {
  Pending = 'Pending',
  Escrowed = 'Escrowed',
  Paid = 'Paid',
  DeductedFromDebt = 'DeductedFromDebt',
  PartiallyRefunded = 'PartiallyRefunded',
  FullyRefunded = 'FullyRefunded',
  Canceled = 'Canceled',
  Failed = 'Failed',
  PermanentlyFailed = 'PermanentlyFailed',
  /**
   * The purchase earns nothing because of what it was — a cash withdrawal, a
   * money transfer, a tax payment. Terminal, and never carries an amount.
   */
  Ineligible = 'Ineligible',
}

/** What a cashback row was earned as. Mirrors the backend's `CashbackType`. */
export enum CashbackType {
  /** Regular tier-based cashback on any card purchase. */
  Cashback = 'Cashback',
  /** Category-based subscription cashback — a Prime/Ultra perk. */
  SubscriptionDiscount = 'SubscriptionDiscount',
}

/** A per-purchase cashback limit: cashback on the first `amount` of each purchase. */
export interface RewardsCashbackPurchaseLimit {
  amount: number;
  currency: CashbackCurrency;
  /**
   * ISO. Set while the limit does not reach this cardholder yet — its start,
   * or the end of a paid member's exemption — so the app can say so ahead.
   * Absent once it does.
   */
  startsAt?: string;
}

export interface Cashback {
  _id: string;
  transactionId: string;
  status: CashbackStatus;
  /**
   * Which programme paid this row.
   *
   * Absent on rows written before the field existed, which are all regular
   * cashback — so treat a missing value as {@link CashbackType.Cashback} rather
   * than as unknown.
   */
  type?: CashbackType;
  /**
   * For a subscription row, the category it was billed under ("ai",
   * "streaming", "music", "gaming"). The set is configured server-side and can
   * grow, so never assume a key is one the app knows about.
   */
  subscriptionCategory?: string;
  /**
   * Merchant as the issuer named it when the row was written. Sent by the
   * backend on every row; read by the spending insights' subscription list.
   */
  merchantName?: string;
  /** soUSD payout amount (6dp) and the soUSD/USD rate used at payout. */
  soUsdAmount?: string;
  soUsdRate?: string;
  /** @deprecated legacy FUSE fields for cashbacks paid before the soUSD migration */
  fuseAmount?: string;
  fuseUsdPrice?: string;
  fiatAmount?: string;
  fiatCurrency?: string;
  payoutAt?: string;
  /**
   * The on-chain transfer that paid this row out, which is also the hash of the
   * wallet activity the payout lands as — see `isCashbackPayoutActivity`, which
   * uses it to keep that duplicate row out of the feed.
   *
   * Absent until the row is paid. A row settled against cashback debt rather
   * than paid on-chain carries the sentinel `'DEDUCTED_FROM_DEBT'` instead of a
   * hash, so never assume this parses as one.
   */
  payoutTxHash?: string;
  /**
   * USD this row is projected to pay out when its escrow matures.
   *
   * An escrowed row has no payout amount yet — `soUsdAmount` is written when it
   * matures — so this is what lets a receipt name a figure on the day of the
   * purchase. Only sent for rows still awaiting payout, and absent on backends
   * that predate the projection.
   */
  projectedUsdValue?: number;
  /**
   * The rate this row earns, as a fraction (0.03 is 3%), frozen when the row
   * was written. What the receipt quotes, rather than the cardholder's rate
   * today: a tier change during escrow does not re-price a purchase. Absent on
   * subscription rows and on rows written before the field existed.
   */
  cashbackPercentage?: number;
  /** Which level set {@link cashbackPercentage}: one transaction, the cardholder, or their tier. */
  cashbackPercentageSource?: 'Transaction' | 'User' | 'Tier';
  /**
   * The currency this row is earned, capped and paid in. Absent means USD. On a EUR row
   * `fiatAmount` is the euro amount the cashback is earned on, and the soUSD fields are unset.
   */
  currency?: CashbackCurrency;
  /** soEUR shares paid on a EUR row (6dp), and the EUR per share at payout. */
  soEurAmount?: string;
  soEurRate?: string;
  /** soEUR the payout transfer actually moved (6dp). */
  sentSoEurAmount?: string;
  /** Subscription discount amount in EUR (2dp), on a EUR subscription row. */
  discountEur?: string;
  /** The tier's euro monthly cap, frozen at purchase. */
  monthlyCapEur?: number;
  /** The EUR counterpart of {@link projectedUsdValue}, for an unpaid EUR row. */
  projectedEurValue?: number;
  /**
   * Chain the payout was sent on: 8453 (Base) for soEUR, and for soUSD the
   * Base float covered; 122 (Fuse) for soUSD it did not. Absent on soUSD rows
   * paid before the backend recorded it — all on Fuse — and on unpaid rows.
   * Matching a payout to its activity is by hash and needs no chain.
   */
  payoutChainId?: number;
  /** Only when the purchase was billed in a non-EUR currency and converted once at accrual. */
  billedAmount?: string;
  billedCurrency?: string;
  billedToEurRate?: number;
  /**
   * How this purchase counted toward its month's cashback band. Absent on rows
   * from cardholders not on bands, and on rows written before bands existed.
   *
   * On a priced row `cashbackPercentage` is already the blended rate, so amounts
   * need nothing from here; this is what lets the receipt say which rate each
   * part of the purchase earned.
   */
  cashbackBand?: CashbackRowBand;
  /**
   * The part of the purchase that earns cashback, in the row's own currency
   * (`"500.00"` of a $2,000 purchase), when a per-purchase limit cut it.
   * Absent when the whole purchase earns.
   *
   * `fiatAmount` stays the whole purchase, and {@link cashbackPercentage} is
   * the earning rate scaled to it (rate × eligible ÷ amount), so amounts need
   * nothing from here. What the receipt quotes as the rate is the earning
   * rate — see `limitedPurchaseOf`.
   */
  cashbackEligibleAmount?: string;
  createdAt: string;
}

/**
 * One purchase's place in its month's cashback band. Rates here are FRACTIONS
 * (0.03 is 3%), like the row's `cashbackPercentage`; amounts are USD, euro
 * spend included.
 */
export interface CashbackRowBand {
  /** 'YYYY-MM' (UTC) the purchase counted in. */
  month: string;
  /** Eligible spend this purchase counted, USD. */
  spendUsd: number;
  /** The month's counted spend before it, USD. */
  spendBeforeUsd: number;
  /**
   * True when this row's rate comes from the band split. False on a category,
   * campaign or custom-rate row, which only counts toward the band.
   */
  priced: boolean;
  /** The tier could not be read yet; the split is filled in later. */
  pending?: boolean;
  tier?: RewardsTier;
  limitUsd?: number;
  fullRate?: number;
  baseRate?: number;
  /** The part of `spendUsd` that earned `fullRate`. */
  fullRateSpendUsd?: number;
  /** The part of `spendUsd` that earned `baseRate`. */
  baseRateSpendUsd?: number;
}

export interface CashbackInfo {
  /**
   * The figure to print, already formatted (e.g. "+$5.77"). Null when neither a
   * payout nor a projection is available, which is what makes a surface fall
   * back to naming the status instead of a number.
   */
  amount: string | null;
  isPending: boolean;
  isEscrowed: boolean;
  /**
   * The purchase is excluded from the programme by its merchant category, so
   * there is no figure and none is coming. Distinct from an absent
   * `CashbackInfo`, which means we simply have no cashback record: this one is
   * a definite "not eligible" the receipt can state outright.
   */
  isIneligible: boolean;
  /**
   * Whether the payout has actually landed. The only state that colours the
   * figure: until then it is a projection, and reads as ordinary text.
   */
  isPaid: boolean;
  /**
   * This row is subscription cashback (the Prime/Ultra perk), not the tier rate
   * on the charge.
   *
   * Worth naming on the receipt because the two figures are wildly different —
   * 25% or 50% against 3–5% — and a row labelled only "Cashback" on a $200
   * subscription reads as the tier rate having been applied and the perk having
   * been missed. A charge earns one or the other, never both, so this
   * distinguishes the row rather than adding a second one.
   */
  isSubscriptionDiscount?: boolean;
  /** The category a subscription row was billed under, when it is one. */
  subscriptionCategory?: string;
  payoutAt?: string;
}

export interface SourceDepositInstructions {
  payment_rail: string;
  currency: string;
  amount: string;
  deposit_message: string;
  bank_name: string;
  bank_address?: string;

  // ACH/Wire fields
  bank_account_number?: string;
  bank_routing_number?: string;
  bank_beneficiary_name?: string;
  bank_beneficiary_address?: string;

  // SEPA fields
  iban?: string;
  bic?: string;
  account_holder_name?: string;

  // SPEI fields
  clabe?: string;

  // PIX fields
  qr_code?: string;
  br_code?: string;
  expires_at?: string;
}

export enum TokenType {
  ERC20 = 'ERC-20',
  NATIVE = 'native',
}

export interface TokenBalance {
  contractTickerSymbol: string;
  contractName: string;
  contractAddress: string;
  balance: string;
  quoteRate?: number;
  logoUrl?: string;
  contractDecimals: number;
  type: TokenType;
  verified?: boolean;
  chainId: number;
  tokenIcon?: TokenIcon;
  commonId?: string;
  tokenId?: string;
  /**
   * Set when `quoteRate` is CoinGecko's price (or is worked out from one), so the
   * screen showing it can carry CoinGecko's attribution. Unset for every other source.
   */
  priceSource?: PriceSource;
}

/** A price provider whose licence asks for attribution where its price is shown. */
export type PriceSource = 'coingecko';

export enum RewardsType {
  DEPOSIT = 'holding_deposited_funds',
  /** Holding points a past deposit award paid short, credited by a correction. */
  DEPOSIT_CORRECTION = 'holding_points_correction',
  /** Holding points for hours no deposit award paid, credited by a backfill. */
  DEPOSIT_BACKFILL = 'holding_points_backfill',
  CARD_BALANCE = 'holding_card_balance',
  CARD_SPEND = 'card_spend',
  SWAP = 'swap',
  REFERRAL_SIGNUP = 'referral_signup',
  RECURRING_REFERRAL = 'recurring_referral',
  BOOST = 'boost',
  DAILY_LOGIN = 'daily_login',
  /** Points Season 2: the daily points on every balance (Earn, card, Credit). */
  SEASON_BALANCE = 'season_balance',
  AI_API_SPEND = 'ai_api_spend',
  MEMBERSHIP = 'membership',
  /** Points Season 2: a first-time bonus. */
  BONUS = 'bonus',
}

export enum FromCurrency {
  EUR = 'eur',
  USD = 'usd',
  BRL = 'brl',
  MXN = 'mxn',
  GBP = 'gbp',
}

export enum ToCurrency {
  USD = 'usd',
}

export interface ExchangeRateResponse {
  midmarket_rate: string;
  buy_rate: string;
  sell_rate: string;
}

export interface Points {
  nextRewardTime: number;
  pointsLast24Hours: number;
  userRewardsSummary: {
    totalPoints: number;
    rewardsByType: {
      type: RewardsType;
      count: number;
      totalPoints: number;
    }[];
    referredUsersCount?: number;
    referredUsersDepositedCount?: number;
  };
  userRefferer: string;
  leaderboardPosition?: number;
  /**
   * Points earned since the points season started; null (or absent, on an
   * older backend) when no season is running.
   */
  seasonPoints?: number | null;
}

export enum RewardsTier {
  CORE = 'core',
  PRIME = 'prime',
  ULTRA = 'ultra',
}

/** One subscription category and what a tier earns on it. */
export interface SubscriptionCategoryRate {
  /** Stable config key, e.g. "ai", "rides". Keys the sheet's artwork. */
  key: string;
  /** Display label, e.g. "AI Tools". */
  label: string;
  /** Cashback the tier earns on the category, in percentage points. */
  rate: number;
}

export interface RewardsUserData {
  currentTier: RewardsTier;
  totalPoints: number;
  nextTierPoints: number;
  nextTier: RewardsTier | null;
  /**
   * The cashback % this user actually earns — their tier's rate, unless support
   * has put them on one of their own.
   */
  cashbackRate: number;
  /**
   * What their tier pays by default, before any per-user rate. Absent on older
   * backends, where `cashbackRate` is the tier rate anyway.
   */
  tierCashbackRate?: number;
  /**
   * Whether `cashbackRate` is pinned to this user rather than coming from their
   * tier. When it is, the app must quote it rather than substituting the launch
   * rate for their tier — see `resolveUserCashbackRate`. Absent on older
   * backends, which is the same as false.
   */
  hasCustomCashbackRate?: boolean;
  cashbackThisMonth: number;
  /**
   * Cashback earned this month that is still escrowed, in USD, already trimmed
   * to what the monthly cap can still pay out.
   *
   * Cashback settles days after the purchase, so `cashbackThisMonth` alone reads
   * as $0 to someone who just spent — this is the rest of that answer. A
   * projection, not a settled figure: absent on older backends, which is what
   * hides every pending label.
   */
  cashbackPendingThisMonth?: number;
  /**
   * All the dollar cashback this cardholder has earned, in USD: everything
   * paid on any card they have held, plus what is still in escrow, held to the
   * monthly caps. The "Lifetime cashback" figure — read it through
   * `resolveLifetimeCashback`, which falls back when this is absent (an older
   * backend, or a paid total the backend couldn't read). Euro cashback has its
   * own, in `cashbackLifetimeEur`.
   */
  cashbackLifetime?: number;
  /**
   * All the euro cashback this cardholder has earned, in EUR: paid on any card,
   * plus euro escrow for a euro cardholder. Reported whatever the currency now,
   * so euros earned before a switch to dollars still count. Kept apart from
   * `cashbackLifetime`; the app converts the two into one total to show.
   * Absent on older backends.
   */
  cashbackLifetimeEur?: number;
  /**
   * The monthly cap of the tier the user holds now — what the tier advertises.
   * For "how much can this month pay", read `monthlyCashbackCap` instead.
   */
  maxCashbackMonthly: number;
  /**
   * The ceiling this month's purchases are actually paid up to, in USD.
   *
   * Usually equal to `maxCashbackMonthly`. Larger when purchases were made
   * under a bigger cap: a Prime trial that ended mid-month keeps Prime's cap on
   * what was bought during it. Absent on older backends — see
   * `monthlyCashbackCap`, which falls back to the tier's cap.
   */
  cashbackCapThisMonth?: number;
  /**
   * What a purchase made now can still earn this month, in USD. Zero once
   * earlier purchases have used up the current tier's cap, even when
   * `cashbackCapThisMonth` is larger. Absent on older backends — see
   * `monthlyCashbackHeadroom`.
   */
  cashbackHeadroomThisMonth?: number;
  /**
   * The cardholder's cashback currency: EUR when their Wirex main currency is EUR. The
   * top-level cashback figures above count USD rows only; a euro cardholder's are in
   * {@link cashbackEur}. Absent on older backends, which is USD.
   */
  cashbackCurrency?: CashbackCurrency;
  /** Euro cashback and caps, including euro earnings before a switch to USD. */
  cashbackEur?: RewardsCashbackEur;
  /**
   * Cashback bands — the full rate on the first part of a month's spend, then a
   * base rate on the rest, with no monthly cap. The backend decides who is on
   * them: present means this user is, and the cap fields above must not be
   * shown; absent means today's capped program, unchanged.
   */
  cashbackBands?: RewardsCashbackBands;
  /**
   * The user is on cashback bands even when {@link cashbackBands} is absent —
   * their band could not be read just now, or a rate pinned to them is shown
   * instead. Absent on older backends.
   */
  onCashbackBands?: boolean;
  /**
   * Present when this cardholder's purchases are limited, or will be from
   * `startsAt`: cashback is earned on the first `amount` of each purchase
   * only, in their cashback currency. Absent otherwise, and on older backends.
   */
  cashbackPurchaseLimit?: RewardsCashbackPurchaseLimit;
  /** Whether the user has joined the new rewards program. */
  hasOptedIn?: boolean;
  /** The user's old Solid Points total prior to conversion. */
  legacyPoints?: number;
  /** Legacy Carryover Credit granted from old points under the new economy. */
  legacyCarryoverPoints?: number;
  /** Tier the user starts in after carryover is applied (Core or Prime). */
  startingTier?: RewardsTier;
  /**
   * Extra APY the current tier adds on top of the base savings yield, in
   * percentage points. 0 (or absent) means the tier grants no boost, which is
   * what hides the yield boost benefit card and the savings boost strip.
   */
  yieldBoostPercentage?: number;
  /** Ceiling on yield boost payouts for the current tier, in USD. */
  yieldBoostCap?: number;
  /** Yield boost payouts the user has already received, in USD. */
  yieldBoostEarned?: number;
  /**
   * Savings balance the current tier's boost is paid on, in USD — Prime's
   * first $10K, Ultra's first $25K. 0 (or absent) when unboosted.
   */
  yieldBoostBalanceCap?: number;
  /**
   * The boost the next tier up earns, in percentage points. 0 (or absent) at
   * the top tier, or when that tier earns none.
   */
  nextTierYieldBoostPercentage?: number;
  /**
   * Cashback % the current tier earns back on eligible subscriptions. 0 (or
   * absent) means the tier grants none, which hides the subscription card.
   */
  subscriptionDiscountRate?: number;
  /** Subscription categories the current tier earns the discount on per month. */
  subscriptionCategoryLimit?: number;
  /**
   * What the current tier earns on each configured category, in percentage
   * points. Absent on older backends, which is what makes the category sheet
   * fall back to its design rates.
   *
   * `subscriptionDiscountRate` is a single figure and cannot describe a tier
   * that pays differently per category — Prime earns 10% on AI but 8% on Rides
   * — so prefer this wherever both are available. A category present with a
   * rate of 0 is locked for the tier, not missing.
   *
   * Once sent, the list is the whole offer: a category an admin has switched
   * off in the admin portal is left out entirely and should not be shown.
   */
  subscriptionCategoryRates?: SubscriptionCategoryRate[];
  /**
   * FUSE-in-savings tier unlock ("skip the line"). Absent on older backends,
   * which is what hides the section.
   */
  fuseSkipLine?: FuseSkipLine;
  /**
   * A tier trial the user has been given and not yet accepted — an admin gift,
   * or the welcome offer they qualified for.
   *
   * The duration only starts once they activate it, so this is an offer to
   * open, not a clock already running. Absent on older backends, which hides
   * the gift card.
   */
  pendingTierTrial?: TierTrial | null;
  /**
   * The trial currently granting the user their tier, with the expiry the
   * countdown counts down to.
   *
   * `currentTier` already accounts for it — a trial only ever raises the tier,
   * never lowers it — so this is what to show *about* the trial, not a tier to
   * apply here.
   */
  activeTierTrial?: TierTrial | null;
}

/** One tier's full-rate band, for the tier pages' bands table. */
export interface CashbackBandsTier {
  tier: RewardsTier;
  /** Percentage points, e.g. 3. */
  fullRate: number;
  limitUsd: number;
}

/**
 * This month's cashback band for the signed-in user. Rates are PERCENTAGE
 * POINTS (3 is 3%), like `cashbackRate`; amounts are USD.
 */
export interface RewardsCashbackBands {
  /** 'YYYY-MM' (UTC) the counter covers. */
  month: string;
  /** ISO; the first instant of next month, UTC. */
  resetsAt: string;
  /** The user's tier now. */
  tier: RewardsTier;
  /** Eligible card spend counted this month. */
  spentUsd: number;
  /** This tier's full-rate band. */
  limitUsd: number;
  /** max(0, limitUsd - spentUsd). */
  remainingFullRateUsd: number;
  fullRate: number;
  /** The rate after the band, shared by every tier. */
  baseRate: number;
  /** What the next purchase earns: `fullRate` inside the band, `baseRate` after it. */
  currentRate: number;
  state: 'inside' | 'after';
  /** Every tier's band. */
  tiers: CashbackBandsTier[];
  /**
   * ISO; when the user is kept on the previous terms at the tier they hold
   * now, until when (the rates above are those terms). Null or absent
   * otherwise, and from older backends.
   */
  postponedUntil?: string | null;
}

/** A euro cardholder's month of cashback: the USD fields of the same names, in EUR. */
export interface RewardsCashbackEur {
  cashbackThisMonth: number;
  cashbackPendingThisMonth: number;
  cashbackLastMonth: number;
  /** The tier's euro cap. */
  maxCashbackMonthly: number;
  cashbackCapThisMonth: number;
  cashbackHeadroomThisMonth: number;
}

/** The tiers a trial can grant. Core is the floor, not a gift. */
export type GiftableTier = RewardsTier.PRIME | RewardsTier.ULTRA;

/** Where a trial came from. */
export type TierTrialSource = 'admin_gift' | 'promotion';

/** A trial's lifecycle. It waits at `pending_activation` until the user opens it. */
export type TierTrialStatus = 'pending_activation' | 'active' | 'expired' | 'revoked';

/**
 * A temporary tier upgrade: the user holds `tier` for `durationDays` from the
 * moment they activate it, then returns to the tier their points and FUSE
 * balance earn them. Neither of those is touched to grant it.
 */
export interface TierTrial {
  id: string;
  tier: GiftableTier;
  source: TierTrialSource;
  status: TierTrialStatus;
  /** How long the trial runs once activated. */
  durationDays: number;
  /** A note written with an admin gift, when there is one. */
  giftMessage?: string;
  /** When an active trial ends. Null while it is still waiting to start. */
  expiresAt: string | null;
  /**
   * Whole hours left on an active trial, 0 otherwise. The countdown reads this
   * rather than differencing `expiresAt` so the pill and the expiry the backend
   * enforces can't disagree.
   */
  hoursRemaining: number;
}

/** One "skip the line" rung: what a tier costs in FUSE and how close the user is. */
export interface FuseSkipLineTier {
  tier: RewardsTier;
  /** FUSE that must sit in the soFUSE vault to hold this tier. */
  requiredFuse: number;
  /** Whether the user's current FUSE balance meets the threshold. */
  unlocked: boolean;
  /** FUSE still needed to reach the threshold (0 once unlocked). */
  remainingFuse: number;
  /** Progress toward this tier's threshold, 0-100. */
  progressPct: number;
}

/**
 * "Skip the line": FUSE held in savings unlocks a membership tier outright,
 * bypassing the points ladder. The tier is held only while the balance stays
 * above the threshold.
 */
export interface FuseSkipLine {
  /** Whether the mechanic is switched on. False hides the section. */
  enabled: boolean;
  /** The user's soFUSE position, denominated in FUSE. */
  balanceFuse: number;
  /** That same position in USD, for the secondary label. */
  balanceUsd: number;
  /** Highest tier the FUSE balance unlocks on its own (core when none). */
  unlockedTier: RewardsTier;
  /** The purchasable rungs, cheapest first. */
  tiers: FuseSkipLineTier[];
}

export interface TierBenefit {
  title: string;
  subtitle?: string;
  image?: string;
}

/** One row of the tier screen's "Fees & Caps" table. */
export interface TierFeeLine {
  /**
   * Stable row key: a FeeProduct value ('swap' | 'fx' | 'offramp' |
   * 'bank_deposit'), or 'virtual_card' for the row with no fee behind it.
   */
  key: string;
  label: string;
  /** Rate as a fraction (0.005 = 0.5%). 0 when this tier pays nothing. */
  rate: number;
  /** Pre-rendered value: 'Free' when the rate is 0, else '0.5%'. */
  value: string;
}

/**
 * What a tier pays on a card purchase that needs a currency conversion, under
 * flat tier FX pricing: all-in against the market rate, with Solid covering
 * the rest of Wirex's foreign-currency fee. Visa's own conversion still applies
 * outside EUR, GBP and USD.
 *
 * A Wirex price. A Rain card keeps its issuer's fee, which is why this sits
 * beside {@link TierFees.lines} rather than in it: the screen shows it only to
 * people it applies to.
 */
export interface TierCardFx {
  /** The tier's rate as a fraction (0.015 = 1.5%). 0 when Solid covers it all. */
  rate: number;
  /** Pre-rendered: 'Free' when the rate is 0, else '1.5%'. */
  value: string;
  /** Core's rate: the full fee before any tier covers part of it. */
  baseRate: number;
}

/**
 * The "Fees & Caps" block for one tier.
 *
 * Values arrive pre-rendered from the same config the charge engine bills from,
 * so the table can't promise "Free" while a fee is being charged, and the three
 * tier tabs can't round the same rate differently.
 */
export interface TierFees {
  lines: TierFeeLine[];
  cashbackCap: string;
  /** FUSE that must be staked to hold this tier outright. 0 when none is. */
  fuseUnlockAmount: number;
  /** Rendered requirement, e.g. 'Not required' or '400,000 FUSE'. */
  fuseUnlock: string;
  /** True when every fee on this tier is zero — the Ultra promise. */
  allFree: boolean;
  /** Copy under the table, absent on a tier that already pays nothing. */
  footnote?: string;
  /**
   * The tier's card FX price. Absent while the backend is not charging flat
   * tier FX fees, and on backends from before it could.
   */
  cardFx?: TierCardFx;
}

/** Where one yield boost claim has got to. */
export enum YieldBoostClaimStatus {
  /** Days reserved, transfer not signed yet. */
  PENDING = 'pending',
  /** Transfer sent, waiting to be mined. */
  SUBMITTED = 'submitted',
  PAID = 'paid',
  /** Nothing was paid; the days went back to claimable. */
  FAILED = 'failed',
}

export interface YieldBoostClaim {
  id: string;
  status: YieldBoostClaimStatus;
  /** soFUSE sent, as a decimal string. */
  soFuseAmount: string;
  /** What it was worth when sent, in USD. */
  usdValue: number;
  txHash: string | null;
  explorerUrl: string | null;
  createdAt: string | null;
  paidAt: string | null;
}

/**
 * The signed-in user's yield boost, from `GET /accounts/v1/rewards/yield-boost`.
 *
 * The boost is earned daily on the user's savings across every vault and paid
 * in soFUSE. soFUSE amounts are decimal strings, because they are 18-decimal
 * shares and a JSON number would drop digits of them.
 */
export interface YieldBoostSummary {
  /** Whether the boost is accruing at all right now. */
  enabled: boolean;
  /** Whether a claim can be made right now. */
  claimsEnabled: boolean;
  tier: RewardsTier;
  /** The tier's boost in APY percentage points (2 = +2%). 0 for none. */
  apyPercentage: number;
  /** Savings, in USD across every vault, the boost applies to. 0 for none. */
  maxDepositUsd: number;
  /** Earned and not yet claimed, in soFUSE. */
  claimableSoFuse: string;
  /** The same in USD, at the value of each day it was earned. */
  claimableUsd: number;
  /** Everything ever earned, claimed or not, in soFUSE. */
  totalEarnedSoFuse: string;
  /** Everything ever earned, in USD at the value of each day it was earned. */
  totalEarnedUsd: number;
  /** Everything already paid to the Safe, in soFUSE. */
  totalClaimedSoFuse: string;
  lastAccrual: {
    dayKey: string;
    depositUsd: number;
    boostedUsd: number;
    usdAmount: number;
    soFuseAmount: string;
  } | null;
  /** A claim still being paid, if there is one. */
  pendingClaim: YieldBoostClaim | null;
  /** The most one claim can pay, in USD; anything above waits for the next. */
  maxClaimUsd: number;
}

export interface YieldBoostClaimResult {
  claim: YieldBoostClaim;
  summary: YieldBoostSummary;
}

export interface TierBenefits {
  tier: RewardsTier;
  depositBoost: TierBenefit;
  /** `depositBoost` as APY percentage points (0 when the tier has no boost). */
  yieldBoostPercentage?: number;
  /** Ceiling on yield boost payouts for this tier, in USD. */
  yieldBoostCap?: number;
  /** Savings balance this tier's boost is paid on, in USD (0 when unboosted). */
  yieldBoostBalanceCap?: number;
  cardCashback: TierBenefit;
  /**
   * `subscriptionDiscount` as a bare percentage (0 when the tier grants none),
   * so the tier popups can quote the figure without parsing the prose. Absent
   * on older backends, which is what hides that stat.
   */
  subscriptionDiscountRate?: number;
  /**
   * What this tier earns on each configured category, in percentage points —
   * the per-tier view of {@link RewardsUserData.subscriptionCategoryRates}.
   *
   * The tier comparison page compares categories side by side, which the
   * single {@link subscriptionDiscountRate} cannot express once rates differ
   * per category. Absent on older backends, which is what makes that page fall
   * back to its design rates; a category present at 0 is locked for this tier,
   * and one an admin has paused is left out entirely.
   */
  subscriptionCategoryRates?: SubscriptionCategoryRate[];
  subscriptionDiscount: TierBenefit | null;
  cardCashbackCap: TierBenefit;
  subscriptionDiscountCap: TierBenefit | null;
  cardFees: TierBenefit;
  bankDeposit: TierBenefit;
  swapFees: TierBenefit;
  support: TierBenefit;
  /**
   * Everything the "Fees & Caps" card needs, in one block.
   *
   * Optional because a client can outlive the backend that serves it — a build
   * pointed at an older API renders the legacy rows rather than an empty card.
   */
  fees?: TierFees;
}

export interface TierBenefitItem {
  icon: string;
  title: string;
  description: string;
}

// Rewards Config Types (from backend)
export interface TierThresholds {
  tier1: { min: number; max: number };
  tier2: { min: number; max: number };
  tier3: { min: number };
}

export interface TierCashbackConfig {
  percentage: number;
  monthlyCap: number;
  /** The euro cardholder's monthly cap, in EUR. Absent on older backends. */
  monthlyCapEur?: number;
}

export interface TierSubscriptionDiscountConfig {
  percentage: number;
  /** @deprecated Superseded by categoryLimit. */
  serviceLimit: number;
  /** Number of subscription categories this tier can earn a discount on per month. */
  categoryLimit: number;
  /**
   * Most subscription cashback this tier can earn in a calendar month, in USD,
   * across all its categories together (Core $50, Prime $100, Ultra $200).
   * Optional because a backend from before the per-tier caps does not send it.
   */
  monthlyCap?: number;
  /** The same cap for a euro cardholder, in EUR. Absent on older backends. */
  monthlyCapEur?: number;
}

export interface SubscriptionDiscountCategory {
  key: string;
  label: string;
  merchants: string[];
}

export interface CashbackConfig {
  enabled: boolean;
  settlementDays: number;
  tier1: TierCashbackConfig;
  tier2: TierCashbackConfig;
  tier3: TierCashbackConfig;
}

export interface SubscriptionDiscountConfig {
  enabled: boolean;
  /** @deprecated Legacy flat service list; detection uses categories. */
  eligibleServices: string[];
  categories: SubscriptionDiscountCategory[];
  /**
   * Most cashback one payment on a grandfathered subscription can earn at the
   * old flat rate, in USD (Rewards Terms §6: capped at $50 per payment).
   * Category-rate charges are not capped per payment, only by each tier's
   * `monthlyCap`. The name is left from an earlier reading.
   */
  eligibleAmountCap: number;
  /** `eligibleAmountCap` for a euro cardholder, in EUR. Absent on older backends. */
  eligibleAmountCapEur?: number;
  tier1: TierSubscriptionDiscountConfig;
  tier2: TierSubscriptionDiscountConfig;
  tier3: TierSubscriptionDiscountConfig;
}

export interface FuseStakingConfig {
  /** Master switch for the "skip the line" FUSE tier unlock. */
  enabled: boolean;
  /** FUSE that must sit in the soFUSE vault to hold Prime. */
  tier2Amount: number;
  /** FUSE that must sit in the soFUSE vault to hold Ultra. */
  tier3Amount: number;
}

export interface ReferralConfig {
  recurringEnabled: boolean;
  boostEnabled: boolean;
  recurringPercentage: number;
  boostPercentage: number;
}

export interface PointsEarningConfig {
  cardSpendEnabled: boolean;
  swapEnabled: boolean;
  holdingFundsEnabled: boolean;
  /** Whether points accrue on the balance held on the card. */
  cardBalanceEnabled?: boolean;
  cardSpendPointsPerDollar: number;
  swapPointsPerDollar: number;
  /** Points per $1 of deposited funds, per HOUR. */
  holdingFundsMultiplier: number;
  /** Points per $1 of card balance held, per HOUR. */
  cardBalancePointsPerDollarPerHour?: number;
  /**
   * The vaults whose savings earn holding points (soUsd, soEth, soFuse, soEur, soBtc), and
   * soFuseLocked: soFUSE locked for a tier.
   */
  holdingFundsCountedVaults?: string[];
}

export interface FullRewardsConfig {
  /** Master switch: when false, all users are treated as Core for benefits. */
  tierSystemLive?: boolean;
  tiers: TierThresholds;
  points: PointsEarningConfig;
  cashback: CashbackConfig;
  subscriptionDiscount: SubscriptionDiscountConfig;
  fuseStaking: FuseStakingConfig;
  referral: ReferralConfig;
}

/** Products Solid charges a per-tier fee on. Mirrors the backend FeeProduct. */
export enum FeeProduct {
  SWAP = 'swap',
  FX = 'fx',
  /** Bank withdrawal. Stored under its original `offramp` name. */
  BANK_WITHDRAWAL = 'offramp',
  BANK_DEPOSIT = 'bank_deposit',
  /** Tokenised-equity trade, settled through CoW on mainnet. */
  STOCKS = 'stocks',
  /** Buy-crypto order through TransFi's card / local payment rails. */
  TRANSFI = 'transfi',
}

/** The fee rates the signed-in user currently pays, from their live tier. */
export interface ProductFeeRates {
  tier: number;
  tierName: string;
  /** Rate per product, as fractions. 0 means this user pays nothing. */
  rates: Record<FeeProduct, number>;
  /** Fees computing below this (USD) are not charged at all. */
  minChargeUsd: number;
  /**
   * Where an on-chain swap fee must be sent.
   *
   * Absent when the revenue wallet is unconfigured, which the client must treat
   * as "do not collect a swap fee": appending a transfer to a zero or guessed
   * address would burn the user's money.
   */
  revenueWalletAddress?: string;
}

/**
 * The one-time Rain onboarding fees, by product.
 *
 * The card and the virtual account are separate Rain onboardings, each with its
 * own Didit session and its own Rain review, so each is charged once and
 * separately. Paying for a card does not pay for an account.
 */
export enum OnboardingFeeProduct {
  RAIN_CARD = 'rain_card',
  RAIN_VIRTUAL_ACCOUNT = 'rain_virtual_account',
  /** The Solid Business pre-order: a purchase, not a gate, priced on its own. */
  BUSINESS_PREORDER = 'business_preorder',
}

/** What this user owes to open a Rain product, and whether they have paid. */
export interface OnboardingFeeQuote {
  product: OnboardingFeeProduct;
  /** The fee in USD. 0 means nothing is owed — the line is off, or exempt. */
  feeUsd: number;
  /** True when there is nothing left to pay: paid, or never owed. */
  satisfied: boolean;
  /** True when a payment is on record. */
  paid: boolean;
  paidAt?: string;
  /**
   * Where the fee must be sent.
   *
   * Absent when no treasury is configured, which the client must treat as "do
   * not build a transfer": paying a guessed address would burn the user's
   * money, and the backend would refuse the payment anyway.
   */
  treasuryAddress?: string;
  /** Chains a payment is accepted on, most-preferred first. */
  chainIds: number[];
}

export interface ConfirmOnboardingFeeParams {
  product: OnboardingFeeProduct;
  transactionHash: string;
  chainId: number;
}

/** What the user will pay on one specific amount. */
export interface ProductFeeQuote {
  product: FeeProduct;
  tier: number;
  tierName: string;
  percentage: number;
  feeAmountUsd: string;
  waiveReason?: string;
}

export interface RecordSwapFeeParams {
  transactionHash: string;
  baseAmountUsd: number;
  feeTokenAddress: string;
  feeTokenSymbol?: string;
  feeTokenAmount: string;
  /**
   * Raw amount the fee came out of, in the same token and unit.
   *
   * Lets the server derive the applied rate exactly from the two on-chain
   * amounts, with no price involved, and value the base itself.
   */
  baseTokenAmount?: string;
  feeAmountUsd: number;
  percentage?: number;
  /** Chain the swap ran on. Always Fuse — anything else goes through LI.FI. */
  chainId?: number;
}

export interface RecordStocksFeeParams {
  /** CoW order uid — the idempotency key, since one batch is one order. */
  orderUid: string;
  transactionHash?: string;
  baseAmountUsd: number;
  feeTokenAddress: string;
  feeTokenSymbol?: string;
  feeTokenAmount: string;
  /**
   * Raw amount the fee came out of, in the same token and unit.
   *
   * Lets the server derive the applied rate exactly from the two on-chain
   * amounts, with no price involved, and value the base itself.
   */
  baseTokenAmount?: string;
  feeAmountUsd: number;
  percentage?: number;
}

export enum LifiOrder {
  FASTEST = 'FASTEST',
  CHEAPEST = 'CHEAPEST',
}

export interface GetLifiQuoteParams {
  fromAddress: string;
  fromChain: number;
  fromToken?: string;
  fromAmount: bigint;
  toAddress: string;
  toChain?: number;
  toToken?: string;
  order?: LifiOrder;
}

export interface LifiQuoteResponse {
  id: string;
  type: string;
  tool: string;
  action: {
    fromToken: {
      address: string;
      chainId: number;
      decimals: number;
      symbol: string;
    };
    toToken: {
      address: string;
      chainId: number;
      decimals: number;
      symbol: string;
    };
    fromAmount: string;
    toAmount: string;
  };
  estimate: {
    approvalAddress: string;
    fromAmount: string;
    toAmount: string;
    toAmountMin: string;
    feeCosts: any[];
    gasCosts: any[];
  };
  transactionRequest: {
    from: string;
    to: string;
    data: Hex;
    value: bigint;
    gasLimit: bigint;
    gasPrice: bigint;
  };
}

export enum LifiStatus {
  PENDING = 'PENDING',
  DONE = 'DONE',
  FAILED = 'FAILED',
}

export interface LifiStatusResponse {
  status: LifiStatus;
  substatusMessage: string;
  sending: {
    amount: string;
  };
  receiving: {
    amount: string;
  };
}

export interface SignupUser {
  username: string;
  inviteCode?: string;
}

export interface LocalTransactionDetails {
  amount: string;
  currency: string;
  exchange_rate: string;
}

export interface CryptoTransactionDetails {
  from_address: string;
  to_address: string;
  tx_hash: string;
  chain: string;
}

/** Fee categories the card can charge. Swaps are not one: they happen off-card. */
export enum CardFeeCategory {
  /** Purchase that settled in a currency other than the card's own. */
  FX = 'fx',
  /** Funds moved off the card. */
  OFF_RAMP = 'offramp',
  /** Purchase paid with Credit. Added to the debt it opened, not to its amount. */
  CREDIT_SPEND = 'credit_spend',
}

export enum CardFeeStatus {
  Pending = 'Pending',
  Charged = 'Charged',
  Failed = 'Failed',
  PermanentlyFailed = 'PermanentlyFailed',
  /** Nothing was owed — see `waive_reason`. */
  Waived = 'Waived',
}

export enum CardFeeWaiveReason {
  /** The user's tier pays 0% here (Ultra, or a zeroed rate). */
  TierFree = 'TierFree',
  /** The fee rounded below the minimum worth charging. */
  BelowMinimum = 'BelowMinimum',
  /** The fee program, or this category, is switched off. */
  Disabled = 'Disabled',
}

/**
 * A fee applied to a card transaction.
 *
 * Waived fees are returned too: "FX fee — waived on Ultra" is where the tier
 * pays for itself, and hiding the $0 line would make the fee look like it
 * appeared out of nowhere if the user ever drops a tier.
 */
export interface CardTransactionFee {
  category: CardFeeCategory | string;
  /** Ready-to-show label from the backend, e.g. "FX fee". */
  label: string;
  /** USD, 2dp. "0.00" when waived. */
  amount: string;
  currency: string;
  /** Rate applied as a fraction (0.0099 = 0.99%). */
  percentage: number;
  status: CardFeeStatus | string;
  waive_reason?: CardFeeWaiveReason | string;
  /** Tier the fee was rated at: 'core' | 'prime' | 'ultra'. */
  tier: string;
}

export enum CardTransactionCategory {
  ADJUSTMENT = 'adjustment',
  PURCHASE = 'purchase',
  REFUND = 'refund',
  WITHDRAWAL = 'withdrawal',
  CRYPTO_FUNDING = 'crypto_funding',
  CRYPTO_WITHDRAWAL = 'crypto_withdrawal',
}

/**
 * What our backend's own ledger knows about a card transaction, beyond what the
 * issuer reports.
 *
 * Only present for cards that spend against savings rather than a prefunded
 * balance (Wirex): the issuer settles from its Master Account and we reimburse it
 * by pulling soUSD from the user's Safe on Fuse. That pull is the transaction the
 * user's own money actually went through, and the issuer has no record of it.
 */
export interface CardSpendDetails {
  /** Hash of the soUSD pull (a debit) or refund (a credit), on Fuse. */
  sweep_tx_hash?: string;
  /** Chain the sweep settled on. Fuse (122) — NOT the issuer's chain. */
  chain_id?: number;
  /** soUSD moved, as a decimal string. */
  so_usd_amount?: string;
  /** USD per soUSD share used to size the claim. */
  so_usd_rate?: number;
  /** The transaction converted to USD. */
  usd_amount?: number;
  /** USD per unit of the transaction currency (1 for USD). */
  usd_rate?: number;
  /** `held` | `settled` | `released` | `failed` — where the claim stands. */
  state?: string;
  settled_at?: string;
  decline_reason?: string;
  /**
   * What Wirex billed the card, as the decimal string it sent: "18.75". Not the
   * receipt total when the merchant charged in something else — a BRL shop is
   * billed to a euro card in euros — which is why the declined receipt compares
   * this, not `amount`, with what the card can spend.
   */
  card_amount?: string;
  /** ISO 4217 of {@link card_amount}. */
  card_currency?: string;
  /**
   * The refund leg, when this transaction has one.
   *
   * Separate from the fields above because those describe the *purchase* — what
   * left the Safe and how the claim stands. A refund is its own movement in the
   * opposite direction, with its own hash and its own arithmetic.
   */
  refund?: CardRefundDetails;
}

/**
 * What came back on a refunded transaction, and why it is not the round number
 * the merchant quoted.
 *
 * The cashback the purchase earned is withheld from the refund — a refunded
 * purchase was never a purchase, so the reward comes back with the money. That
 * is correct and also invisible: the shop says it refunded $40 and $38.80
 * arrives. These three figures are what makes the shortfall explainable on the
 * receipt instead of in a support ticket.
 */
export interface CardRefundDetails {
  /** `pending` | `paid` | `failed` — where the refund payout stands. */
  status: string;
  /** What the refund is worth before anything is withheld, in USD. */
  gross_usd: number;
  /** Cashback withheld from it, in USD. Absent when nothing was withheld. */
  cashback_deducted_usd?: number;
  /** What actually reached the Safe, or will. `gross_usd` minus the deduction. */
  paid_usd: number;
  /** The transfer that paid it. Absent until it lands. */
  tx_hash?: string;
  /**
   * Chain the refund was paid on: Base (8453) from the Card Refund Payout Wallet,
   * Fuse (122) for refunds paid before it. NOT the issuer's chain.
   */
  chain_id?: number;
  /** `USD` (paid in USDC) or `EUR` (paid in EURC). Absent on refunds paid on Fuse. */
  payout_currency?: string;
  /**
   * Tokens sent, as an exact decimal string in `payout_currency` units ("15",
   * "38.8"). A token amount: read it with `parseUnits`, never `parseFloat`.
   * Absent on refunds paid on Fuse.
   */
  payout_token_amount?: string;
  /** One sentence explaining the deduction, when there is one to explain. */
  note?: string;
}

export interface CardTransaction {
  id: string;
  card_account_id: string;
  customer_id: string;
  category: CardTransactionCategory;
  amount: string;
  currency: string;
  status: string;
  description: string;
  posted_at: string;
  authorized_at: string;
  crypto_transaction_details?: CryptoTransactionDetails;
  /**
   * The other side of a refund. On a `refund` row, the purchase it gave money
   * back for; on a purchase, the refund row that gave money back for it. See
   * `getRefundedPurchaseId` and `getPurchaseRefundId`.
   */
  related_transaction_ids: string[];
  billing_amount?: string;
  merchant_category_code?: string;
  merchant_name?: string;
  merchant_location?: string;
  merchant_city?: string;
  merchant_country?: string;
  local_transaction_details?: LocalTransactionDetails;
  /**
   * What the transaction was worth in USD, when `currency` is not already a
   * dollar. The opposite of `local_transaction_details`: that is a USD card
   * reporting a foreign charge, this is a foreign charge reported in USD.
   */
  usd_amount?: string;
  declined_reason?: string;
  /**
   * A merchant category already written as a label ("Online Shopping"), for
   * issuers that name the category instead of sending a numeric MCC. Wirex does;
   * `getMerchantCategory` has nothing to resolve there, so this is shown instead.
   */
  merchant_category_label?: string;
  /**
   * How much of this transaction has been refunded, when the issuer models a
   * refund as a credit on the original transaction rather than a separate one
   * (Wirex does).
   *
   * When the purchase is linked to a refund row (`related_transaction_ids`),
   * `amount` is the full charge and the refund row shows the money coming back.
   * Without a link `amount` is net of the refund, which is how the backend sent
   * it before it split refunds out.
   */
  refunded_amount?: string;
  /** Fees applied to this transaction. Absent when none were evaluated. */
  fees?: CardTransactionFee[];
  /**
   * Our ledger's view of the same transaction. Returned by the single-transaction
   * read only, so it is available on the detail screen and not in the list.
   */
  spend_details?: CardSpendDetails;
  /**
   * Card credit this purchase used (Wirex only). Absent when none was used,
   * and on backends that predate card credit.
   */
  card_credit?: CardTransactionCardCredit;
  /**
   * Made on a card the user has since moved off — their USD Rain card, retired
   * when they moved to the Wirex card. The backend lists these after the current
   * card's history so a card switch no longer hides them. The row is in the old
   * card's own currency and was issued by Rain, so Wirex-only handling (the
   * "Not enough to pay" decline card) does not apply to it.
   */
  previous_card?: boolean;
}

/** What the activity surfaces need to render a fee, derived from `fees`. */
export interface CardFeeInfo {
  /** Signed display amount, e.g. "-$0.99". "Free" when waived. */
  amount: string;
  /** Row label, e.g. "FX fee". */
  label: string;
  /** True when nothing was charged. */
  isWaived: boolean;
  /** True while the charge is still owed (pending or being retried). */
  isPending: boolean;
  /** "0.99%" — the rate the fee was charged at. Empty when waived. */
  rate: string;
  /** Explains a waived fee, e.g. "Waived on Ultra". */
  waivedNote?: string;
}

export interface CardTransactionsResponse {
  page: number;
  count: number;
  total_pages: number;
  total_count: number;
  page_size: number;
  pagination_token?: string;
  data: CardTransaction[];
}

export enum PromiseStatus {
  PENDING = 'pending',
  FULFILLED = 'fulfilled',
  REJECTED = 'rejected',
}

export interface LeaderboardUser {
  id: string;
  walletAddress: string;
  points: number;
  leaderboardPosition: number;
  walletAgeInDays?: number;
}

/** The points season a leaderboard ranks. */
export interface LeaderboardSeason {
  id: string;
  name: string;
  startAt: string | null;
}

export interface LeaderboardResponse {
  users: LeaderboardUser[];
  /**
   * Set while the leaderboard ranks a points season: `points` are then the
   * season's points. Null, or absent on an older backend, for all-time points.
   */
  season?: LeaderboardSeason | null;
}

/** Points Season 2: points per $1 per day held, per balance. */
export interface PointsProgramBalanceRates {
  /** USD Yield (soUSD). */
  usd: number;
  /** EUR Yield (soEUR). */
  eur: number;
  /** BTC vault. */
  btc: number;
  /** ETH vault. */
  eth: number;
  /** FUSE in Earn, not locked. */
  fuse: number;
  lockedFuse: number;
  /** What the user borrowed through Credit. */
  creditBorrowed: number;
  /** Balance left on the card. */
  idleCardBalance: number;
  /**
   * Stock savings vaults (soAAPL…). Absent from a backend that does not read
   * stocks held yet.
   */
  stocksVault?: number;
  /** Stock tokens (AAPLc…) in the wallet. Absent like {@link stocksVault}. */
  stocksWallet?: number;
}

export type PointsProgramBonusKey =
  | 'card'
  | 'firstDeposit'
  | 'firstSwap'
  | 'firstStock'
  | 'firstEarnDeposit'
  | 'firstAiApiCall';

/**
 * How points are earned for the signed-in user (`GET /rewards/v1/points/program`).
 *
 * While `live` is false the Season 1 rules still apply: `legacy` holds their
 * rates, and `season` (when set) is a season that is announced but has not
 * started yet. A rate of 0 means that source earns nothing.
 */
export interface PointsProgramView {
  /** Season rules are in force now. */
  live: boolean;
  /** A season is announced and starts later. */
  scheduled: boolean;
  /** Null when no season is set up. */
  season: { id: string; name: string; startAt: string | null; endAt: string | null } | null;
  rates: {
    cardSpendPerUsd: number;
    cardSpendFuseCashbackPerUsd: number;
    /** Swaps, stock buys included. */
    swapPerUsd: number;
    /** Swap volume per day that earns points; 0 = no cap. */
    swapDailyCapUsd: number;
    aiApiPerUsd: number;
    membershipPerUsd: number;
    balances: PointsProgramBalanceRates;
  };
  /** Season 1 rates: what applies while `live` is false. */
  legacy: {
    cardSpendPerUsd: number;
    swapPerUsd: number;
    holdingPerUsdPerHour: number;
    cardBalancePerUsdPerHour: number;
  };
  multipliers: { prime: number; ultra: number };
  /** 1 Core, 2 Prime, 3 Ultra. */
  myTier: 1 | 2 | 3;
  /** What the user's own activity and balance points are multiplied by. */
  myMultiplier: number;
  referral: {
    recurringEnabled: boolean;
    /** Fraction of friends' points, e.g. 0.1. */
    recurringShare: number;
    boostEnabled: boolean;
    /** Fraction, e.g. 0.1. */
    boostShare: number;
    /** The friend's boost lasts this many days after they sign up. */
    boostWindowDays: number;
  };
  bonuses: { key: PointsProgramBonusKey; points: number; earned: boolean }[];
  /** Points earned since the season started (0 before). */
  seasonPoints: number;
  /** All-time points. */
  totalPoints: number;
}

export interface ActivityEventMetadata {
  description: string;
  source: string;
}

export interface ActivityEvent {
  clientTxId: string;
  title: string;
  shortTitle?: string;
  timestamp: string;
  type: TransactionType;
  status: TransactionStatus;
  amount: string;
  symbol: string;
  chainId?: number;
  hash?: string;
  userOpHash?: string;
  fromAddress?: string;
  toAddress?: string;
  url?: string;
  requestId?: Hex;
  sourceDepositInstructions?: SourceDepositInstructions;
  metadata?: Record<string, any>;
  deleted?: boolean;
  deletedAt?: string;
  failureReason?: string;
  /** When the backend last wrote this row (ISO). Orders two copies of it. */
  updatedAt?: string;
}

export interface ActivityEvents {
  docs: ActivityEvent[];
  hasNextPage: boolean;
  hasPrevPage: boolean;
  limit: number;
  nextPage: number | null;
  page: number;
  pagingCounter: number;
  prevPage: number | null;
  totalDocs: number;
  totalPages: number;
}

export interface UpdateActivityEvent {
  status?: TransactionStatus;
  hash?: string;
  url?: string;
  userOpHash?: string;
  metadata?: Record<string, any>;
}

// Sync activities from Blockscout
export interface SyncActivitiesOptions {
  chainIds?: number[];
  direction?: 'from' | 'to' | 'all';
  type?: 'token' | 'native' | 'all';
}

export interface SyncActivitiesResponse {
  synced: number;
  skipped: number;
  errors: number;
  message: string;
}

export interface VaultBreakdown {
  name: string;
  title?: string;
  type: string;
  image?: string;
  link?: string;
  expiryDate: string;
  amountUSD: number;
  allocation: number;
  effectivePositionAPY: number;
  positionMaxAPY: number;
  risk: string;
  chain: string;
}

// Card Details Reveal Types
export interface EphemeralKeyResponse {
  ephemeral_key: string;
}

export interface CardDetailsRevealResponse {
  card_number: string;
  card_security_code: string;
  expiry_date: string;
}

export interface ClientNonceData {
  clientSecret: string;
  clientTimestamp: number;
  nonce: string;
}

// Stargate API interfaces
export interface StargateQuoteParams {
  srcToken: string;
  srcChainKey: string;
  dstToken: string;
  dstChainKey: string;
  srcAddress: string;
  dstAddress: string;
  srcAmount: string;
  dstAmountMin: string;
}

export interface StargateTransaction {
  data: string;
  to: string;
  value: string;
  from: string;
}

export interface StargateStep {
  type: string;
  sender: string;
  chainKey: string;
  transaction: StargateTransaction;
}

export interface StargateFee {
  token: string;
  chainKey: string;
  amount: string;
  type: string;
}

export interface StargateDuration {
  estimated: number;
}

export interface StargateQuote {
  route: string;
  error: string | null;
  srcAmount: string;
  dstAmount: string;
  srcAmountMax: string;
  dstAmountMin: string;
  srcToken: string;
  dstToken: string;
  srcAddress: string;
  dstAddress: string;
  srcChainKey: string;
  dstChainKey: string;
  dstNativeAmount: string;
  duration: StargateDuration;
  fees: StargateFee[];
  steps: StargateStep[];
}

export interface StargateQuoteResponse {
  quotes: StargateQuote[];
}

export type MerklRewards = Reward['rewards'];
export type MerklReward = MerklRewards[0];

export enum ActivityGroup {
  HEADER = 'header',
  TRANSACTION = 'transaction',
}

export interface APYs {
  allTime: number;
  /** The trailing day, annualised. Absent on older analytics APIs. */
  oneDay?: number;
  sevenDay: number;
  fifteenDay: number;
  thirtyDay: number;
  /**
   * When the vault's rate history starts (ISO 8601): about when it was
   * deployed. Null without history; absent on older analytics APIs.
   */
  firstRateAt?: string | null;
}

/**
 * The stock vaults, keyed by their lowercase ticker like every other vault. 0 until a vault
 * has a rate history, and absent on an API that does not know it yet: both read as "no APY".
 */
type StockVaultAPYs<T> = Partial<Record<StockVaultType, T | null>>;

export interface TotalAPYResponse extends StockVaultAPYs<number> {
  usdc: number;
  fuse: number;
  eth: number;
  /** soEURC. 0 until the vault earns (absent or null on older APIs) — all read as "no APY". */
  eur?: number | null;
  /** soBTC. Absent or null until the analytics API reports it: read as "no APY". */
  btc?: number | null;
}

export interface APYsByAsset extends StockVaultAPYs<APYs> {
  usdc: APYs;
  fuse: APYs;
  eth: APYs;
  /** soEURC. Zeroes until the vault earns; absent or null on older APIs. Both read as "no APY". */
  eur?: APYs | null;
  /** soBTC. Absent or null until the analytics API reports it: read as "no APY". */
  btc?: APYs | null;
}

export interface HistoricalAPYPoint {
  time: string;
  value: number;
}

export interface ChartPayload {
  time: number | string;
  value: number;
}

export interface SwapTokenRequest {
  chainId?: number;
  isActive?: boolean;
  isFeatured?: boolean;
  symbol?: string;
  address?: string;
  limit?: number;
  offset?: number;
}

export interface SwapTokenResponse {
  _id: string;
  name: string;
  address: string;
  symbol: string;
  decimals: number;
  chainId: number;
  logoURI?: string;
  isActive: boolean;
  displayOrder?: number;
  isFeatured: boolean;
  commonId?: string;
  tokenId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AddressBookRequest {
  name?: string;
  walletAddress: string;
  skip2fa?: boolean;
  /** Cross-chain send destination the contact was saved with (exchange id). */
  exchange?: string;
  /** Network the contact receives on, as a chain id. */
  chainId?: number;
  /** Token symbol the contact receives, e.g. "USDC". */
  token?: string;
}

export interface AddressBookResponse {
  name?: string;
  walletAddress: string;
  skipped2faAt?: Date;
  exchange?: string;
  chainId?: number;
  token?: string;
}

/** An address the feed can name without a contact (`GET /address-book/known`). */
export interface KnownAddressResponse {
  /** Lowercased. */
  address: string;
  /** "your wallet", "Solid Cashback", … — read into "Received from …" / "Sent to …". */
  name: string;
  kind: 'own' | 'solid';
}

export type AgentSummary = {
  agentEoaAddress?: string;
};

export type AgentApiKeySummary = {
  id: string;
  prefix: string;
  name?: string;
  createdAt: string;
  lastUsedAt?: string;
  revokedAt?: string;
};

export type GenerateAgentApiKeyResponse = AgentApiKeySummary & { key: string };

/**
 * Envelope returned by the Turnkey SDK's `stampX` methods. `body` is the
 * exact stringified bytes the SDK signed — we MUST forward it verbatim;
 * re-serializing on the server changes key order and breaks the stamp.
 */
export type SignedTurnkeyRequest = {
  url: string;
  body: string;
  stamp: { stampHeaderName: string; stampHeaderValue: string };
};

export type ProvisioningActivity = {
  url: string;
  body: Record<string, unknown>;
};

export type ProvisioningInitResponse = {
  provisioningId: string;
  subOrganizationId: string;
  /**
   * Set when the agent's wallet path was already derived in Turnkey from a
   * prior failed provisioning attempt. The `activity` in this case is the
   * createUsers body — the client should skip the wallet-account stamp.
   */
  agentEoaAddress?: string;
  activity: ProvisioningActivity;
};

export type ProvisioningStepInput = {
  provisioningId: string;
  signed: SignedTurnkeyRequest;
};

export interface WhatsNewStep {
  /** The slide's image, or its video's poster. */
  imageUrl: string;
  /** A short line over the title, e.g. "Spend your crypto". */
  eyebrow?: string;
  /** A few seconds of muted loop, played in place of the image. */
  videoUrl?: string;
  videoDurationSec?: number;
  title: string;
  text: string;
  buttonLabel?: string;
  buttonLink?: string;
}

/**
 * `carousel` is the step popup (image, title, text, button per step). `single`
 * is one image or one short video with no card around it. Popups saved before
 * `format` existed have none and are carousels.
 */
export type WhatsNewFormat = 'carousel' | 'single';

/** How a single shows on a phone. From `md` up it is always a popup. */
export type WhatsNewPresentation = 'popup' | 'drawer';

export interface WhatsNewMedia {
  type: 'image' | 'video';
  url: string;
  /** Intrinsic pixel size, so the media is laid out before it loads. */
  width: number;
  height: number;
  /** Read out by screen readers. */
  alt: string;
  /** Video only: shown until the first frame, and instead of a video that can't play. */
  posterUrl?: string;
  durationSec?: number;
  /** Video only: whether to offer the sound button. */
  hasAudio?: boolean;
}

export interface WhatsNew {
  _id: string;
  /** Admin label, sent with the analytics events. */
  name?: string;
  format?: WhatsNewFormat;
  presentation?: WhatsNewPresentation;
  media?: WhatsNewMedia;
  /** Opened when the media is tapped: `/path` in the app, `https://` in the browser. */
  link?: string;
  steps: WhatsNewStep[];
  isActive: boolean;
  showOnLoad: boolean;
  createdAt: string;
}

export interface PromotionsBannerPlatforms {
  web: boolean;
  android: boolean;
  ios: boolean;
}

export interface PromotionsBannerItem {
  imageURL: string;
  mobileImageURL?: string;
  slug: string;
  sort: number;
  link?: string;
  platforms?: PromotionsBannerPlatforms;
  /**
   * Native app version gate set in the admin dashboard, e.g. '>=2.0.0' (that
   * build and every newer one) or '1.0.12' (only that build). Absent means
   * every version. Web ignores it — it always serves the latest build.
   */
  version?: string;
  /**
   * Pathname the banner is scoped to, e.g. '/' (home/wallet) or '/savings'.
   * Absent means every page.
   */
  page?: string;
}

export type PromotionsBannerResponse = PromotionsBannerItem[];

// SSE Activity Stream Types
export interface SSEPingData {
  timestamp: number;
}

export interface SSEActivityData {
  event: 'created' | 'updated' | 'deleted';
  userId: string;
  activity: ActivityEvent;
  timestamp: number;
}

export type BalanceChangeType =
  | 'deposit'
  | 'withdrawal'
  | 'transfer_in'
  | 'transfer_out'
  | 'swap'
  | 'bonus';

export interface SSEBalanceUpdateData {
  event: 'balance_update';
  userId: string;
  balance: {
    shouldRefetch: true;
    changeType: BalanceChangeType;
    triggerActivityId?: string;
  };
  timestamp: number;
}

export type SSEEventData =
  | { type: 'ping'; data: SSEPingData }
  | { type: 'activity'; data: SSEActivityData }
  | { type: 'balance_update'; data: SSEBalanceUpdateData };

// SSE Connection States
export type SSEConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'error';

// Webhook Status Types
export interface WebhookStatus {
  registered: boolean;
  registeredChains: number[];
  registeredAt: Date | null;
  availableChains: number[];
}

export interface EnsureWebhookResponse {
  success: boolean;
  alreadySubscribed: boolean;
  registeredChains: number[];
  failedChains: number[];
  message: string;
}

export type DepositMethod =
  | 'wallet'
  | 'deposit_directly'
  | 'credit_card'
  | 'bank_transfer'
  | 'buy_crypto';

// -----------------------------------------------------------------------------
// TransFi buy-crypto onramp
// -----------------------------------------------------------------------------

/** Buy-crypto gating status returned by GET /accounts/v1/transfi/status. */
export type TransfiBuyCryptoStatus = 'ready' | 'can_share' | 'needs_kyc' | 'pending' | 'rejected';

export interface TransfiStatusResponse {
  status: TransfiBuyCryptoStatus;
  transfiKycStatus?: string;
  reasons?: string[];
  /**
   * Whether TransFi will let the user verify through its hosted KYC.
   *
   * On `rejected`, false for compliance rejections, where retrying is
   * pointless — the screen offers a retry only when this is true. On
   * `can_share`, true once a TransFi profile exists, which is what lets a share
   * that keeps being refused offer the hosted flow instead of looping.
   */
  canRetryKyc?: boolean;
  /**
   * On `needs_kyc`, the identity provider this user's jurisdiction routes to.
   * Resolved from the backend's country rules; the client's own country signal
   * (from the geo store) takes precedence when it has one.
   */
  kycProvider?: KycProvider;
  /**
   * On `needs_kyc` and `can_share`: the country (alpha-2) the user's TransFi
   * profile would be opened under, when TransFi doesn't serve it. For a
   * verified user that is where their verification says they live, not their
   * ID document's country. When it is set, the flow shows "not available in
   * your country" instead of starting a share or a verification that can only
   * be refused. The status is left as it is for builds that don't read this.
   */
  unsupportedCountry?: string;
}

/**
 * Result of POST /transfi/kyc/retry: the gating status, plus the hosted KYC page
 * to open when TransFi granted one.
 */
export interface TransfiKycRetryResponse extends TransfiStatusResponse {
  kycUrl?: string;
}

/** A TransFi KYC level above basic screening, each with its own hosted page. */
export type TransfiKycLevel = 'standard' | 'advanced';

/**
 * Result of POST /transfi/kyc/upgrade: TransFi's page for the next KYC level, or
 * `pending` when TransFi is already reviewing a submission for it. `level` can
 * be `standard` when `advanced` was asked for — TransFi only opens the advanced
 * level once standard is approved.
 */
export interface TransfiKycUpgradeResponse {
  level: TransfiKycLevel;
  status: 'started' | 'pending';
  kycUrl?: string;
}

/**
 * Address/phone a user fills in to unblock TRANSFI_PROFILE_DATA_INCOMPLETE.
 * Only the fields they were told were missing need to be sent.
 */
export interface TransfiProfileInput {
  street?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  /** National number, digits only. */
  phone?: string;
  /** Calling code, e.g. '+972'. */
  phoneCode?: string;
}

export interface TransfiPaymentMethodOption {
  paymentCode: string;
  paymentName?: string;
  paymentType?: string;
  logo?: string;
  minAmount?: number;
  maxAmount?: number;
}

export interface TransfiCurrencyOption {
  currency: string;
  logoUrl?: string;
}

export interface TransfiPaymentConfig {
  currencies: TransfiCurrencyOption[];
  defaultCurrency: string;
  tokenSymbol: string;
  tokenLogo?: string;
  /** Chain the bought USDC is delivered on, e.g. 'Base'. */
  tokenNetwork?: string;
  /**
   * Which delivery route the purchase takes: 'card_funding' straight onto a Rain
   * card, 'card_direct_deposit' to a Wirex cardholder's card deposit address
   * (from where the direct-deposit pipeline carries it to their Safe on Fuse),
   * 'safe' when there is no card to fund.
   */
  destinationType?: 'card_funding' | 'card_direct_deposit' | 'safe';
}

export interface TransfiQuote {
  fiatCurrency: string;
  cryptoCurrency: string;
  usdcAmount: string;
  paymentCode: string;
  exchangeRate?: number;
  totalFee?: number;
  fiatAmount?: number;
  minLimit?: number;
  maxLimit?: number;
}

export interface TransfiFeeData {
  depositAmount?: number;
  withdrawAmount?: number;
  exchangeRate?: number;
  totalFee?: number;
  [key: string]: unknown;
}

export interface TransfiCreateOrderResponse {
  orderId: string;
  payUrl?: string;
  status: string;
  feeData?: TransfiFeeData;
}

export type TransfiOrderPhase = 'pending_payment' | 'processing' | 'completed' | 'failed';

export interface TransfiOrderStatusResponse {
  /** On-chain hash of the USDC delivery, once the asset has settled. */
  txnHash?: string;
  orderId: string;
  status: string;
  phase: TransfiOrderPhase;
  usdcAmount: string;
  fiatCurrency: string;
  feeData?: TransfiFeeData;
}

// ---------------------------------------------------------------------------
// Cash-out (TransFi offramp) — mirrors transfi-cashout.interface.ts
// ---------------------------------------------------------------------------

export type TransfiPayoutFieldType = 'text' | 'number' | 'email' | 'phone' | 'select';

/** One field a payout method needs, with the rules the backend checks it against. */
export interface TransfiPayoutField {
  key: string;
  label: string;
  type: TransfiPayoutFieldType;
  required: boolean;
  minLength?: number;
  maxLength?: number;
  /** TransFi's regex, checked after normalisation. */
  pattern?: string;
  options?: { value: string; label: string }[];
  description?: string;
  /** Pre-filled from the verified profile. */
  value?: string;
  /** The account holder — shown read-only; the server always uses the verified value. */
  locked?: boolean;
}

/** How a cash-out reaches the user: into a bank account, or a mobile wallet. */
export type TransfiCashoutMethodType = 'bank' | 'mobile_money';

/** A payout method as the currency list shows it. */
export interface TransfiCashoutMethodSummary {
  paymentCode: string;
  name: string;
  type: TransfiCashoutMethodType;
}

/** A payout currency with the country it belongs to and how it can be paid. */
export interface TransfiCashoutCurrency extends TransfiCurrencyOption {
  /** Country or zone (EUR → Eurozone); absent for a code the server can't name. */
  country?: string;
  /** Absent when TransFi wouldn't list them; the method step then loads them. */
  methods?: TransfiCashoutMethodSummary[];
}

export interface TransfiCashoutPaymentMethod {
  paymentCode: string;
  paymentName?: string;
  /** 'bank_transfer', 'local_wallet'… */
  paymentType?: string;
  /** `paymentType` read as bank or mobile money. Absent from an older server. */
  type?: TransfiCashoutMethodType;
  logo?: string;
  /** Fiat limits as TransFi lists them on the method. */
  minAmount?: number;
  maxAmount?: number;
  fields: TransfiPayoutField[];
}

export interface TransfiCashoutConfig {
  currencies: TransfiCashoutCurrency[];
  defaultCurrency?: string;
  tokenSymbol: string;
  tokenNetwork: string;
  /** Chain the USDC is sent from. */
  chainId: number;
}

export interface TransfiCashoutQuote {
  usdcAmount: string;
  fiatCurrency: string;
  paymentCode: string;
  fiatAmount?: number;
  exchangeRate?: number;
  totalFee?: number;
  /** USDC limits for this corridor. */
  minLimit?: number;
  maxLimit?: number;
}

/** How much USDC one cash-out may send through a payout method. */
export interface TransfiCashoutLimits {
  minLimit: number;
  maxLimit: number;
}

/** Where to send the USDC for an opened cash-out. Only ever read from the backend. */
export interface TransfiCashoutDepositInstructions {
  orderId: string;
  status: string;
  depositAddress: string;
  depositAmount: string;
  tokenSymbol: string;
  depositNetwork: string;
  chainId: number;
  fiatCurrency: string;
  fiatAmount?: number;
  feeData?: TransfiFeeData;
  payoutLabel: string;
}

// -----------------------------------------------------------------------------
// Scan to Pay (TransFi QR payouts). Mirrors the backend's client-facing types in
// transfi/interfaces/transfi-qr-pay.interface.ts.
// -----------------------------------------------------------------------------

/** A coin a chain takes for Scan to Pay, as the config lists it. */
export interface QrPayTokenOption {
  symbol: string;
  address: string;
  decimals: number;
}

/** `GET /transfi/qr-pay/config`. */
export interface QrPayConfig {
  /** Currencies Scan to Pay is open in, with the rail's name ("PIX"). */
  currencies: { currency: string; rail: string; country?: string }[];
  /**
   * Chains a payment can be sent from, in order of preference. `tokens`: the
   * coins taken there, in the order to try them (USDC, then USDT); a server
   * without it takes only `tokenSymbol`.
   */
  chains: { chainId: number; tokenSymbol: string; tokens?: QrPayTokenOption[] }[];
  quoteTtlSeconds: number;
}

/** `POST /transfi/qr-pay/decode`: a scanned code, read by TransFi. */
export interface QrPayDecodeResult {
  decodeId: string;
  currency: string;
  rail: string;
  merchantName?: string;
  bankName?: string;
  /** Set when the code fixes the amount (a dynamic code): no amount step. */
  fixedAmount?: string;
}

/** `POST /transfi/qr-pay/quote`: what the merchant gets and the dollars it costs. */
export interface QrPayQuote {
  quoteId: string;
  currency: string;
  /** What the merchant receives, in major units. */
  localAmount: string;
  /** What the user sends, in dollars: paid in USDC or USDT, 1:1. */
  usdcAmount: string;
  exchangeRate?: number;
  totalFee?: number;
  /** ISO time after which the quote can't open a payment. */
  expiresAt: string;
}

/**
 * Where a payment is, from the user's side. awaiting_funds, funded and paying
 * all read "Paying…"; paid, refunded and expired are final.
 */
export type QrPayPhase =
  | 'awaiting_funds'
  | 'funded'
  | 'paying'
  | 'paid'
  | 'refunding'
  | 'refunded'
  | 'expired';

/** `POST /transfi/qr-pay/payments` and `GET …/payments/:id`. */
export interface QrPayPayment {
  paymentId: string;
  phase: QrPayPhase;
  currency: string;
  localAmount: string;
  merchantName?: string;
  bankName?: string;
  /** Exactly what to send, in `tokenSymbol`. */
  usdcAmount: string;
  chainId: number;
  /** "USDC" or "USDT". Unset from a server that only takes USDC. */
  tokenSymbol?: string;
  tokenAddress: string;
  /** Where to send it. Only ever read from this response. */
  collectAddress: string;
  fundingDeadline: string;
  fundingTxHash?: string;
  /** Present while a reported transfer couldn't be confirmed yet. */
  fundingError?: string;
  /** TransFi's order id: the reference on the receipt. */
  orderId?: string;
  refundReason?: string;
  refundAmount?: string;
  refundTxHash?: string;
  failureCode?: string;
  createdAt: string;
  paidAt?: string;
}

export type TransfiCashoutPhase =
  | 'awaiting_deposit'
  | 'processing'
  | 'completed'
  | 'expired'
  | 'failed';

export interface TransfiCashoutOrderStatus {
  orderId: string;
  status: string;
  phase: TransfiCashoutPhase;
  usdcAmount: string;
  depositAmount: string;
  fiatCurrency: string;
  fiatAmount?: number;
  paymentName?: string;
  payoutLabel: string;
  depositTxHash?: string;
  failureCode?: string;
  failureMessage?: string;
}

export interface VaultDepositConfig {
  methods: DepositMethod[];
  supportedChains: number[];
  supportedTokens: string[];
}

export interface Vault {
  name: string;
  type: VaultType;
  vaultToken: string;
  icon: AssetPath;
  decimals: number;
  vaults: {
    address: Address;
    chainId: number;
  }[];
  minimumAmount: string;
  depositConfig?: VaultDepositConfig;
  isComingSoon?: boolean;
  vaultName: string;
}

export enum VaultType {
  FUSE = 'fuse',
  USDC = 'usdc',
  ETH = 'eth',
  /** soEURC on Base. Held and shown in EUR — never converted into a USD total. */
  EUR = 'eur',
  /**
   * soBTC: WBTC on Ethereum and on Base, one share on Base. Earns and is shown in BTC; its
   * dollar value is BTC × the BTC price.
   */
  BTC = 'btc',
  // The stock vaults on Base, one per Coinbase tokenized stock, valued in USD like the
  // stock. Their values are the lowercase tickers the backend keys their APY by. See
  // `constants/stockVaults`, which every per-vault detail of theirs comes from.
  AAPL = 'aapl',
  NVDA = 'nvda',
  AMZN = 'amzn',
  MSFT = 'msft',
  META = 'meta',
  TSLA = 'tsla',
  GOOGL = 'googl',
  SPCX = 'spcx',
  ANT = 'ant',
}

/** A stock vault's type. */
export type StockVaultType =
  | VaultType.AAPL
  | VaultType.NVDA
  | VaultType.AMZN
  | VaultType.MSFT
  | VaultType.META
  | VaultType.TSLA
  | VaultType.GOOGL
  | VaultType.SPCX
  | VaultType.ANT;

export interface SavingsDataQuality {
  /** '-partial', here and below: a chain or a principal source could not be read. */
  balanceSource: 'on-chain' | 'on-chain-partial' | 'cached' | 'fallback';
  rateSource: 'on-chain' | 'cached' | 'fallback';
  depositedAccuracy:
    | 'historical-rates'
    | 'historical-rates-partial'
    | 'current-rate-fallback'
    | 'explorer'
    | 'subgraph'
    | 'subgraph-partial';
}

export interface SavingsSummaryResponse {
  vault: string;
  vaultToken: string;
  balanceShares: string;
  exchangeRate: string;
  totalValueUSD: string;
  actualDepositedUSD: string;
  interestEarnedUSD: string;
  apyPercent: number;
  lastDepositAt: string | null;
  activityCount: number;
  calculatedAt: string;
  dataQuality: SavingsDataQuality;
}

// ---------------------------------------------------------------------------
// Referral cashback program
// ---------------------------------------------------------------------------

export enum ReferralRewardStatus {
  PENDING = 'pending',
  QUALIFIED = 'qualified',
  PAID = 'paid',
  EXPIRED = 'expired',
  REVERSED = 'reversed',
  UNDER_REVIEW = 'under_review',
}

/**
 * Where an invited friend is in the journey. Unlike {@link ReferralRewardStatus}
 * (the ledger state, which only exists once the cashback engine has seeded a
 * record) this is always known, because the API derives it from the friend's
 * live account state.
 */
export enum ReferralFriendStage {
  REGISTERED = 'registered',
  VERIFYING = 'verifying',
  CARD_ORDERED = 'card_ordered',
  SPENDING = 'spending',
  REWARD_UNLOCKING = 'reward_unlocking',
  PAID = 'paid',
  EXPIRED = 'expired',
  UNDER_REVIEW = 'under_review',
  REVERSED = 'reversed',
}

export interface ReferralRewardListItem {
  referredUserId: string;
  username: string;
  stage: ReferralFriendStage;
  /** Null until the cashback engine has seeded a tracking record. */
  status: ReferralRewardStatus | null;
  signupAt: string;
  qualifiedAt?: string;
  /** When the dispute delay elapses. */
  payoutDueAt?: string;
  /**
   * When the payout actually lands — the first daily sweep at or after
   * `payoutDueAt`. Count down to this, never to `payoutDueAt`, or the timer
   * hits zero hours before the money moves.
   */
  payoutEtaAt?: string;
  paidAt?: string;
  spendUsd: number;
  /** Merchants that count toward the target: those with the per-merchant minimum spent there. */
  merchantCount: number;
  /**
   * Spend the referral rules left out — excluded merchants (cash, transfers,
   * top-ups, game credit…) and purchases under the minimum. Absent on backends
   * that predate the rules.
   */
  excludedSpendUsd?: number;
  /** Merchants the friend spent at that have not reached the per-merchant minimum yet. */
  merchantsBelowMinimum?: number;
  /**
   * Qualified, but the friend has not yet made the one more purchase the payout
   * needs — the referrer's cue to nudge them before the reward unlocks.
   */
  awaitingActivity?: boolean;
  /**
   * The friend was paid their reward but the referrer's share was withheld —
   * by a referrer block or a support decision. The row reads as not eligible,
   * at $0. Set on the referrer's own row only.
   */
  referrerRewardWithheld?: boolean;
  /**
   * The bar this row is measured against. For a friend who has qualified it is
   * the bar they cleared, which can be lower than today's — the target moved
   * from $75 to $150 while rewards were still in their payout delay, and
   * "$80/$150 spent" next to "Qualified" reads as a mistake. Absent on backends
   * that predate it, where the program-level target applies.
   */
  spendTargetUsd?: number;
  merchantTarget?: number;
  hasActiveCard: boolean;
  rewardUsd: number;
  /**
   * Asset this reward settles in, frozen when it qualified. Rows either side of
   * the soUSD → FUSE switch can differ, so this is per-row rather than a single
   * program-level value. Absent on backends that predate the switch.
   */
  payoutToken?: ReferralPayoutToken;
  /** Token units actually paid to the referrer, once that leg is on chain. */
  payoutTokenAmount?: string;
  /** Explorer link for the referrer's payout, once that leg is on chain. */
  payoutTxUrl?: string;
  /**
   * The part of this reward that went to cover what the user owed for an
   * earlier reward reversed after it was paid, rather than being sent. When it
   * is the whole reward, nothing was sent and there is no transfer to link.
   * Absent when none was, and on older backends.
   */
  debtOffsetUsd?: number;
}

/**
 * What a referral reward is settled in. The reward itself is always quoted in
 * USD; this is only the token that lands in the user's wallet.
 */
export enum ReferralPayoutToken {
  SOUSD = 'soUSD',
  /** Legacy: paid to a handful of rewards before the vault share was chosen. */
  FUSE = 'FUSE',
  /**
   * The FUSE vault share, and the current payout asset. It arrives as a savings
   * position — earning vault yield, and counting towards the FUSE holding that
   * unlocks a tier — rather than as a loose balance.
   */
  SOFUSE = 'soFUSE',
}

export interface ReferralSummary {
  rewards: {
    referrerUsd: number;
    newUserUsd: number;
    /** Asset a reward earned right now would be paid in. */
    payoutToken?: ReferralPayoutToken;
  };
  qualification: {
    spendTargetUsd: number;
    merchantTarget: number;
    windowDays: number;
    /** Days between qualifying and the payout — the dispute/chargeback cover. */
    payoutDelayDays: number;
    /** Purchases under this (USD) count for nothing. Absent on older backends. */
    minPurchaseUsd?: number;
    /** A merchant counts toward the target once this much (USD) is spent there. */
    minMerchantSpendUsd?: number;
    /**
     * The purchase (USD) the friend must make between qualifying and the
     * payout; null when none is required, absent on older backends.
     */
    activityMinPurchaseUsd?: number | null;
  };
  totalRewardedUsd: number;
  friendsInvited: number;
  friendsQualified: number;
  friendsPending: number;
  hasActiveCard: boolean;
  referrals: ReferralRewardListItem[];
  /**
   * What this user owes back for rewards reversed after they were paid —
   * taken out of their next referral rewards, never out of their wallet. Null
   * when nothing is owed; absent on older backends.
   */
  debt?: { remainingUsd: number; reversedCount: number } | null;
}

// ---------------------------------------------------------------------------
// Referral program v4 (card credit + spend share)
//
// Mirrors the cross-repo contract: `GET /rewards/v1/referral/v4/summary` for the
// referrer, `GET /accounts/v1/referral/invite/:code` for the public invite page.
// Every amount is USD. `program: 'legacy'` rows are friends who signed up before
// v4 launched and stay on today's $25 + $25 soFUSE engine.
// ---------------------------------------------------------------------------

export type ReferralV4Program = 'v4' | 'legacy';

export type ReferralV4RewardStatus =
  /** Not reached, still reachable — the friend hasn't started. */
  | 'locked'
  /** The friend is working toward it. */
  | 'in_progress'
  /** Earned; unlocking over the hold, see `unlocksAt`. */
  | 'on_hold'
  /** Earned, over the referrer's bonus limit — kept, paid when the limit grows. */
  | 'limit_reached'
  /** Earned; held for manual review. */
  | 'under_review'
  /** Card credit granted. */
  | 'credited'
  /** Spend share paid (soFUSE). */
  | 'paid'
  /** The window closed without reaching it. */
  | 'expired'
  /** Country rule. */
  | 'excluded'
  /** Refunded, fraud or rejected. */
  | 'cancelled'
  /**
   * Credited, then the purchases that qualified it were refunded back under the
   * target: the amount is owed back, out of later rewards (see `debt`).
   */
  | 'reversed';

export type ReferralV4BoostStep = 'welcome' | 'big_spender' | 'upgrade';

export interface ReferralV4Boost {
  id: string;
  name: string;
  multiplier: number;
  startsAt: string;
  endsAt: string;
  steps: ReferralV4BoostStep[];
  sides: 'both' | 'referrer' | 'friend';
}

/**
 * The program's live settings, admin-managed. Every number the referral screens
 * show comes from here. Fields marked "absent on older backends" arrived later
 * and are read defensively.
 */
export interface ReferralV4Terms {
  /**
   * Open to new signups. The app shows v4 only while this is on, and keeps
   * today's referral program otherwise.
   */
  enabled: boolean;
  launchAt: string | null;
  /**
   * The incident switch: nothing is credited or paid while it is on, but
   * friends keep earning and nothing is lost. Absent on older backends.
   */
  paused?: boolean;
  welcome: {
    referrerUsd: number;
    friendUsd: number;
    spendTargetUsd: number;
    merchantTarget: number;
    windowDays: number;
  };
  bigSpender: {
    referrerUsd: number;
    friendUsd: number;
    spendTargetUsd: number;
    windowDays: number;
  };
  upgrade: {
    primeUsd: number;
    ultraUsd: number;
    primeLockFuse: number;
    ultraLockFuse: number;
    lockHoldDays: number;
  };
  spendShare: {
    rate: number;
    capPerFriendUsd: number;
    /** The weekly payout run's weekday in UTC: 0 = Sunday … 6, like `Date.getUTCDay`. */
    payoutWeekday: number;
    /** The payout run's hour, UTC (0–23). Absent on older backends. */
    payoutHourUtc?: number;
    /** A week's transfer smaller than this waits for a later week. Absent on older backends. */
    minWeeklyPayoutUsd?: number;
  };
  holdDays: number;
  bonusLimit: {
    enabled: boolean;
    base: number;
    perActiveFriend: number;
    activeSpendUsd: number;
    /**
     * The friend's "second month", in days after signup: spending
     * `activeSpendUsd` in [`monthTwoFromDays`, `monthTwoToDays`) grows the
     * limit. Absent on older backends.
     */
    monthTwoFromDays?: number;
    monthTwoToDays?: number;
  };
  excludedCountries: string[];
  /** The boost running right now, if any. */
  boost: ReferralV4Boost | null;
  /**
   * A credited welcome or big spender bonus whose qualifying purchases are
   * refunded within `watchDays` of crediting is reversed. Absent on older
   * backends, which never reverse one.
   */
  clawback?: { enabled: boolean; watchDays: number };
}

export interface ReferralV4StepView {
  status: ReferralV4RewardStatus;
  /** What this step pays the referrer (or the friend, in `asFriend`). */
  amountUsd: number;
  /** Spend toward the target (welcome / big spender). */
  progressUsd?: number;
  targetUsd?: number;
  /** Welcome only. */
  merchantCount?: number;
  merchantTarget?: number;
  /** Window end: signup + the step's `windowDays`. */
  deadlineAt?: string;
  earnedAt?: string;
  /** `on_hold` → credited at the first payout run at or after this. */
  unlocksAt?: string;
  creditedAt?: string;
  /** When a credited bonus was reversed (`status: 'reversed'`). */
  reversedAt?: string;
  /** The part of this bonus that went to repay a reversed one, rather than to the user. */
  offsetUsd?: number;
}

export interface ReferralV4UpgradeView {
  status: ReferralV4RewardStatus;
  /** Prime's or Ultra's amount: the total earned or earnable from this friend's upgrade. */
  amountUsd: number;
  tier: 'prime' | 'ultra' | null;
  via: 'paid' | 'lock' | null;
  /** Lock route: when the lock has been held for `upgrade.lockHoldDays`. */
  lockEligibleAt?: string;
  earnedAt?: string;
  unlocksAt?: string;
  creditedAt?: string;
  /** When a credited bonus was reversed (`status: 'reversed'`). */
  reversedAt?: string;
  /** The part of this bonus that went to repay a reversed one, rather than to the user. */
  offsetUsd?: number;
}

export type ReferralV4FriendStage =
  | 'registered'
  | 'verifying'
  | 'card_ordered'
  /** Active card, no spend share yet this week. */
  | 'spending'
  /** Generated spend share this week. */
  | 'earning'
  /** Active card, no purchases this week. */
  | 'idle'
  /** Reached the per-friend cap. */
  | 'capped'
  | 'expired'
  | 'under_review'
  | 'reversed';

export interface ReferralV4FriendRow {
  referredUserId: string;
  username: string;
  joinedAt: string;
  program: ReferralV4Program;
  stage: ReferralV4FriendStage;
  /** Credited + paid to the referrer from this friend. */
  earnedUsd: number;
  /** Earned but not yet credited (on hold, over the limit, in review). */
  onHoldUsd: number;
  /** The per-friend cap on v4; the legacy reward amount on legacy rows. */
  capUsd: number;
  countryExcluded: boolean;
  spendShare: { earnedUsd: number; thisWeekUsd: number };
  welcome: ReferralV4StepView;
  bigSpender: ReferralV4StepView;
  upgrade: ReferralV4UpgradeView;
  /** Only on `program: 'legacy'` rows: today's row, unchanged. */
  legacy?: ReferralRewardListItem;
}

export interface ReferralV4RewardEvent {
  referredUserId: string;
  username: string;
  amountUsd: number;
  status: ReferralV4RewardStatus;
  earnedAt: string;
  unlocksAt?: string;
  creditedAt?: string;
}

export interface ReferralV4Summary {
  terms: ReferralV4Terms;
  referralCode: string;
  totals: {
    /** Lifetime credited + paid (v4), plus legacy paid referrer rewards. */
    earnedUsd: number;
    /** The same, credited or paid in the current UTC month. */
    thisMonthUsd: number;
    /** Earned, not yet credited. */
    onHoldUsd: number;
    /** Accrued for the current week, paid in the next payout run. */
    pendingSpendShareUsd: number;
    /** The next weekly payout run. */
    nextPayoutAt: string;
  };
  rewards: {
    spendShare: { earnedUsd: number; thisWeekUsd: number };
    welcome: { earnedUsd: number; events: ReferralV4RewardEvent[] };
    bigSpender: { earnedUsd: number; events: ReferralV4RewardEvent[] };
    upgrade: { earnedUsd: number; events: ReferralV4RewardEvent[] };
  };
  /** Null when the bonus limit is off. */
  bonusLimit: { limit: number; used: number; waiting: number } | null;
  counts: { invited: number; earning: number };
  /** Newest first. */
  friends: ReferralV4FriendRow[];
  /** This user's own invite, when they were referred. */
  asFriend: {
    referrerUsername: string;
    program: ReferralV4Program;
    /** `amountUsd` is the friend's side (`terms.welcome.friendUsd`). */
    welcome: ReferralV4StepView;
    /** `amountUsd` is the friend's side (`terms.bigSpender.friendUsd`). */
    bigSpender: ReferralV4StepView;
  } | null;
  hasActiveCard: boolean;
  /**
   * What this user owes back for reversed bonuses, recovered from their later
   * bonuses and spend share — never from card credit. Null when nothing is
   * owed; absent on older backends.
   */
  debt?: { remainingUsd: number; reversedCount: number } | null;
}

/**
 * The public invite lookup behind the invite page and the signup "Invite code"
 * field. An unknown code is a 200 with `valid: false`, never a 404.
 */
export type ReferralInviteLookup =
  | {
      valid: true;
      /** The code's canonical spelling — store and send this one. */
      code: string;
      referrer: { username: string };
      program: ReferralV4Program;
      /** The v4 friend offer; null while v4 is off. */
      offer: {
        friendCreditUsd: number;
        spendTargetUsd: number;
        merchantTarget: number;
        windowDays: number;
      } | null;
      /** Today's offer; null once v4 is on. */
      legacyOffer: {
        friendRewardUsd: number;
        spendTargetUsd: number;
        merchantTarget: number;
        windowDays: number;
        payoutToken: string;
      } | null;
      /**
       * What a KOL's perk code adds while it would be granted: a first-year
       * membership discount and free SEPA deposits. Absent on a user's own
       * code and on older backends; read it through `readInvitePerk`.
       */
      perk?: unknown;
    }
  | { valid: false; code: string };

// ---------------------------------------------------------------------------
// Card credit — money Solid gives that can only be spent with the Wirex card.
// Never part of the balance: it is spent first, at the moment of purchase.
// ---------------------------------------------------------------------------

export type CardCreditSourceType =
  | 'referral_welcome'
  | 'referral_big_spender'
  | 'referral_upgrade'
  | 'referral_boost'
  | 'admin_grant';

export interface CardCreditSource {
  id: string;
  type: CardCreditSourceType;
  amountUsd: number;
  /** Ready to show — "Dana's invite", "Welcome bonus", "Solid team". */
  label: string;
  createdAt: string;
}

export interface CardCreditSummary {
  /** Spendable now; excludes credit held by pending authorizations. */
  availableUsd: number;
  /** Reserved by card authorizations awaiting settlement. */
  pendingUsd: number;
  lifetimeGrantedUsd: number;
  lifetimeSpentUsd: number;
  /** The user has an active Wirex card, the only card credit can be spent on. */
  spendable: boolean;
  /** Latest 10 grants, newest first. */
  sources: CardCreditSource[];
}

export interface CardCreditHistoryEntry {
  id: string;
  kind: 'grant' | 'hold' | 'spend' | 'release' | 'refund' | 'revoke';
  amountUsd: number;
  balanceAfterUsd: number;
  label: string;
  transactionId?: string;
  merchantName?: string;
  createdAt: string;
}

export interface CardCreditHistoryResponse {
  entries: CardCreditHistoryEntry[];
  hasMore: boolean;
}

/**
 * The card credit a Wirex purchase used, on the card transaction itself.
 * Cashback for that purchase is computed on `from_balance_usd` only.
 */
export interface CardTransactionCardCredit {
  /** Credit applied to this purchase. */
  used_usd: number;
  /** The rest, paid from the balance. */
  from_balance_usd: number;
  /** Credit left right after this purchase. */
  remaining_usd: number;
  /** Credit returned to the user by refunds of this purchase. */
  refunded_usd?: number;
  /** "Dana's invite". */
  source_label?: string;
  state: 'held' | 'spent' | 'released';
}

/**
 * Why the backend did — or did not — ask the app to show the native in-app
 * review sheet on this app open. Mirrors the accounts-service decision enum.
 */
export enum StoreReviewDecisionReason {
  ELIGIBLE = 'eligible',
  UNSUPPORTED_PLATFORM = 'unsupported_platform',
  NOT_ENOUGH_DEPOSITS = 'not_enough_deposits',
  /** Wirex: nothing the card could spend, in the wallet or in savings. */
  NOT_ENOUGH_BALANCE = 'not_enough_balance',
  /** Wirex: the balance could not be read, so eligibility is unknown. */
  BALANCE_UNAVAILABLE = 'balance_unavailable',
  NOT_ENOUGH_OPENS = 'not_enough_opens',
  COOLDOWN = 'cooldown',
  NO_NEW_DEPOSITS = 'no_new_deposits',
}

/**
 * What the backend looked at to decide whether the user's card is in real use.
 *
 * Which one applies follows the card issuer: a Rain card is prefunded, so the
 * evidence is deposits into it; a Wirex card spends the user's own wallet and
 * savings, so there are no deposits and the evidence is what they hold.
 */
export enum StoreReviewSignal {
  CARD_DEPOSITS = 'card_deposits',
  SPENDABLE_BALANCE = 'spendable_balance',
}

/** Response to recording an app open (`POST /accounts/v1/app-opens`). */
export interface AppOpenResponse {
  /** Opens recorded for this user on this platform, including the current one. */
  openCount: number;
  lastOpenedAt: string;
  /** Deposits the user has made to their card, per the backend. Rain only. */
  cardDepositCount: number;
  /** Wirex only: USD of card-spendable holdings, or null when not looked at. */
  spendableUsd: number | null;
  /** Which signal the decision used, or null when it never got that far. */
  signal: StoreReviewSignal | null;
  /** True when the app should show the native review sheet now. */
  shouldRequestReview: boolean;
  reason: StoreReviewDecisionReason;
}

/** Response to confirming the review sheet was shown. */
export interface StoreReviewPromptedResponse {
  reviewPromptCount: number;
  lastReviewPromptedAt: string;
}

// ============================================================================
// Tier membership (rewards v3)
// ============================================================================

/**
 * A membership's lifecycle, as the backend reports it.
 *
 * `past_due` is the one worth reading carefully: a renewal charge has failed but
 * the user still holds their tier, because the usual cause is a Safe briefly
 * short of USDC. `cancelled` likewise still grants — it means "will not renew",
 * not "has ended". In both cases the date is what closes the membership, which
 * is why every screen counts down to a date rather than reading the status.
 */
export enum TierSubscriptionStatus {
  ACTIVE = 'active',
  PAST_DUE = 'past_due',
  CANCELLED = 'cancelled',
  EXPIRED = 'expired',
  /**
   * Ended early by an upgrade to a higher tier's membership. Never the open
   * `subscription` — the membership that replaced it is — but a status a
   * membership can carry.
   */
  REPLACED = 'replaced',
}

/**
 * How the first year of a cash membership is paid.
 *
 * `module`: the Safe signs the mandate and the backend takes the first year
 * through the subscription module. `transfer`: the Safe pays the first year to
 * the treasury itself, in the batch that signs the mandate — an upgrade from a
 * running membership, whose period has already had its one module charge.
 */
export type TierPaymentMode = 'module' | 'transfer';

/** The membership buying a tier would end. */
export interface TierReplacedSubscription {
  tier: RewardsTier;
  /** When it would otherwise have run to. The time left is not refunded. */
  currentPeriodEnd: string;
}

/**
 * A tier the user can buy, and what it costs by each route.
 *
 * The fields after `held` are newer than the rest and optional until every
 * backend sends them; read them through the resolvers in `lib/tierUpgrade`
 * (`offerFirstYearFeeUsd`, `offerMandateUsd`, `offerPaymentMode`), which carry
 * the fallbacks.
 */
export interface TierOffer {
  tier: RewardsTier;
  /** FUSE that must be locked to hold this tier. */
  lockFuse: number;
  /** Whether the lock route can be taken right now. */
  lockAvailable: boolean;
  /**
   * The annual fee in USD — the price the membership renews at — or null when
   * this tier is not sold for cash.
   *
   * Null rather than 0 so a missing price can never be rendered as "free".
   * `cashAvailable` is the flag to branch on; this is only ever the amount.
   * During a sale the first year costs `firstYearFeeUsd` instead.
   */
  annualFeeUsd: number | null;
  /** Whether the annual-fee route can be taken right now. */
  cashAvailable: boolean;
  /** Whether the user already holds this tier. */
  held: boolean;
  /**
   * What the first year costs right now: the sale price while a sale runs,
   * otherwise the annual fee. Less than `annualFeeUsd` exactly when a sale is on.
   */
  firstYearFeeUsd?: number | null;
  /** When the sale price stops being offered. Null when there is no sale. */
  saleEndsAt?: string | null;
  /** The per-period cap the mandate is signed at — the annual fee, never the sale price. */
  mandateUsd?: number | null;
  /** How the first year is paid. Absent on older backends, which only charge through the module. */
  paymentMode?: TierPaymentMode;
  /** The lower-tier membership buying this one ends, when there is one. */
  replacesSubscription?: TierReplacedSubscription | null;
  /**
   * The KOL invite discount in `firstYearFeeUsd`, when one made the first year
   * cheaper. Read it through `offerInviteDiscount`.
   */
  inviteDiscount?: { pct: number; inviterUsername: string } | null;
  /**
   * The KOL invite discount already taken off `lockFuse`, and the lock it
   * would be without it. Read it through `offerLockInviteDiscount`.
   */
  lockInviteDiscount?: { pct: number; inviterUsername: string; fullLockFuse: number } | null;
}

/** The user's locked FUSE position. */
export interface TierLockState {
  enabled: boolean;
  lockAddress: string | null;
  /** Term a new lock carries, in days. */
  durationDays: number;
  lockedFuse: number;
  /** Raw locked soFUSE shares, as a decimal string. */
  lockedShares: string;
  unlockedTier: RewardsTier;
  /** When the first lock was taken — the membership's "member since". */
  lockedSince: string | null;
  /** When the soonest still-running tranche comes free. */
  nextUnlockAt: string | null;
  nextUnlockFuse: number;
  /** FUSE whose term is up, awaiting the automatic return. */
  maturedFuse: number;
}

/** The user's paid membership, if they have one. */
export interface TierSubscription {
  id: string;
  tier: RewardsTier;
  status: TierSubscriptionStatus;
  priceUsd: string;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  /** When the next renewal is attempted. Null once it will not renew. */
  nextChargeAt: string | null;
  cancelAtPeriodEnd: boolean;
  failedAttempts: number;
  pastDueSince: string | null;
  /** When a past-due membership finally loses its tier. */
  graceEndsAt: string | null;
  subscribedAt: string;
  /**
   * How the first payment was funded, when it was bridged in from another
   * chain. Null when it was paid from USDC already on Fuse. Optional until
   * every backend sends it.
   */
  funding?: TierSubscriptionFunding | null;
}

/** A first payment bridged in from another chain. */
export interface TierSubscriptionFunding {
  transactionHash: string;
  fromChainId: number;
  fromTokenSymbol: string | null;
  /** What the user sent, in USD. */
  sentUsd: string;
  /** USDC that reached the Safe on Fuse. */
  receivedUsd: string;
  /** The bridge and swap cost the first charge absorbed. */
  coverUsd: string;
}

/** Addresses the app builds the upgrade transactions against. */
export interface TierMembershipContracts {
  chainId: number;
  lockAddress: string | null;
  /**
   * `SolidTierLockZap`, which deposits and locks in one transaction.
   *
   * Null means the one-press upgrade is not available and the user has to fund
   * Savings first and come back once the shares have landed. It is a backend
   * switch rather than a deployment fact — the zap also has to hold the lock's
   * `lockFor` role — so the app treats null as "offer the two-step flow".
   */
  lockZapAddress: string | null;
  subscriptionModuleAddress: string | null;
  /** The soFUSE share token that is locked. */
  shareTokenAddress: string | null;
  /** WFUSE. Par with native FUSE, so the two are one choice to the user. */
  wrappedNativeAddress: string | null;
  /** The USDC the membership is billed in. */
  billingTokenAddress: string | null;
  /**
   * Where a `transfer`-mode first year is paid to. Null, or absent on an older
   * backend, means an upgrade cannot be paid for in cash.
   */
  revenueTreasuryAddress?: string | null;
}

/**
 * Everything the upgrade screens need, in one payload.
 *
 * One call rather than three because the screen has to show a price, a balance
 * and what the user already holds at the same instant — fetched apart, those
 * drift and the user is shown an offer that is no longer true.
 */
export interface TierMembershipState {
  /** Whether either purchase route is available. False hides the upgrade UI. */
  enabled: boolean;
  /**
   * Whether points can still take this user to a higher tier. Per user: false
   * once the ladder is switched off, for anyone not on the grandfather list,
   * and for a grandfathered user already at the tier the list caps them at.
   */
  pointsUnlockEnabled: boolean;
  offers: TierOffer[];
  lock: TierLockState;
  subscription: TierSubscription | null;
  currentTier: RewardsTier;
  /**
   * Whether that tier rests on the legacy "skip the line" route alone — FUSE
   * sitting in Savings, granting a tier without being committed to anything.
   *
   * The migration flag. That route is being retired, and when it is switched
   * off everyone it was carrying drops to Core in the same instant. False for
   * anyone who has also locked or subscribed, because nothing about the change
   * can reach them — so this is exactly the set of users worth warning.
   */
  legacyFuseOnly: boolean;
  memberSince: string | null;
  /**
   * The most of the annual fee, as a percentage, that bridge and swap costs
   * may take when the first payment is bridged in from another chain. 0 or
   * absent means a bridged payment has to arrive in full.
   */
  bridgeFeeCoverPct?: number;
  contracts: TierMembershipContracts;
  /**
   * The "Hold in Earn" route: a tier unlocked by keeping a USD balance in Earn
   * for a lookback period. Null for anyone without access (it is staged to the
   * internal team) or while the route is off, and absent on older backends —
   * both mean the app shows nothing about it. Read it through `lib/tierBalance`.
   */
  balance?: TierBalanceRouteDto | null;
}

/** Where one tier stands on the balance route. */
export type TierBalanceTrackStatus = 'none' | 'building' | 'active' | 'grace' | 'cooldown';

/** The tiers the balance route can grant. */
export type TierBalanceTier = RewardsTier.PRIME | RewardsTier.ULTRA;

/**
 * One tier's progress on the balance route. Prime and Ultra are tracked apart:
 * an Ultra member who drops under Ultra's threshold but stays above Prime's
 * goes through Ultra's grace and lands on Prime.
 */
export interface TierBalanceTrackDto {
  tier: TierBalanceTier;
  status: TierBalanceTrackStatus;
  /** Pinned threshold while active/grace; today's threshold otherwise. USD. */
  thresholdUsd: number;
  /** How much more is needed now (0 when currentUsd >= thresholdUsd). USD. */
  shortfallUsd: number;
  /** 0..100, currentUsd / thresholdUsd. */
  progressPct: number;
  /** Consecutive measured days at or above the threshold, up to lookbackDays. */
  daysHeld: number;
  /** building: the UTC day (YYYY-MM-DD) the tier unlocks if the balance stays. */
  qualifiesOn: string | null;
  /** active/grace: when the route granted it (ISO). */
  unlockedAt: string | null;
  /** grace: the instant the tier ends unless the balance is back above (ISO). */
  graceEndsAt: string | null;
  /** cooldown: when the route can unlock this tier again (ISO). */
  reentryAt: string | null;
}

/** What the qualifying Earn balance is made of, in USD. */
export interface TierBalanceBreakdownDto {
  /** Vault shares sitting in the Safe, all chains. */
  walletUsd: number;
  /** Vault shares escrowed as Credit collateral (Fuse + Base Cash module v2). */
  creditCollateralUsd: number;
  /** soFUSE locked in the tier lock. */
  lockedFuseUsd: number;
  /** Credit debt (subtracted when the config says so). */
  creditDebtUsd: number;
  /** Per asset, wallet + collateral + locked. */
  byVault: { usd: number; eur: number; eth: number; btc: number; fuse: number };
}

/** The user's position on the balance route, as `GET /accounts/v1/tier-membership` reports it. */
export interface TierBalanceRouteDto {
  /** The user may use the route (feature on and access granted). Always true in the app payload. */
  enabled: boolean;
  /** Tier this route grants right now. */
  grantsTier: RewardsTier;
  /** True when the user's current tier would be lower without this route. */
  holdsCurrentTier: boolean;
  /** Latest measured qualifying Earn balance, USD. Null before the first measurement. */
  currentUsd: number | null;
  measuredAt: string | null;
  /** Lowest daily balance over the lookback window (measured days only). */
  lowestUsd: number | null;
  lookbackDays: number;
  graceDays: number;
  reentryDays: number;
  breakdown: TierBalanceBreakdownDto | null;
  rules: {
    countsCreditCollateral: boolean;
    subtractsCreditDebt: boolean;
    countsLockedFuse: boolean;
  };
  prime: TierBalanceTrackDto;
  ultra: TierBalanceTrackDto;
}

/**
 * The signed-in user's choice about marketing emails
 * (`GET/PUT /accounts/v1/users/me/marketing-consent`). Account and security
 * emails are sent whatever this says.
 */
/** What the customer asks for under Account details → Your data (GDPR). */
export type PrivacyRequestType = 'erasure' | 'access';

export interface MyPrivacyRequest {
  id: string;
  type: PrivacyRequestType;
  status: 'open' | 'completed' | 'cancelled';
  /** ISO string. */
  receivedAt: string;
  /** The day we answer by, ISO string. */
  dueAt: string;
  completedAt: string | null;
  /**
   * An open erasure request whose stop to marketing emails has not finished
   * yet; sending the request again tries it again.
   */
  marketingStopPending?: boolean;
}

export interface MyPrivacyRequests {
  /** False when requests from the app are switched off; support takes them instead. */
  enabled: boolean;
  requests: MyPrivacyRequest[];
}

export interface MarketingConsent {
  marketingConsent: boolean;
  /** When they last agreed, while they still do. ISO string. */
  consentedAt: string | null;
  /** When they last turned it off, while it is off. ISO string. */
  withdrawnAt: string | null;
  /** Without an email address there is nothing to send to. */
  hasEmail: boolean;
}
