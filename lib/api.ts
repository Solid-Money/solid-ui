import { Platform } from 'react-native';
import * as Application from 'expo-application';
import * as Sentry from '@sentry/react-native';
import axios, { AxiosRequestHeaders } from 'axios';
import { fuse } from 'viem/chains';

import {
  ALCHEMY_NETWORKS,
  ALCHEMY_PRICE_BATCH_SIZE,
  ALCHEMY_PRICE_MAX_NETWORKS,
  ALCHEMY_PRICES_URL,
  ALCHEMY_REQUEST_TIMEOUT_MS,
  BACKEND_PRICE_CHAIN_IDS,
} from '@/constants/alchemy';
import { MOCK_REWARDS_USER_DATA, MOCK_TIER_BENEFITS } from '@/constants/rewards';
import { isStockVaultType } from '@/constants/stockVaults';
import { authorizeAlchemyAxiosRequest, forgetRefusedAlchemyToken } from '@/lib/alchemyAuth';
import { Cooldown, createBatchedLoader } from '@/lib/batchedLoader';
import { getBotProtectionHeaders } from '@/lib/botProtection';
import { readCashoutLimits } from '@/lib/cashoutLimits';
import { fetchTokenTransferWithFallback } from '@/lib/data-source';
import { sanitizeTechnicalMessage } from '@/lib/errors/sanitize';
import { fetchWithTimeout } from '@/lib/fetchWithTimeout';
import { parsePointsProgramView } from '@/lib/pointsProgramView';
import { readQrPayConfig } from '@/lib/qrPay';
import { TIER_MEMBERSHIP_PAYMENT_MODES } from '@/lib/tierUpgrade';
import { toTransfiError, TRANSFI_ERROR_CODE, TransfiError } from '@/lib/transfiErrors';
import { BridgeApiTransfer } from '@/lib/types/bank-transfer';
import {
  WalletTopUpAvailability,
  WalletTopUpQuoteRequest,
  WalletTopUpQuoteResponse,
  WalletTopUpRecord,
} from '@/lib/types/wallet-topup';
import {
  WirexBankAccountType,
  WirexBankOverviewDto,
  WirexBankRailStatusDto,
  WirexBankTransferDto,
  WirexBankTransferEstimateDto,
  WirexBankTransferEstimateRequest,
  WirexBankTransferExecuteRequest,
  WirexWalletLinkChallengeDto,
} from '@/lib/types/wirex-bank';
import { parseSafeRecovery, parseSafeRecoveryBalances } from '@/lib/utils/safeRecovery';
import {
  isWalletTopUpAvailability,
  isWalletTopUpQuoteResponse,
  readWalletTopUpResponse,
  toWalletTopUpRequestError,
} from '@/lib/walletTopUp';
import { useUserStore } from '@/store/useUserStore';

import {
  EXPO_PUBLIC_BRIDGE_CARD_API_BASE_URL,
  EXPO_PUBLIC_FLASH_ANALYTICS_API_BASE_URL,
  EXPO_PUBLIC_FLASH_API_BASE_URL,
  EXPO_PUBLIC_FLASH_REWARDS_API_BASE_URL,
  EXPO_PUBLIC_FLASH_VAULT_MANAGER_API_BASE_URL,
  EXPO_PUBLIC_LIFI_API_URL,
  EXPO_PUBLIC_RAIN_CARD_PUBLIC_KEY_PEM,
} from './config';
import {
  ActivityEvent,
  ActivityEvents,
  AddressBookRequest,
  AddressBookResponse,
  AgentApiKeySummary,
  AgentSummary,
  AppOpenResponse,
  APYsByAsset,
  AvailableStatementsResponse,
  BridgeCustomerEndorsement,
  BridgeCustomerResponse,
  BridgeDeposit,
  BridgeTransaction,
  BridgeTransactionRequest,
  CardAccessResponse,
  CardBalanceResponseDto,
  CardCollateralAvailableDto,
  CardCollateralOrder,
  CardCollateralOrderPreviewResponse,
  CardCreditHistoryResponse,
  CardCreditSummary,
  CardDepositBonusConfig,
  CardDetailsResponseDto,
  CardDetailsRevealResponse,
  CardPinResponseDto,
  CardProvider,
  CardResponse,
  CardSecretsResponseDto,
  CardSpendableResponse,
  CardSpendDeploymentConfirmRequest,
  CardSpendDeploymentsResponse,
  CardSpendModeAccessResponse,
  CardSpendOrder,
  CardSpendOrderPreviewResponse,
  CardStatusResponse,
  CardTransaction,
  CardTransactionsResponse,
  CardWaitlistResponse,
  CardWithdrawal,
  CardWithdrawalResponse,
  Cashback,
  ConfirmOnboardingFeeParams,
  CustomerFromBridgeResponse,
  Deposit,
  DepositAssetsResponse,
  DepositFeeQuote,
  DepositTokensAccessResponse,
  DepositTransaction,
  DetectedDirectDepositResponse,
  DiditSessionResponse,
  DiditVerificationStatusResponse,
  DirectDepositDestinationType,
  DirectDepositSessionResponse,
  EnsureWebhookResponse,
  EphemeralKeyResponse,
  ExchangeRateResponse,
  ExtensionCardsResponse,
  FeatureAccessResponse,
  FeeProduct,
  FromCurrency,
  FullRewardsConfig,
  GenerateAgentApiKeyResponse,
  GetLifiQuoteParams,
  HistoricalAPYPoint,
  HoldingFundsPointsMultiplierConfig,
  KnownAddressResponse,
  KycLink,
  KycLinkAgreements,
  KycLinkForExistingCustomer,
  KycLinkFromBridgeResponse,
  LandingPageApyConfig,
  LayerZeroTransaction,
  LeaderboardResponse,
  LifiOrder,
  LifiQuoteResponse,
  LifiStatusResponse,
  MainCurrency,
  MarketingConsent,
  MyPrivacyRequests,
  PrivacyRequestType,
  MppCredentialsResponse,
  OnboardingFeeProduct,
  OnboardingFeeQuote,
  OnrampAutomationRail,
  OnrampAutomationResponseDto,
  Points,
  PointsProgramView,
  ProductFeeQuote,
  ProductFeeRates,
  PromotionsBannerResponse,
  ProviderRoutingResponse,
  ProvisioningActivity,
  ProvisioningInitResponse,
  ProvisioningSessionRequest,
  ProvisioningSessionResponse,
  ProvisioningStepInput,
  QrPayConfig,
  QrPayDecodeResult,
  QrPayPayment,
  QrPayQuote,
  RainConsumerType,
  RainContractResponseDto,
  RainKycSubmitResponse,
  RainRtfConfirmRequest,
  RainRtfStatus,
  RecordStocksFeeParams,
  RecordSwapFeeParams,
  ReferralInviteLookup,
  ReferralSummary,
  ReferralV4Summary,
  RegionInterestPayload,
  ResumeRainForwardResponse,
  RewardsTier,
  RewardsUserData,
  RhinoDepositAddressRequest,
  RhinoDepositAddressResponse,
  RhinoDepositAssetsResponse,
  RhinoDepositsResponse,
  SafeRecovery,
  SafeRecoveryBalancesResponse,
  SafeRecoveryPrepared,
  SavingsSummaryResponse,
  SignedTurnkeyRequest,
  SourceDepositInstructions,
  StatementDownload,
  StatementFormat,
  StocksAccessResponse,
  StockVaultsAccessResponse,
  StoreReviewPromptedResponse,
  SubmitPersonaKycResponse,
  SumsubSessionFlow,
  SumsubSessionResponse,
  SumsubVerificationStatusResponse,
  SwapTokenRequest,
  SwapTokenResponse,
  SyncActivitiesOptions,
  SyncActivitiesResponse,
  TierBenefits,
  TierMembershipState,
  TierSubscription,
  ToCurrency,
  TokenPriceByAddress,
  TokenPriceUsd,
  TotalAPYResponse,
  TransfiCashoutConfig,
  TransfiCashoutDepositInstructions,
  TransfiCashoutLimits,
  TransfiCashoutOrderStatus,
  TransfiCashoutPaymentMethod,
  TransfiCashoutQuote,
  TransfiCreateOrderResponse,
  TransfiKycLevel,
  TransfiKycRetryResponse,
  TransfiKycUpgradeResponse,
  TransfiOrderStatusResponse,
  TransfiPaymentConfig,
  TransfiPaymentMethodOption,
  TransfiProfileInput,
  TransfiQuote,
  TransfiStatusResponse,
  UpdateActivityEvent,
  User,
  VaAccessResponse,
  VaultBreakdown,
  VaultType,
  WalletEligibilityResponse,
  WebhookStatus,
  WebProvisioningTokenResponse,
  WhatsNew,
  WirexCardRegistrationConfirmRequest,
  WirexCardRegistrationResponse,
  WirexQuestionnaireAnswerError,
  WirexQuestionnaireAnswers,
  WirexQuestionnaireForUser,
  WirexRevealSessionResponse,
  WirexThreeDsDecisionResponse,
  WirexThreeDsRequestsResponse,
  WithdrawCollateralRequest,
  WithdrawCollateralSignatureResponse,
  WithdrawFromCardToSavingsResponse,
  YieldBoostClaimResult,
  YieldBoostSummary,
} from './types';
import { generateClientNonceData } from './utils/cardDetailsReveal';
import { requireOrderArrays, requirePreviewLines } from './utils/orderPreview';
import { decryptSecret, generateSessionId } from './utils/rainCardSecrets';
import { revealWirexCardWithSession } from './utils/wirexCardReveal';

import type { OtpCodeBody } from '@/lib/turnkeyOtp';
import type { UserFeePromotionsResponse } from '@/lib/utils/feePromotion';

// Helper function to get platform-specific headers
export const getPlatformHeaders = () => {
  const headers: Record<string, string> = {};
  if (Platform.OS === 'ios' || Platform.OS === 'android') {
    headers['X-Platform'] = 'mobile';
  }
  return headers;
};

// Helper function to get JWT token for mobile
export const getJWTToken = (): string | null => {
  if (Platform.OS === 'ios' || Platform.OS === 'android') {
    const { users } = useUserStore.getState();
    const currentUser = users.find((user: User) => user.selected);
    return currentUser?.tokens?.accessToken || null;
  }
  return null;
};

// Helper function to get refresh token
const getRefreshToken = (): string | null => {
  if (Platform.OS === 'ios' || Platform.OS === 'android') {
    const { users } = useUserStore.getState();
    const currentUser = users.find((user: User) => user.selected);
    return currentUser?.tokens?.refreshToken || null;
  }
  return null;
};

// Renews an expired session before a request to the Solid APIs is sent, so it
// isn't answered with a 401 first. Registered by lib/utils (ensureFreshAccessToken),
// which imports this module and so can't be imported from here.
let authPreflight: (() => Promise<void>) | null = null;
export const setAuthPreflight = (preflight: () => Promise<void>) => {
  authPreflight = preflight;
};

const SOLID_API_BASE_URLS = [
  EXPO_PUBLIC_FLASH_API_BASE_URL,
  EXPO_PUBLIC_FLASH_ANALYTICS_API_BASE_URL,
  EXPO_PUBLIC_FLASH_REWARDS_API_BASE_URL,
  EXPO_PUBLIC_FLASH_VAULT_MANAGER_API_BASE_URL,
].filter(Boolean);

const isSolidApiUrl = (url: string | undefined) =>
  !!url && SOLID_API_BASE_URLS.some(base => url.startsWith(base));

// Set up axios interceptor to add headers to all axios requests
axios.interceptors.request.use(async config => {
  // Before reading the token below, so the request carries the renewed one.
  if (authPreflight && isSolidApiUrl(config.url)) await authPreflight();

  const platformHeaders = getPlatformHeaders();

  config.headers = {
    ...config.headers,
    ...platformHeaders,
  } as AxiosRequestHeaders;

  if (Platform.OS === 'ios' || Platform.OS === 'android') {
    const jwtToken = getJWTToken();

    if (jwtToken) {
      config.headers['Authorization'] = `Bearer ${jwtToken}`;
    } else {
      console.error('No JWT token found');
      Sentry.captureMessage('No JWT token found', {
        level: 'warning',
        tags: {
          type: 'auth_token_missing',
        },
      });
    }
  }

  return config;
});

const captureAxiosError = (error: any) => {
  const status = error.response?.status;
  const url = error.config?.url;
  const method = error.config?.method;

  Sentry.captureException(error, {
    tags: {
      type: 'api_error',
      status: status?.toString(),
      method: method?.toUpperCase(),
    },
    extra: {
      url,
      responseData: error.response?.data,
    },
  });

  return Promise.reject(error);
};

// Set up axios response interceptor to handle errors
axios.interceptors.response.use(response => response, captureAxiosError);

/**
 * Axios instance for third-party APIs (Alchemy Prices).
 *
 * The global request interceptor above attaches the Solid backend Bearer JWT to
 * every axios request on iOS/Android. Third-party hosts either reject that
 * token or receive a credential they should never see: Alchemy treats an
 * `Authorization: Bearer …` header as its own credential and ignores the API
 * key in the URL path, so the request 401s. Every price lookup then resolves to
 * 0 and balances render as $0.00 — on native only, since `getJWTToken()`
 * returns null on web and no header is attached there.
 *
 * `axios.create()` starts with no interceptors, so this instance sends neither
 * the JWT nor the platform headers; Alchemy requests get the Alchemy JWT (or
 * the fallback API key) from lib/alchemyAuth.ts instead. Error reporting is
 * kept so failures against these hosts stay visible in Sentry.
 *
 * Same reasoning as the dedicated instance in `lib/alchemy.ts`.
 */
export const externalAxios = axios.create();

externalAxios.interceptors.request.use(authorizeAlchemyAxiosRequest);
externalAxios.interceptors.response.use(
  response => response,
  error => forgetRefusedAlchemyToken(error).catch(captureAxiosError),
);

export const refreshToken = async () => {
  const refreshTokenValue = getRefreshToken();

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...getPlatformHeaders(),
  };

  if (refreshTokenValue) {
    headers['Authorization'] = `Bearer ${refreshTokenValue}`;
  }

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/auths/refresh-token`,
    {
      method: 'POST',
      credentials: 'include',
      headers,
    },
  );

  if (!response.ok) throw response;

  return response;
};

// use fetch because some browser doesn't support fetch wrappers such as axios
// see: https://simplewebauthn.dev/docs/advanced/browser-quirks#safari
export const signUp = async (
  username: string,
  challenge: string,
  attestation: any,
  inviteCode: string,
  referralCode?: string,
  credentialId?: string,
) => {
  let body: any = { username, challenge, attestation, inviteCode };
  if (referralCode) body.referralCode = referralCode;
  if (credentialId) body.credentialId = credentialId;
  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/auths/sign-up`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
    },
    credentials: 'include',
    body: JSON.stringify(body),
  });
  if (!response.ok) throw response;
  return response.json();
};

export const updateSafeAddress = async (safeAddress: string) => {
  const jwt = getJWTToken();
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/auths/update-safe-address`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify({ safeAddress }),
    },
  );
  if (!response.ok) throw await toApiError(response, 'Failed to link Safe address');
  return response.json();
};

export const addReferrer = async (referralCode: string) => {
  const jwt = getJWTToken();
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/auths/add-referral-code`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify({ referralCode }),
    },
  );
  if (!response.ok) throw response;
  return response.json();
};

export const updateUserCredentialId = async (credentialId: string) => {
  const jwt = getJWTToken();
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/auths/update-credential-id`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify({ credentialId }),
    },
  );
  if (!response.ok) throw response;
  return response.json();
};

export const logout = async () => {
  const jwt = getJWTToken();
  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/auths/logout`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
  });
  if (!response.ok) throw response;
  return response.json();
};

export const updateExternalWalletAddress = async (externalWalletAddress: string) => {
  const jwt = getJWTToken();
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/auths/update-external-wallet-address`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify({ externalWalletAddress }),
    },
  );
  if (!response.ok) throw response;
  return response.json();
};

export const fetchTotalAPY = async (): Promise<TotalAPYResponse> => {
  const response = await axios.get<TotalAPYResponse>(
    `${EXPO_PUBLIC_FLASH_ANALYTICS_API_BASE_URL}/analytics/v1/yields/total-apy`,
  );
  return response.data;
};

export const fetchTokenTransfer = async ({
  address,
  chainId = fuse.id,
  token,
  filter = 'to',
  explorerUrl,
}: {
  address: string;
  chainId?: number;
  token?: string;
  filter?: 'from' | 'to';
  /** Optional override for the Blockscout explorer URL (used on fallback). */
  explorerUrl?: string;
}) => {
  return fetchTokenTransferWithFallback({
    chainId,
    address,
    token,
    filter,
    blockscoutExplorerUrl: explorerUrl,
  });
};

/**
 * How long a price from Alchemy is shared by every caller before it's asked for
 * again. Alchemy refreshes its prices about once a minute.
 */
const ALCHEMY_PRICE_TTL_MS = 60_000;
/** A token Alchemy has no price for rarely gains one within minutes. */
const ALCHEMY_PRICE_MISS_TTL_MS = 5 * 60_000;
const ALCHEMY_PRICE_ERROR_TTL_MS = 15_000;
/** Past this a price is dropped rather than shown, even when it can't be refreshed. */
const ALCHEMY_PRICE_MAX_STALE_MS = 10 * 60_000;
/** Pause on a 429 without a usable Retry-After, and the cap on one that has it. */
const ALCHEMY_PRICE_RATE_LIMIT_PAUSE_MS = 60_000;
const ALCHEMY_PRICE_MAX_RATE_LIMIT_PAUSE_MS = 15 * 60_000;

/** The USD quote from a Prices API entry, when it's a usable positive number. */
const usdPrice = (prices: { currency: string; value: string }[] | undefined) => {
  const value = Number(prices?.find(price => price.currency?.toLowerCase() === 'usd')?.value);
  return Number.isFinite(value) && value > 0 ? value : undefined;
};

/**
 * Both Prices endpoints draw on one token_price quota ("Your payg app has
 * exceeded its limit of 10000 token_price requests per 1 hours"), so a 429 from
 * either pauses both. Every request made while the quota is spent is refused
 * anyway, and each refusal was also being reported to Sentry.
 */
const alchemyPriceCooldown: Cooldown = { until: 0 };

const rateLimitPauseMs = (error: unknown) => {
  const response = (error as { response?: { status?: number; headers?: Record<string, unknown> } })
    ?.response;
  if (response?.status !== 429) return undefined;
  const retryAfterMs = Number(response.headers?.['retry-after']) * 1000;
  return Number.isFinite(retryAfterMs) && retryAfterMs > 0
    ? Math.min(retryAfterMs, ALCHEMY_PRICE_MAX_RATE_LIMIT_PAUSE_MS)
    : ALCHEMY_PRICE_RATE_LIMIT_PAUSE_MS;
};

const alchemyPriceCaching = {
  ttlMs: ALCHEMY_PRICE_TTL_MS,
  missTtlMs: ALCHEMY_PRICE_MISS_TTL_MS,
  errorTtlMs: ALCHEMY_PRICE_ERROR_TTL_MS,
  maxStaleMs: ALCHEMY_PRICE_MAX_STALE_MS,
  cooldownMs: rateLimitPauseMs,
  cooldown: alchemyPriceCooldown,
};

/** Longer than the backend's own Alchemy timeout (4s), so it gives up first. */
const BACKEND_PRICES_TIMEOUT_MS = 6_000;
const BACKEND_PRICES_RETRY_MS = 5 * 60_000;
/** The route's per-list limits; anything past them would fail the whole request. */
const BACKEND_PRICES_MAX_SYMBOL_LENGTH = 64;
const ADDRESS_PATTERN = /^0x[0-9a-fA-F]{40}$/;
let backendPricesPausedUntil = 0;

type BackendPrices = {
  symbols: Record<string, number>;
  tokens: Record<string, number>;
  /** By lower-cased CoinGecko coin id. Empty from a backend that predates it. */
  coins: Record<string, number>;
};

const positivePrices = (value: unknown): Record<string, number> | undefined => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, number] =>
        typeof entry[1] === 'number' && Number.isFinite(entry[1]) && entry[1] > 0,
    ),
  );
};

/**
 * Prices from the backend, or undefined when it couldn't answer. Never throws.
 *
 * The backend serves prices from one cache shared by every user
 * (POST /accounts/v1/prices), so the app asks it first and every open copy no
 * longer spends the app key's Alchemy quota. When it can't answer — a backend
 * released before the route existed, an outage, an expired session, a token it
 * can't price right now (503) — the app asks Alchemy itself as before, and
 * skips the backend for a few minutes so each lookup doesn't wait on it first.
 */
const fetchBackendPrices = async (body: {
  symbols?: string[];
  tokens?: { chainId: number; address: string }[];
  coinIds?: string[];
}): Promise<BackendPrices | undefined> => {
  if (Date.now() < backendPricesPausedUntil) return undefined;
  try {
    const jwt = getJWTToken();
    const response = await fetchWithTimeout(
      `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/prices`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getPlatformHeaders(),
          ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
        },
        credentials: 'include',
        body: JSON.stringify(body),
      },
      BACKEND_PRICES_TIMEOUT_MS,
    );
    if (!response.ok) throw new Error(`Backend prices responded ${response.status}`);
    const data = (await response.json()) as {
      symbols?: unknown;
      tokens?: unknown;
      coins?: unknown;
    };
    const symbols = positivePrices(data?.symbols);
    const tokens = positivePrices(data?.tokens);
    // A backend released before coin ids were added answers without `coins`;
    // that is "no coin prices", not a failure of the symbols and tokens.
    const coins = data?.coins === undefined ? {} : positivePrices(data.coins);
    // Anything but the expected shape is a failure, not "no prices": a miss is
    // remembered for minutes, so a misrouted reply mustn't be taken for one.
    if (!symbols || !tokens || !coins) throw new Error('Unexpected backend prices response');
    return { symbols, tokens, coins };
  } catch {
    backendPricesPausedUntil = Date.now() + BACKEND_PRICES_RETRY_MS;
    return undefined;
  }
};

const fetchAlchemyPricesBySymbol = async (symbols: string[]) => {
  // externalAxios (not the global axios): Alchemy 401s when the Solid JWT is
  // attached, which zeroes out every price on native builds. Its own
  // interceptor attaches the Alchemy JWT instead.
  const response = await externalAxios.get<TokenPriceUsd>(
    `${ALCHEMY_PRICES_URL}/by-symbol?${symbols.map(s => `symbols=${encodeURIComponent(s)}`).join('&')}`,
    { timeout: ALCHEMY_REQUEST_TIMEOUT_MS },
  );
  const prices = new Map<string, number>();
  for (const entry of response.data?.data ?? []) {
    const price = usdPrice(entry.prices);
    if (entry.symbol && price !== undefined) prices.set(entry.symbol.toUpperCase(), price);
  }
  return prices;
};

/** Keyed by upper-cased symbol: Alchemy upper-cases the symbols it echoes back. */
const alchemyPricesBySymbol = createBatchedLoader<number>({
  ...alchemyPriceCaching,
  chunk: symbols => {
    const chunks: string[][] = [];
    for (let i = 0; i < symbols.length; i += ALCHEMY_PRICE_BATCH_SIZE) {
      chunks.push(symbols.slice(i, i + ALCHEMY_PRICE_BATCH_SIZE));
    }
    return chunks;
  },
  fetchChunk: async symbols => {
    // A symbol past the route's limit isn't a real ticker; leaving it out keeps
    // it from failing the lookup for the others.
    const sendable = symbols.filter(s => s.length <= BACKEND_PRICES_MAX_SYMBOL_LENGTH);
    const fromBackend = sendable.length
      ? await fetchBackendPrices({ symbols: sendable })
      : undefined;
    if (fromBackend) {
      return new Map(
        Object.entries(fromBackend.symbols).map(([symbol, price]) => [symbol.toUpperCase(), price]),
      );
    }
    return fetchAlchemyPricesBySymbol(symbols);
  },
});

/** Keyed by `${chainId}:${lowercased address}`. */
const alchemyPricesByAddress = createBatchedLoader<number>({
  ...alchemyPriceCaching,
  // First fit, so tokens keep their order and each request stays within both
  // the address and the network cap. Tokens on chains the backend doesn't cover
  // never share a request with ones it does, so they can go to Alchemy alone.
  chunk: keys => {
    const chunks: { keys: string[]; networks: Set<string>; viaBackend: boolean }[] = [];
    for (const key of keys) {
      const chainId = Number(key.split(':')[0]);
      const network = ALCHEMY_NETWORKS[chainId];
      const viaBackend = BACKEND_PRICE_CHAIN_IDS.has(chainId);
      const chunk = chunks.find(
        c =>
          c.viaBackend === viaBackend &&
          c.keys.length < ALCHEMY_PRICE_BATCH_SIZE &&
          (c.networks.has(network) || c.networks.size < ALCHEMY_PRICE_MAX_NETWORKS),
      );
      if (chunk) {
        chunk.keys.push(key);
        chunk.networks.add(network);
      } else {
        chunks.push({ keys: [key], networks: new Set([network]), viaBackend });
      }
    }
    return chunks.map(c => c.keys);
  },
  fetchChunk: async keys => {
    const tokens = keys.map(key => {
      const [chainId, address] = key.split(':');
      return { chainId: Number(chainId), network: ALCHEMY_NETWORKS[Number(chainId)], address };
    });

    const viaBackend = tokens.every(({ chainId }) => BACKEND_PRICE_CHAIN_IDS.has(chainId));
    const sendable = viaBackend
      ? tokens
          .filter(({ address }) => ADDRESS_PATTERN.test(address))
          .map(({ chainId, address }) => ({ chainId, address }))
      : [];
    const fromBackend = sendable.length
      ? await fetchBackendPrices({ tokens: sendable })
      : undefined;
    // Keyed `${chainId}:${lowercased address}` by the backend too.
    if (fromBackend) return new Map(Object.entries(fromBackend.tokens));

    const response = await externalAxios.post<TokenPriceByAddress>(
      `${ALCHEMY_PRICES_URL}/by-address`,
      { addresses: tokens.map(({ network, address }) => ({ network, address })) },
      { timeout: ALCHEMY_REQUEST_TIMEOUT_MS },
    );
    // Alchemy echoes the network slug back, not the chain id, so map the
    // response entries onto the request to recover the chain id.
    const chainIdByNetwork = new Map(tokens.map(({ network, chainId }) => [network, chainId]));
    const prices = new Map<string, number>();
    for (const entry of response.data?.data ?? []) {
      const chainId = chainIdByNetwork.get(entry.network);
      const price = usdPrice(entry.prices);
      if (chainId === undefined || !entry.address || price === undefined) continue;
      prices.set(`${chainId}:${entry.address.toLowerCase()}`, price);
    }
    return prices;
  },
});

/** What the backend route accepts as a CoinGecko coin id; anything else would fail the request. */
const COIN_ID_PATTERN = /^[a-z0-9][a-z0-9._-]{0,99}$/;

/**
 * Keyed by lower-cased CoinGecko coin id. Answered by the backend only: it
 * prices every coin the app asks about from one CoinGecko cache shared by all
 * users, so the app holds no CoinGecko key and never calls CoinGecko itself.
 * The timings match the Alchemy lookups; the backend refreshes its cache every
 * two minutes, so asking it more often than once a minute gains nothing.
 */
const coinPricesById = createBatchedLoader<number>({
  ttlMs: ALCHEMY_PRICE_TTL_MS,
  missTtlMs: ALCHEMY_PRICE_MISS_TTL_MS,
  errorTtlMs: ALCHEMY_PRICE_ERROR_TTL_MS,
  maxStaleMs: ALCHEMY_PRICE_MAX_STALE_MS,
  chunk: ids => {
    const chunks: string[][] = [];
    for (let i = 0; i < ids.length; i += ALCHEMY_PRICE_BATCH_SIZE) {
      chunks.push(ids.slice(i, i + ALCHEMY_PRICE_BATCH_SIZE));
    }
    return chunks;
  },
  fetchChunk: async ids => {
    const fromBackend = await fetchBackendPrices({ coinIds: ids });
    if (!fromBackend) throw new Error('Backend prices unavailable');
    return new Map(Object.entries(fromBackend.coins));
  },
});

/** Drops every cached price and lifts any pause on the backend or on Alchemy. */
export const clearAlchemyPriceCache = () => {
  alchemyPricesBySymbol.clear();
  alchemyPricesByAddress.clear();
  coinPricesById.clear();
  backendPricesPausedUntil = 0;
};

/**
 * USD prices by CoinGecko coin id (e.g. `wrapped-bitcoin`), keyed by the ids as
 * passed — the `tokenId` swap tokens carry, and the native coin ids.
 *
 * Served by the backend's shared CoinGecko cache; lookups started in the same
 * tick share one request, and a price is reused by every caller for a minute.
 * Never throws: an id without a price, or one the backend couldn't be asked
 * about, is left out so the caller's next price source gets its turn.
 */
export const fetchCoinPricesById = async (ids: string[]): Promise<Record<string, number>> => {
  const wanted = [
    ...new Set(ids.filter(id => typeof id === 'string' && COIN_ID_PATTERN.test(id.toLowerCase()))),
  ];
  if (wanted.length === 0) return {};
  const prices = await coinPricesById.load(wanted.map(id => id.toLowerCase()));
  const byId: Record<string, number> = {};
  for (const id of wanted) {
    const price = prices.get(id.toLowerCase());
    if (price !== undefined) byId[id] = price;
  }
  return byId;
};

/**
 * USD prices by symbol from Alchemy's Prices API, keyed by the symbols as passed.
 *
 * Lookups started in the same tick share requests of up to 25 symbols, and a
 * price is reused by every caller for a minute. Never throws: a symbol without
 * a price, or one Alchemy couldn't be asked about (rate-limited, down), is left
 * out so the caller's next price source gets its turn.
 */
export const fetchTokenPricesBySymbol = async (
  symbols: string[],
): Promise<Record<string, number>> => {
  const wanted = [...new Set(symbols.filter(Boolean))];
  if (wanted.length === 0) return {};
  const prices = await alchemyPricesBySymbol.load(wanted.map(symbol => symbol.toUpperCase()));
  const bySymbol: Record<string, number> = {};
  for (const symbol of wanted) {
    const price = prices.get(symbol.toUpperCase());
    if (price !== undefined) bySymbol[symbol] = price;
  }
  return bySymbol;
};

/** USD price of one symbol, as a string; undefined when Alchemy has none to give. */
export const fetchTokenPriceUsd = async (token: string): Promise<string | undefined> => {
  const price = (await fetchTokenPricesBySymbol([token]))[token];
  return price === undefined ? undefined : String(price);
};

/**
 * USD prices for ERC-20s from Alchemy's Prices API, keyed by
 * `${chainId}:${lowercased address}`.
 *
 * Preferred over {@link fetchTokenPricesBySymbol} for ERC-20s: a contract
 * address identifies a token exactly, where a symbol does not (every chain has
 * its own "USDC", and plenty of scam tokens borrow a real ticker). Alchemy's
 * own token balances carry no price, so without this every Alchemy-sourced
 * ERC-20 arrives at quoteRate 0.
 *
 * Batched and cached like the symbol lookup, within the endpoint's limits of
 * 25 addresses and 3 networks per request. Never throws: a failed batch
 * resolves to no prices for that batch so the remaining price sources still
 * get their turn.
 */
export const fetchTokenPricesByAddress = async (
  tokens: { chainId: number; address: string }[],
): Promise<Record<string, number>> => {
  const keys = tokens
    .filter(({ chainId, address }) => !!ALCHEMY_NETWORKS[chainId] && !!address)
    .map(({ chainId, address }) => `${chainId}:${address.toLowerCase()}`);
  if (keys.length === 0) return {};
  return Object.fromEntries(await alchemyPricesByAddress.load(keys));
};

export const createKycLink = async (
  fullName: string,
  email: string,
  redirectUri: string,
  endorsements: string[],
  agreements?: KycLinkAgreements,
  consumerType?: RainConsumerType,
): Promise<KycLink> => {
  const jwt = getJWTToken();

  const body: Record<string, unknown> = {
    fullName,
    email,
    redirectUri,
    endorsements,
  };
  if (agreements != null) {
    body.agreements = agreements;
    if (consumerType != null) body.consumerType = consumerType;
  }

  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/kyc/link`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
    body: JSON.stringify(body),
  });

  if (!response.ok) throw response;

  return response.json();
};

export const getKycLink = async (kycLinkId: string): Promise<KycLink> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/kyc/link/${kycLinkId}`,
    {
      credentials: 'include',
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

export const getKycLinkFromBridge = async (
  kycLinkId: string,
): Promise<KycLinkFromBridgeResponse> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/kyc/kyc-link-from-bridge/${kycLinkId}`,
    {
      credentials: 'include',
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

/** Rain KYC: submit Persona inquiry ID after user completes Persona flow. Returns consumerId and kycStatus; only allow card creation when kycStatus === 'approved'. */
export const submitPersonaKyc = async (
  personaInquiryId: string,
): Promise<SubmitPersonaKycResponse> => {
  const jwt = getJWTToken();

  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/kyc/persona`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
    body: JSON.stringify({ personaInquiryId }),
  });

  if (!response.ok) throw response;

  return response.json();
};

/**
 * Persona sandbox: perform simulate action (e.g. approve_inquiry).
 * Backend should proxy to Persona. Only for non-production.
 */
export const personaSimulateAction = async (
  inquiryId: string,
  action: string,
): Promise<{ ok: boolean }> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/kyc/persona/simulate`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify({ inquiryId, action }),
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

/**
 * Card-activation consents collected on /card/ready.
 * Stored in MongoDB (rainKycAgreements) for compliance retention; not forwarded to Rain.
 */
export const submitCardConsents = async (consents: {
  agreedToEsign: boolean;
  agreedToAccountOpeningPrivacy: boolean;
  isTermsOfServiceAccepted: boolean;
  agreedToCertify: boolean;
  agreedToNoSolicitation: boolean;
}): Promise<{ id: string; createdAt: string }> => {
  const jwt = getJWTToken();

  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/kyc/consents`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
    body: JSON.stringify(consents),
  });

  // Same reason as `createCard` below: this runs inside the same activation
  // try-block, so a bare Response here is rendered as the generic
  // "Something went wrong. Please try again." too.
  if (!response.ok) throw await toApiError(response, 'Failed to record your card agreements');

  return response.json();
};

/** Rain KYC (in-house): single multipart POST with application fields + document files. Backend creates Rain application then uploads docs. */
export const submitRainKyc = async (formData: FormData): Promise<RainKycSubmitResponse> => {
  const jwt = getJWTToken();

  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/kyc/rain`, {
    method: 'POST',
    headers: {
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
    body: formData,
  });

  if (!response.ok) throw response;

  return response.json();
};

// --- Didit identity verification ---

/**
 * Error thrown by createDiditSession on a non-2xx response. Carries `status`
 * (so withRefreshToken's 401 detection keeps working) and the backend's stable
 * `code` (e.g. VERIFICATION_UNAVAILABLE) so the UI can branch on it.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly statusCode: number;
  readonly code?: string;
  /** The backend's `X-Request-Id` for the failed call; becomes the error Ref. */
  readonly requestId?: string;

  constructor(status: number, message: string, code?: string, requestId?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.statusCode = status;
    this.code = code;
    this.requestId = requestId;
  }
}

/**
 * Turn a non-2xx response into an ApiError, reading the backend's
 * `{ code, message }` envelope so callers can branch on a stable code instead of
 * an opaque throw. Falls back to `fallbackMessage` when the body isn't JSON.
 */
export const toApiError = async (
  response: Response,
  fallbackMessage: string,
): Promise<ApiError> => {
  let code: string | undefined;
  let message: string | undefined;
  let requestId = response.headers?.get?.('x-request-id') ?? undefined;
  try {
    const body = await response.json();
    if (body && typeof body === 'object') {
      if (typeof body.code === 'string') code = body.code;
      if (typeof body.message === 'string') message = body.message;
      else if (Array.isArray(body.message)) message = body.message.join(', ');
      // The body copy survives where CORS hides the header.
      if (typeof body.requestId === 'string') requestId = body.requestId;
    }
  } catch {
    // non-JSON error body — keep the generic fallback
  }
  return new ApiError(response.status, message ?? fallbackMessage, code, requestId);
};

/**
 * Create a Didit verification session. Backend creates the session and returns
 * session_id, session_token, verification_url.
 *
 * `flow` says which product is asking, and the backend gates on it: a `card`
 * session is the first paid step of a card application and is refused unless the
 * applicant holds the minimum savings deposit. `onramp` runs the same workflow
 * ungated — buying crypto with fiat is how a fiat-only user funds their savings
 * in the first place, so requiring a balance to verify for it would leave them
 * unable to fund the balance it requires. `va` is the virtual-account workflow.
 *
 * `countryCode` is read for the CARD flow only, and only to be REFUSED on: a
 * Didit session is a card application to Rain, and Rain must not take an
 * applicant Wirex serves. The backend prefers the user's stored country and
 * falls back to this one, which matters for the case that produced the bug —
 * an account seconds old has no stored country, so without this the server has
 * nothing to check and the applicant is pinned to Rain for good. Nothing here
 * is written as the user's residence, so an IP-detected country is safe to
 * send; the worst it can do is send a traveller to confirm where they live.
 */
export const createDiditSession = async (
  callback?: string,
  flow: 'card' | 'va' | 'onramp' = 'card',
  countryCode?: string,
): Promise<DiditSessionResponse> => {
  const jwt = getJWTToken();
  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/didit/session`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    body: JSON.stringify({
      ...(callback ? { callback } : {}),
      flow,
      ...(countryCode ? { countryCode } : {}),
    }),
  });
  if (!response.ok) {
    throw await toApiError(response, 'Failed to create verification session');
  }
  return response.json();
};

/**
 * Submit an already-approved identity verification to the card issuer, now that
 * the applicant is holding the minimum savings deposit again.
 *
 * Backs the "deposit and hold" step: verification passed, but the application
 * was parked because the deposit that cleared step one had been moved out. The
 * server re-reads the savings balance on-chain — once, at the moment of the
 * decision, never from a cache — and only submits if the money is really there.
 *
 * Resolves rather than throwing when the applicant is still short: the answer
 * comes back as `status: 'deposit_required'` with the balance the server read,
 * which the step renders as its own state.
 */
export const resumeRainKycForward = async (): Promise<ResumeRainForwardResponse> => {
  const jwt = getJWTToken();
  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/didit/rain-forward`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
  });
  if (!response.ok) {
    throw await toApiError(response, 'Failed to submit your application');
  }
  return response.json();
};

/**
 * Ask the backend to proxy GoodDollar's gasless faucet top-up for the caller's
 * signer EOA. GoodDollar's faucet API sends no CORS headers, so it can't be
 * called from the browser directly — the backend relays it server-side.
 */
export const topUpGoodDollarGas = async (
  account: string,
  chainId: number,
): Promise<{ success: boolean }> => {
  const jwt = getJWTToken();
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/gooddollar/top-wallet`,
    {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      body: JSON.stringify({ account, chainId }),
    },
  );
  if (!response.ok) {
    throw new ApiError(response.status, 'Failed to request gas top-up');
  }
  return response.json();
};

/** Get the current user's Didit verification status. */
export const getDiditVerificationStatus = async (): Promise<DiditVerificationStatusResponse> => {
  const jwt = getJWTToken();
  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/didit/status`, {
    credentials: 'include',
    headers: {
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
  });
  if (!response.ok) throw response;
  return response.json();
};

// --- Sumsub identity verification (Wirex card flow + TransFi onramp) ---

/**
 * Create a Sumsub WebSDK session. The backend mints an access token bound to
 * the user and returns it for the WebSDK. Mirrors createDiditSession's error
 * handling so the UI can branch on KYC_ALREADY_EXISTS / VERIFICATION_UNAVAILABLE.
 *
 * `flow` tells the backend which product is asking — it decides what gets
 * recorded against the user's card customer, not what the SDK shows.
 *
 * `country` is REQUIRED by the backend for the card flow, and only as a
 * fallback: it prefers the user's stored residence country and consults this
 * only for a user who has none, in which case `source` must be `manual` — a
 * country the user picked themselves. An IP guess is refused, because storing
 * it as residence would pin a traveller's card issuer to wherever their phone
 * was. Either refusal comes back as COUNTRY_REQUIRED, whose only answer is to
 * send the user to the country selection screen and retry. The onramp flow
 * ignores both fields.
 */
export const createSumsubSession = async (
  flow: SumsubSessionFlow = 'card',
  country?: { countryCode?: string; source?: 'ip' | 'manual' },
): Promise<SumsubSessionResponse> => {
  const jwt = getJWTToken();
  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/sumsub/session`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    body: JSON.stringify({
      flow,
      // Omitted rather than sent as undefined: the DTO validates the shape when
      // present, and an explicit null would fail it.
      ...(country?.countryCode && { countryCode: country.countryCode }),
      ...(country?.source && { countrySource: country.source }),
    }),
  });
  if (!response.ok) {
    let code: string | undefined;
    let message: string | undefined;
    try {
      const body = await response.json();
      if (body && typeof body === 'object') {
        if (typeof body.code === 'string') code = body.code;
        if (typeof body.message === 'string') message = body.message;
        else if (Array.isArray(body.message)) message = body.message.join(', ');
      }
    } catch {
      // non-JSON error body — keep the generic fallback
    }
    throw new ApiError(response.status, message ?? 'Failed to create verification session', code);
  }
  return response.json();
};

/** Get the current user's Sumsub verification status. */
export const getSumsubVerificationStatus = async (): Promise<SumsubVerificationStatusResponse> => {
  const jwt = getJWTToken();
  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/sumsub/status`, {
    credentials: 'include',
    headers: {
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
  });
  if (!response.ok) throw response;
  return response.json();
};

/**
 * Ask the backend which KYC + card providers a country routes to. Server-driven
 * so the Wirex/Sumsub geography can change without an app release.
 */
/**
 * Which providers a country routes to.
 *
 * `flow` matters: the backend gates the `card` answer on whether Wirex is enabled
 * in that environment, while `onramp` gets the ungated geographic answer because
 * TransFi's use of Sumsub is live independently. The backend defaults to the
 * gated `card` answer, so omitting it is the safe choice.
 *
 * The card answer is decided by the user's stored residence country, which the
 * backend reads off the caller's JWT rather than from the `countryCode`
 * parameter (that is only a fallback for a user with none stored yet). So it
 * still must not be cached across accounts — two users on the same device can
 * get different answers.
 */
export const getProviderRouting = async (
  countryCode: string,
  flow: 'card' | 'onramp' = 'card',
): Promise<ProviderRoutingResponse> => {
  const jwt = getJWTToken();
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/sumsub/provider-routing?countryCode=${encodeURIComponent(
      countryCode,
    )}&flow=${flow}`,
    {
      credentials: 'include',
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
    },
  );
  if (!response.ok) throw response;
  return response.json();
};

// The backend retrieves the customer by querying the database
export const getCustomer = async (): Promise<BridgeCustomerResponse | null> => {
  const jwt = getJWTToken();

  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/bridge-customer`, {
    credentials: 'include',
    headers: {
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
  });

  if (response.status === 404) return null;

  if (!response.ok) throw response;

  return response.json();
};

// The backend retrieves the customer by calling the Bridge API
export const getCustomerFromBridge = async (): Promise<CustomerFromBridgeResponse | null> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/bridge-customer/get-customer-from-bridge`,
    {
      credentials: 'include',
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
    },
  );

  if (response.status === 404) return null;

  if (!response.ok) throw response;

  return response.json();
};

export const getKycLinkForExistingCustomer = async (params: {
  endorsement: string;
  redirectUri: string;
}): Promise<KycLinkForExistingCustomer | null> => {
  const jwt = getJWTToken();

  const url = new URL('/accounts/v1/bridge-customer/kyc-link', EXPO_PUBLIC_FLASH_API_BASE_URL);

  url.search = new URLSearchParams({
    endorsement: params.endorsement,
    redirectUri: params.redirectUri,
  }).toString();

  const response = await fetch(url.toString(), {
    credentials: 'include',
    headers: {
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
  });

  if (response.status === 404) return null;
  if (!response.ok) throw response;

  return response.json();
};

export const getCustomerEndorsements = async (): Promise<BridgeCustomerEndorsement[] | null> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/bridge-customer/endorsements`,
    {
      credentials: 'include',
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
    },
  );

  if (response.status === 404) return null;

  if (!response.ok) throw response;

  return response.json();
};

export const createCard = async (): Promise<CardResponse> => {
  const jwt = getJWTToken();

  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
  });

  // Throwing the bare Response here is why every activation failure reached the
  // user as "Something went wrong. Please try again.": the caller renders
  // `error instanceof Error ? error.message : <fallback>`, and a Response is not
  // an Error, so the backend's reason — "Cards are not available in Bangladesh
  // (BD) yet.", "KYC is not approved." — was discarded unread every time.
  if (!response.ok) throw await toApiError(response, 'Failed to activate your card');

  return response.json();
};

export const orderPhysicalCard = async (options?: {
  productId?: string;
  virtualCardArt?: string;
  shipping?: {
    firstName?: string;
    lastName?: string;
    line1: string;
    line2?: string;
    city: string;
    region?: string;
    postalCode: string;
    countryCode: string;
    phoneNumber: string;
  };
}): Promise<CardResponse> => {
  const jwt = getJWTToken();

  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/physical`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
    body: JSON.stringify(options ?? {}),
  });

  if (!response.ok) throw response;

  return response.json();
};

export const getPhysicalCardStatus = async (): Promise<{
  hasPhysicalCard: boolean;
  cardId?: string;
  status?: string;
}> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/physical/status`,
    {
      credentials: 'include',
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

export const cancelPhysicalCard = async (cardId: string): Promise<{ message: string }> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/physical/cancel`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify({ cardId }),
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

export const getPhysicalCardShippingData = async (): Promise<{
  firstName?: string;
  lastName?: string;
  line1?: string;
  line2?: string;
  city?: string;
  region?: string;
  postalCode?: string;
  countryCode?: string;
  phoneNumber?: string;
}> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/physical/shipping-data`,
    {
      credentials: 'include',
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

// --- Wirex KYC questionnaire ---

/**
 * A refused questionnaire submission: the {@link ApiError} with the server's
 * per-question errors (`WIREX_QUESTIONNAIRE_INVALID`), so the screen can put
 * each message under its question.
 */
export class WirexQuestionnaireError extends ApiError {
  readonly answerErrors: WirexQuestionnaireAnswerError[];

  constructor(base: ApiError, answerErrors: WirexQuestionnaireAnswerError[]) {
    super(base.status, base.message, base.code, base.requestId);
    this.name = 'WirexQuestionnaireError';
    this.answerErrors = answerErrors;
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/** Text the screen may render: a string, or absent (nothing is shown). Never an object. */
const isOptionalText = (value: unknown): boolean =>
  value === undefined || value === null || typeof value === 'string';

/**
 * A condition the visibility rules can evaluate, or none. A partial one would
 * never hold, hiding its section or question without a word.
 */
const isCondition = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  (isRecord(value) &&
    typeof value.sectionId === 'string' &&
    typeof value.itemId === 'string' &&
    (value.operator === 'equals' || value.operator === 'notEquals') &&
    typeof value.value === 'string');

/**
 * Every level of the definition the screen reads: sections, their items, and
 * their options, including the text each one renders.
 */
const isQuestionnaireShape = (questionnaire: unknown): boolean =>
  isRecord(questionnaire) &&
  typeof questionnaire.id === 'string' &&
  Array.isArray(questionnaire.sections) &&
  questionnaire.sections.every(
    (section: unknown) =>
      isRecord(section) &&
      typeof section.id === 'string' &&
      isOptionalText(section.title) &&
      isOptionalText(section.description) &&
      isCondition(section.condition) &&
      Array.isArray(section.items) &&
      section.items.every(
        (item: unknown) =>
          isRecord(item) &&
          typeof item.id === 'string' &&
          typeof item.type === 'string' &&
          typeof item.required === 'boolean' &&
          isCondition(item.condition) &&
          isOptionalText(item.title) &&
          isOptionalText(item.description) &&
          isOptionalText(item.placeholder) &&
          Array.isArray(item.options) &&
          item.options.every(
            (option: unknown) =>
              isRecord(option) && typeof option.value === 'string' && isOptionalText(option.title),
          ),
      ),
  );

const QUESTIONNAIRE_STATES: unknown[] = ['required', 'processing', 'submitted'];

/** The whole response the screen renders: the questionnaire and the copy and limits around it. */
const isQuestionnaireResponse = (result: unknown): result is WirexQuestionnaireForUser =>
  isRecord(result) &&
  isQuestionnaireShape(result.questionnaire) &&
  QUESTIONNAIRE_STATES.includes(result.state) &&
  (result.deadline === null || typeof result.deadline === 'string') &&
  typeof result.title === 'string' &&
  typeof result.body === 'string' &&
  typeof result.dismissible === 'boolean' &&
  typeof result.textMaxLength === 'number' &&
  Number.isFinite(result.textMaxLength) &&
  result.textMaxLength > 0;

/** The questionnaire for this user, or null when they are not asked (404). */
export const getWirexQuestionnaire = async (): Promise<WirexQuestionnaireForUser | null> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/wirex-questionnaire`,
    {
      credentials: 'include',
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
    },
  );

  if (response.status === 404) return null;

  if (!response.ok) throw await toApiError(response, 'Could not load the questions.');

  const result: unknown = await response.json();
  // Network data is untrusted: a malformed response fails the query, not the render.
  if (!isQuestionnaireResponse(result)) {
    throw new Error('Could not load the questions.');
  }
  return result;
};

/** Send the answers. `submitted`: Wirex has them; `processing`: they are on their way. */
export const submitWirexQuestionnaire = async (body: {
  questionnaireId: string;
  answers: WirexQuestionnaireAnswers;
}): Promise<{ state: 'submitted' | 'processing' }> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/wirex-questionnaire`,
    {
      method: 'POST',
      credentials: 'include',
      headers: {
        ...getPlatformHeaders(),
        'Content-Type': 'application/json',
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      body: JSON.stringify(body),
    },
  );

  if (!response.ok) {
    const details = await response
      .clone()
      .json()
      .catch(() => null);
    const base = await toApiError(response, 'Could not send your answers.');
    const answerErrors: WirexQuestionnaireAnswerError[] = Array.isArray(details?.errors)
      ? details.errors.filter(
          (entry: Partial<WirexQuestionnaireAnswerError> | null) =>
            typeof entry?.sectionId === 'string' &&
            typeof entry.itemId === 'string' &&
            typeof entry.message === 'string',
        )
      : [];
    throw new WirexQuestionnaireError(base, answerErrors);
  }

  return response.json();
};

export const getCardStatus = async (): Promise<CardStatusResponse | null> => {
  const jwt = getJWTToken();

  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/status`, {
    credentials: 'include',
    headers: {
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
  });

  if (response.status === 404) return null;

  if (!response.ok) throw response;

  return response.json();
};

export const getCardDetails = async (): Promise<CardDetailsResponseDto | null> => {
  const jwt = getJWTToken();

  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/details`, {
    credentials: 'include',
    headers: {
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
  });

  // A user who has not issued a card yet has no details resource. Treat that as
  // the expected empty state, just like getCardStatus, instead of throwing a
  // Response that appears as a raw LogBox error in development.
  if (response.status === 404) return null;

  if (!response.ok) throw response;

  return response.json();
};

/** Rain only: GET card balance (all amounts in cents). Returns 400 "Balance is only available for Rain cards." for Bridge. */
export const getCardBalance = async (): Promise<CardBalanceResponseDto> => {
  const jwt = getJWTToken();

  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/balance`, {
    credentials: 'include',
    headers: {
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
  });

  if (!response.ok) throw response;
  return response.json();
};

export const getCashbackPercentage = async (): Promise<{ percentage: number }> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/cashback-percentage`,
    {
      credentials: 'include',
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
    },
  );
  return response.json();
};

/** Rain only: GET funding contracts (depositAddress, onramp). Returns 400 for Bridge. */
export const getCardContracts = async (): Promise<RainContractResponseDto[]> => {
  const jwt = getJWTToken();

  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/contracts`, {
    credentials: 'include',
    headers: {
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
  });

  if (!response.ok) throw response;

  return response.json();
};

/**
 * Rain Real-Time Funding: what this cardholder must approve, and whether they
 * have.
 *
 * Deliberately total — an account that is not offered RTF comes back
 * `eligible: false` with a reason rather than a 4xx, so the card screen can ask
 * on every open without an error state for a feature that simply is not on.
 */
export const getRainRtfStatus = async (): Promise<RainRtfStatus> => {
  const jwt = getJWTToken();

  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/rtf`, {
    credentials: 'include',
    headers: {
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
  });

  if (!response.ok) throw response;

  return response.json();
};

/**
 * Records that the cardholder accepted the Real-Time Funding Terms and granted
 * the allowances.
 *
 * Grants nothing. The allowance was created by the wallet's own signature, and
 * the backend reads the chain to see what actually landed before writing — so
 * calling this after a reverted transaction records the truth (no allowance)
 * rather than an authorization that does not exist. What it buys is the
 * compliance record of the consent, and a refreshed status so the card screen
 * flips on the same interaction instead of waiting out a cache.
 */
export const confirmRainRtf = async (body: RainRtfConfirmRequest): Promise<RainRtfStatus> => {
  const jwt = getJWTToken();

  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/rtf/confirm`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) throw response;

  return response.json();
};

/**
 * Rain only: how much collateral can actually be withdrawn to the wallet, read
 * from the collateral proxy on-chain. Use this for the withdraw screen's max —
 * `getCardBalance` reports credit-side spending power, which can be higher than
 * the collateral backing it. Returns 400 for Bridge.
 */
export const getCardCollateralAvailable = async (
  params: { tokenAddress?: string } = {},
): Promise<CardCollateralAvailableDto> => {
  const jwt = getJWTToken();
  const query = params.tokenAddress
    ? `?tokenAddress=${encodeURIComponent(params.tokenAddress)}`
    : '';

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/collateral/available${query}`,
    {
      credentials: 'include',
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

/**
 * Rain onramp automation: persistent virtual bank account (ACH + Wire).
 * Returns 404 when the user has not yet created an automation.
 */
export const getOnrampAutomation = async (): Promise<OnrampAutomationResponseDto | null> => {
  const jwt = getJWTToken();

  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/onramp-automations`, {
    credentials: 'include',
    headers: {
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
  });

  if (response.status === 404) return null;
  if (!response.ok) throw response;

  return response.json();
};

/**
 * Creates an onramp automation for the current user. Idempotent — the backend
 * returns the existing automation if one is already active. Throws a Response
 * with status 412 if Rain KYC is incomplete.
 */
export const createOnrampAutomation = async (
  rail: OnrampAutomationRail = 'ach',
): Promise<OnrampAutomationResponseDto> => {
  const jwt = getJWTToken();

  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/onramp-automations`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    body: JSON.stringify({ rail }),
  });

  if (!response.ok) throw response;

  return response.json();
};

// -----------------------------------------------------------------------------
// Wirex bank accounts — EUR SEPA (IBAN) and USD ACH
// -----------------------------------------------------------------------------

const WIREX_BANK_BASE = `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/bank-accounts`;

const wirexBankHeaders = (withBody = false) => {
  const jwt = getJWTToken();
  return {
    ...(withBody ? { 'Content-Type': 'application/json' } : {}),
    ...getPlatformHeaders(),
    ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
  };
};

/**
 * Per-rail capability state plus any provisioned requisites.
 *
 * Always 200 — a user with no Wirex account comes back as
 * `{ rails: [], isWirexUser: false }` rather than a 404, so the caller reads
 * that flag instead of handling an error.
 *
 * `countryHint` is where the app thinks the user is. The server routes on it
 * only for a user with no residence on file, and stores nothing.
 */
export const getWirexBankOverview = async (countryHint?: string): Promise<WirexBankOverviewDto> => {
  // Not `new URL()`: the base is relative on web when the API is same-origin.
  const query = countryHint
    ? `?${new URLSearchParams({ country: countryHint.toUpperCase() }).toString()}`
    : '';

  const response = await fetch(`${WIREX_BANK_BASE}${query}`, {
    credentials: 'include',
    headers: wirexBankHeaders(),
  });

  if (!response.ok) throw response;

  return response.json();
};

/**
 * Provision a rail. Idempotent — safe to call whenever the screen opens.
 *
 * Throws the Response with status 409 when the rail needs the wallet-link flow
 * instead; the body carries `activationPath: "walletLink"`.
 */
export const activateWirexBankAccount = async (
  accountType: WirexBankAccountType,
): Promise<WirexBankRailStatusDto> => {
  const response = await fetch(`${WIREX_BANK_BASE}/activate`, {
    method: 'POST',
    credentials: 'include',
    headers: wirexBankHeaders(true),
    body: JSON.stringify({ accountType }),
  });

  if (!response.ok) throw response;

  return response.json();
};

/** Step 1 of wallet-linked activation: the challenge to sign. */
export const initWirexWalletLink = async (): Promise<WirexWalletLinkChallengeDto> => {
  const response = await fetch(`${WIREX_BANK_BASE}/link/init`, {
    method: 'POST',
    credentials: 'include',
    headers: wirexBankHeaders(true),
    body: JSON.stringify({}),
  });

  if (!response.ok) throw response;

  return response.json();
};

/**
 * Step 3 of wallet-linked activation: submit the signature.
 *
 * A rejected signature is terminal for that challenge — re-run init for a fresh
 * one rather than resubmitting.
 */
export const completeWirexWalletLink = async (
  signedChallenge: string,
): Promise<WirexBankRailStatusDto> => {
  const response = await fetch(`${WIREX_BANK_BASE}/link/complete`, {
    method: 'POST',
    credentials: 'include',
    headers: wirexBankHeaders(true),
    body: JSON.stringify({ signedChallenge }),
  });

  if (!response.ok) throw response;

  return response.json();
};

/**
 * Price an outbound transfer, per token the user could pay with.
 *
 * The recipient is fully validated here — including the IBAN checksum, which
 * Wirex itself does not check — so a mistyped digit fails before the user has
 * confirmed anything.
 */
export const estimateWirexBankTransfer = async (
  request: WirexBankTransferEstimateRequest,
): Promise<WirexBankTransferEstimateDto> => {
  const response = await fetch(`${WIREX_BANK_BASE}/transfers/estimate`, {
    method: 'POST',
    credentials: 'include',
    headers: wirexBankHeaders(true),
    body: JSON.stringify(request),
  });

  if (!response.ok) throw response;

  return response.json();
};

/** Execute a priced transfer. The returned `id` is the Wirex activity id. */
export const createWirexBankTransfer = async (
  request: WirexBankTransferExecuteRequest,
): Promise<WirexBankTransferDto> => {
  const response = await fetch(`${WIREX_BANK_BASE}/transfers`, {
    method: 'POST',
    credentials: 'include',
    headers: wirexBankHeaders(true),
    body: JSON.stringify(request),
  });

  if (!response.ok) throw response;

  return response.json();
};

/** Outbound transfer history, newest first. */
export const getWirexBankTransfers = async (limit?: number): Promise<WirexBankTransferDto[]> => {
  const query = limit ? `?limit=${limit}` : '';
  const response = await fetch(`${WIREX_BANK_BASE}/transfers${query}`, {
    credentials: 'include',
    headers: wirexBankHeaders(),
  });

  if (!response.ok) throw response;

  return response.json();
};

// -----------------------------------------------------------------------------
// Wallet top-up — Apple Pay / Google Pay through Wirex's hosted checkout
// -----------------------------------------------------------------------------

const WALLET_TOPUP_BASE = `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/wallet-topup`;

const walletTopUpHeaders = (withBody = false) => {
  const jwt = getJWTToken();
  return {
    ...(withBody ? { 'Content-Type': 'application/json' } : {}),
    ...getPlatformHeaders(),
    ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
  };
};

/**
 * Whether this user is offered the top-up, and what the checkout needs to load.
 *
 * Always 200: an unavailable user comes back as `available: false` with the
 * reason. The cohort and kill-switch checks answer without a Wirex call.
 */
export const getWalletTopUpAvailability = async (): Promise<WalletTopUpAvailability> => {
  const response = await fetch(`${WALLET_TOPUP_BASE}/availability`, {
    credentials: 'include',
    headers: walletTopUpHeaders(),
  });

  if (!response.ok) throw response;

  // An incomplete "yes" fails like a request would, so the row stays hidden.
  return readWalletTopUpResponse(response, isWalletTopUpAvailability);
};

/**
 * Price a top-up and mint the checkout token Wirex's checkout executes it with.
 *
 * Throws a `WalletTopUpRequestError` carrying the backend's `{ message, code }`:
 * the amount step shows a 400's and a 429's message (they name the limit), and
 * a Response body can only be read once.
 */
export const createWalletTopUpQuote = async (
  body: WalletTopUpQuoteRequest,
): Promise<WalletTopUpQuoteResponse> => {
  const response = await fetch(`${WALLET_TOPUP_BASE}/quote`, {
    method: 'POST',
    credentials: 'include',
    headers: walletTopUpHeaders(true),
    body: JSON.stringify(body),
  });

  if (!response.ok) throw await toWalletTopUpRequestError(response);

  // An incomplete quote fails here, under the amount, rather than in the review step.
  return readWalletTopUpResponse(response, isWalletTopUpQuoteResponse);
};

/** One of the user's top-ups, refreshed from Wirex while it is still moving. */
export const getWalletTopUp = async (estimationId: string): Promise<WalletTopUpRecord> => {
  const response = await fetch(`${WALLET_TOPUP_BASE}/${encodeURIComponent(estimationId)}`, {
    credentials: 'include',
    headers: walletTopUpHeaders(),
  });

  if (!response.ok) throw response;

  return response.json();
};

// -----------------------------------------------------------------------------
// TransFi buy-crypto onramp
// -----------------------------------------------------------------------------

/**
 * TransFi calls throw a typed TransfiError rather than the raw Response every
 * other endpoint here throws: the buy-crypto screens need the failure's `code`
 * and `action` to decide what to show, and a Response body can only be read
 * once — consuming it in a component is too late.
 */
const transfiHeaders = () => {
  const jwt = getJWTToken();
  return {
    ...getPlatformHeaders(),
    ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
  };
};

/** Buy-crypto gating status: ready | can_share | needs_kyc | pending | rejected. */
export const getTransfiStatus = async (): Promise<TransfiStatusResponse> => {
  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/transfi/status`, {
    credentials: 'include',
    headers: transfiHeaders(),
  });
  if (!response.ok) throw await toTransfiError(response);
  return response.json();
};

/** Forward the user's approved Didit KYC to TransFi (after consent). */
export const shareTransfiKyc = async (): Promise<TransfiStatusResponse> => {
  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/transfi/kyc/share`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...transfiHeaders() },
  });
  if (!response.ok) throw await toTransfiError(response);
  return response.json();
};

/**
 * Ask TransFi for a hosted KYC link after it couldn't verify the documents we
 * shared. Resolves with `kycUrl` when there is a flow to open, or with the
 * refreshed gating status when TransFi refuses one (already submitted,
 * terminally rejected).
 */
export const retryTransfiKyc = async (): Promise<TransfiKycRetryResponse> => {
  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/transfi/kyc/retry`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...transfiHeaders() },
  });
  if (!response.ok) throw await toTransfiError(response);
  return response.json();
};

/**
 * Ask TransFi for its verification page for the next KYC level, after an order
 * was refused with STANDARD_KYC_REQUIRED / ENHANCED_KYC_REQUIRED. Resolves with
 * `kycUrl` to open, or `status: 'pending'` when TransFi is already reviewing.
 */
export const upgradeTransfiKyc = async (
  level: TransfiKycLevel,
): Promise<TransfiKycUpgradeResponse> => {
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/transfi/kyc/upgrade`,
    {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...transfiHeaders() },
      body: JSON.stringify({ level }),
    },
  );
  if (!response.ok) throw await toTransfiError(response);
  return response.json();
};

/**
 * Supply the address/phone TransFi needs when the verified identity didn't
 * carry them, then re-share. Resolves with the refreshed gating status.
 */
export const completeTransfiProfile = async (
  profile: TransfiProfileInput,
): Promise<TransfiStatusResponse> => {
  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/transfi/profile`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...transfiHeaders() },
    body: JSON.stringify(profile),
  });
  if (!response.ok) throw await toTransfiError(response);
  return response.json();
};

/** Supported currencies, default, and USDC token for the amount screen. */
export const getTransfiPaymentConfig = async (): Promise<TransfiPaymentConfig> => {
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/transfi/payment-config`,
    { credentials: 'include', headers: transfiHeaders() },
  );
  if (!response.ok) throw await toTransfiError(response);
  return response.json();
};

/** Payment methods available for a selected fiat currency. */
export const getTransfiPaymentMethods = async (
  currency: string,
): Promise<TransfiPaymentMethodOption[]> => {
  const params = new URLSearchParams({ currency });
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/transfi/payment-methods?${params.toString()}`,
    { credentials: 'include', headers: transfiHeaders() },
  );
  if (!response.ok) throw await toTransfiError(response);
  return response.json();
};

/** Onramp quote for a USDC amount (fiat cost + fees + limits). */
export const getTransfiQuote = async (
  amount: string,
  currency?: string,
  paymentCode?: string,
  signal?: AbortSignal,
): Promise<TransfiQuote> => {
  const params = new URLSearchParams({ amount });
  if (currency) params.set('currency', currency);
  if (paymentCode) params.set('paymentCode', paymentCode);
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/transfi/quote?${params.toString()}`,
    { credentials: 'include', headers: transfiHeaders(), signal },
  );
  if (!response.ok) throw await toTransfiError(response);
  return response.json();
};

/** Create an onramp order; returns the hosted payUrl. Throws Response 412 if KYC incomplete. */
export const createTransfiOrder = async (
  usdcAmount: string,
  paymentCode: string,
  currency?: string,
): Promise<TransfiCreateOrderResponse> => {
  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/transfi/orders`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...transfiHeaders() },
    body: JSON.stringify({ usdcAmount, paymentCode, currency }),
  });
  if (!response.ok) throw await toTransfiError(response);
  return response.json();
};

/** Poll a TransFi order's status. */
export const getTransfiOrder = async (orderId: string): Promise<TransfiOrderStatusResponse> => {
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/transfi/orders/${orderId}`,
    { credentials: 'include', headers: transfiHeaders() },
  );
  if (!response.ok) throw await toTransfiError(response);
  return response.json();
};

// -----------------------------------------------------------------------------
// TransFi cash-out (offramp). Same error contract as the buy-crypto calls.
// -----------------------------------------------------------------------------

const CASHOUT_BASE = () => `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/transfi/cashout`;

/** Payout currencies, a suggested default, and the chain the USDC leaves from. */
export const getTransfiCashoutConfig = async (): Promise<TransfiCashoutConfig> => {
  const response = await fetch(`${CASHOUT_BASE()}/config`, {
    credentials: 'include',
    headers: transfiHeaders(),
  });
  if (!response.ok) throw await toTransfiError(response);
  return response.json();
};

/** Payout methods for a currency, each with the fields TransFi needs for it. */
export const getTransfiCashoutPaymentMethods = async (
  currency: string,
): Promise<TransfiCashoutPaymentMethod[]> => {
  const params = new URLSearchParams({ currency });
  const response = await fetch(`${CASHOUT_BASE()}/payment-methods?${params.toString()}`, {
    credentials: 'include',
    headers: transfiHeaders(),
  });
  if (!response.ok) throw await toTransfiError(response);
  return response.json();
};

/** The USDC limits for one cash-out through a payout method. */
export const getTransfiCashoutLimits = async (
  currency: string,
  paymentCode: string,
): Promise<TransfiCashoutLimits> => {
  const params = new URLSearchParams({ currency, paymentCode });
  const response = await fetch(`${CASHOUT_BASE()}/limits?${params.toString()}`, {
    credentials: 'include',
    headers: transfiHeaders(),
  });
  if (!response.ok) throw await toTransfiError(response);
  // A malformed body fails the query, and the screen checks only the balance.
  const limits = readCashoutLimits(await response.json());
  if (!limits) throw new Error('Cash-out limits response is malformed');
  return limits;
};

/** What a USDC amount pays out in the chosen currency and method. */
export const getTransfiCashoutQuote = async (
  amount: string,
  currency: string,
  paymentCode: string,
  signal?: AbortSignal,
): Promise<TransfiCashoutQuote> => {
  const params = new URLSearchParams({ amount, currency, paymentCode });
  const response = await fetch(`${CASHOUT_BASE()}/quote?${params.toString()}`, {
    credentials: 'include',
    headers: transfiHeaders(),
    signal,
  });
  if (!response.ok) throw await toTransfiError(response);
  return response.json();
};

/** Open a cash-out; resolves with where to send the USDC. */
export const createTransfiCashoutOrder = async (body: {
  usdcAmount: string;
  currency: string;
  paymentCode: string;
  paymentDetails: Record<string, string>;
}): Promise<TransfiCashoutDepositInstructions> => {
  const response = await fetch(`${CASHOUT_BASE()}/orders`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...transfiHeaders() },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw await toTransfiError(response);
  return response.json();
};

/** Record the hash of the USDC transfer that funds a cash-out. */
export const submitTransfiCashoutDeposit = async (
  orderId: string,
  txHash: string,
): Promise<TransfiCashoutOrderStatus> => {
  const response = await fetch(`${CASHOUT_BASE()}/orders/${orderId}/deposit`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...transfiHeaders() },
    body: JSON.stringify({ txHash }),
  });
  if (!response.ok) throw await toTransfiError(response);
  return response.json();
};

/** Poll a cash-out's status. */
export const getTransfiCashoutOrder = async (
  orderId: string,
): Promise<TransfiCashoutOrderStatus> => {
  const response = await fetch(`${CASHOUT_BASE()}/orders/${orderId}`, {
    credentials: 'include',
    headers: transfiHeaders(),
  });
  if (!response.ok) throw await toTransfiError(response);
  return response.json();
};

// -----------------------------------------------------------------------------
// Scan to Pay (TransFi QR payouts). Same error contract as cash-out:
// `{ code, message, action }`, read into a TransfiError.
// -----------------------------------------------------------------------------

const QR_PAY_BASE = () => `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/transfi/qr-pay`;

/**
 * Currencies open, the chains the USDC can come from, and how long a quote
 * lasts. A body without those is refused like a failed request.
 */
export const getQrPayConfig = async (): Promise<QrPayConfig> => {
  const response = await fetch(`${QR_PAY_BASE()}/config`, {
    credentials: 'include',
    headers: transfiHeaders(),
  });
  if (!response.ok) throw await toTransfiError(response);
  const config = readQrPayConfig(await response.json().catch(() => undefined));
  if (!config) {
    throw new TransfiError(
      TRANSFI_ERROR_CODE.UNKNOWN,
      'retry',
      'Scan to Pay isn’t available right now. Try again in a moment.',
      0,
    );
  }
  return config;
};

/**
 * Read a scanned code: its rail, merchant, and amount if it fixes one. A POST,
 * so the raw code never lands in a URL. `currency` is only a hint for a code
 * that isn't EMVCo (TransFi's `sandbox_qr_…` codes).
 */
export const decodeQrPayCode = async (
  qrCode: string,
  currency?: string,
): Promise<QrPayDecodeResult> => {
  const response = await fetch(`${QR_PAY_BASE()}/decode`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...transfiHeaders() },
    body: JSON.stringify(currency ? { qrCode, currency } : { qrCode }),
  });
  if (!response.ok) throw await toTransfiError(response);
  return response.json();
};

/** Price a decoded code. `localAmount` is required for a static code only. */
export const getQrPayQuote = async (
  decodeId: string,
  localAmount?: string,
  signal?: AbortSignal,
): Promise<QrPayQuote> => {
  const response = await fetch(`${QR_PAY_BASE()}/quote`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...transfiHeaders() },
    body: JSON.stringify(localAmount ? { decodeId, localAmount } : { decodeId }),
    signal,
  });
  if (!response.ok) throw await toTransfiError(response);
  return response.json();
};

/**
 * Open a payment from a live quote; resolves with where to send exactly how
 * much USDC. The same `idempotencyKey` returns the same payment, so a retried
 * press never opens a second one.
 */
export const createQrPayment = async (
  body: { quoteId: string; chainId: number; tokenSymbol: string },
  idempotencyKey: string,
): Promise<QrPayPayment> => {
  const response = await fetch(`${QR_PAY_BASE()}/payments`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
      ...transfiHeaders(),
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw await toTransfiError(response);
  return response.json();
};

/** Report the on-chain hash of the USDC transfer that funds a payment. */
export const submitQrPayFunding = async (
  paymentId: string,
  txHash: string,
): Promise<QrPayPayment> => {
  const response = await fetch(
    `${QR_PAY_BASE()}/payments/${encodeURIComponent(paymentId)}/funding`,
    {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...transfiHeaders() },
      body: JSON.stringify({ txHash }),
    },
  );
  if (!response.ok) throw await toTransfiError(response);
  return response.json();
};

/** Poll a payment. */
export const getQrPayment = async (paymentId: string): Promise<QrPayPayment> => {
  const response = await fetch(`${QR_PAY_BASE()}/payments/${encodeURIComponent(paymentId)}`, {
    credentials: 'include',
    headers: transfiHeaders(),
  });
  if (!response.ok) throw await toTransfiError(response);
  return response.json();
};

/** Rain MPP: wallet eligibility, or null when there is no card to provision. */
export const getWalletEligibility = async (): Promise<WalletEligibilityResponse | null> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/wallet/eligibility`,
    {
      credentials: 'include',
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
    },
  );

  // Card status can be cached after a card is removed or while one is being
  // issued. The backend's "Card not found" is an empty eligibility result,
  // rather than a failed operation to retry and print as a raw LogBox error.
  if (response.status === 404) return null;

  if (!response.ok) throw response;

  return response.json();
};

/** Rain MPP: GET card credentials for MppCardDataParameters. Throw Response on non-OK. */
export const getMppCredentials = async (): Promise<MppCredentialsResponse> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/wallet/mpp-credentials`,
    {
      credentials: 'include',
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

/** Rain Web Provisioning: POST get token for Apple Pay web provisioning (jwtResolverCallback). */
export const getWebProvisioningToken = async (): Promise<WebProvisioningTokenResponse> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/wallet/web-provisioning-token`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify({}),
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

/** Wallet Extension: GET cards for Issuer Non-UI Extension (auth via Bearer token from App Group). */
export const getExtensionCards = async (bearerToken: string): Promise<ExtensionCardsResponse> => {
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/wallet/extension-cards`,
    {
      credentials: 'include',
      headers: {
        ...getPlatformHeaders(),
        Authorization: `Bearer ${bearerToken}`,
      },
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

/** Rain MPP: POST create provisioning session (if backend/MeaWallet require it). Throw Response on non-OK. */
export const createProvisioningSession = async (
  body: ProvisioningSessionRequest = {},
): Promise<ProvisioningSessionResponse> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/wallet/provisioning-session`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify(body),
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

export const addToCardWaitlist = async (
  email: string,
  countryCode: string,
): Promise<CardWaitlistResponse> => {
  const jwt = getJWTToken();

  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/card-waitlist`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      ...getPlatformHeaders(),
      'Content-Type': 'application/json',
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    body: JSON.stringify({ email, countryCode }),
  });

  if (!response.ok) throw response;

  return response.json();
};

export const checkCardAccess = async (countryCode: string): Promise<CardAccessResponse> => {
  const jwt = getJWTToken();
  const url = new URL('/accounts/v1/cards/check-access', EXPO_PUBLIC_FLASH_API_BASE_URL);
  url.searchParams.append('countryCode', countryCode.toUpperCase());

  const response = await fetch(url.toString(), {
    credentials: 'include',
    headers: {
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
  });

  if (!response.ok) throw response;

  return response.json();
};

/**
 * Whether the Rain virtual account can be opened on an ID from `countryCode`,
 * and which provider the user's account comes from. `residence` is where the
 * app thinks the user lives, used only when the server has none on file.
 */
export const checkVaAccess = async (
  countryCode: string,
  residence?: string,
): Promise<VaAccessResponse> => {
  const jwt = getJWTToken();
  const url = new URL('/accounts/v1/didit/check-va-access', EXPO_PUBLIC_FLASH_API_BASE_URL);
  url.searchParams.append('countryCode', countryCode.toUpperCase());
  if (residence) url.searchParams.append('residence', residence.toUpperCase());

  const response = await fetch(url.toString(), {
    credentials: 'include',
    headers: {
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
  });

  if (!response.ok) throw response;

  return response.json();
};

export const checkCardWaitlistStatus = async (email: string): Promise<CardWaitlistResponse> => {
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/card-waitlist/check?email=${encodeURIComponent(email)}`,
    {
      credentials: 'include',
      headers: {
        ...getPlatformHeaders(),
      },
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

export const fetchLayerZeroBridgeTransactions = async (
  transactionHash: string,
): Promise<LayerZeroTransaction> => {
  const response = await axios.get(
    `https://scan.layerzero-api.com/v1/messages/tx/${transactionHash}`,
  );
  return response.data;
};

/**
 * Record that the user hit a "not available in your region" pop-up, so the
 * country shows up in the lead list we activate when it opens.
 *
 * Never throws: this is passive capture behind a pop-up the user is already
 * looking at, and a logging failure must not change what they see.
 */
export const logRegionInterest = async (payload: RegionInterestPayload): Promise<boolean> => {
  try {
    const jwt = getJWTToken();

    const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/region-interest`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      body: JSON.stringify(payload),
    });

    return response.ok;
  } catch (error) {
    console.error('Error logging region interest:', error);
    return false;
  }
};

export const fetchPoints = async (): Promise<Points> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_REWARDS_API_BASE_URL}/rewards/v1/points/user-summary`,
    {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );

  if (!response.ok) throw response;
  return response.json();
};

/**
 * How points are earned for the signed-in user: the season (if any), its rates,
 * the Season 1 rates that apply until it starts, and the user's own multiplier,
 * bonuses and season points. A backend without points seasons answers 404, so
 * callers treat any failure as "no season info", never as a blocker.
 */
export const fetchPointsProgram = async (): Promise<PointsProgramView> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_REWARDS_API_BASE_URL}/rewards/v1/points/program`,
    {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );

  if (!response.ok) throw response;
  // Checked before use: a malformed reply fails the query, and callers fall
  // back to the Season 1 copy instead of throwing while they render.
  return parsePointsProgramView(await response.json());
};

export const fetchReferralSummary = async (): Promise<ReferralSummary> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_REWARDS_API_BASE_URL}/rewards/v1/referral/summary`,
    {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );

  if (!response.ok) throw response;
  return response.json();
};

/**
 * Referral program v4: terms, totals, every invited friend (v4 and legacy) and
 * the user's own invite. `terms.enabled === false` — or any failure, 404
 * included while the endpoint is not deployed — means the app keeps today's
 * referral program, so callers treat an error as "off", never as a blocker.
 */
export const fetchReferralV4Summary = async (): Promise<ReferralV4Summary> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_REWARDS_API_BASE_URL}/rewards/v1/referral/v4/summary`,
    {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );

  if (!response.ok) throw response;
  return response.json();
};

/**
 * Who a referral code belongs to and what the friend gets. Public — the invite
 * page and the signup "Invite code" field read it before there is a session —
 * so no auth header. An unknown code is `{ valid: false }`, not a 404.
 */
export const fetchReferralInvite = async (code: string): Promise<ReferralInviteLookup> => {
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/referral/invite/${encodeURIComponent(code)}`,
    {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
      },
    },
  );

  if (!response.ok) throw response;
  return response.json();
};

/** The user's card credit: what is left, what is held, and where it came from. */
export const fetchCardCreditSummary = async (): Promise<CardCreditSummary> => {
  const jwt = getJWTToken();

  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/card-credit`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
  });

  if (!response.ok) throw response;
  return response.json();
};

/** Card credit grants, holds, spends and refunds, newest first. */
export const fetchCardCreditHistory = async (
  params: { limit?: number; before?: string } = {},
): Promise<CardCreditHistoryResponse> => {
  const jwt = getJWTToken();
  // Not `new URL()`: the base is relative on web when the API is same-origin.
  const query = new URLSearchParams();
  if (params.limit) query.set('limit', String(params.limit));
  if (params.before) query.set('before', params.before);
  const search = query.toString();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/card-credit/history${search ? `?${search}` : ''}`,
    {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );

  if (!response.ok) throw response;
  return response.json();
};

export const fetchLeaderboardUsers = async (params: {
  pageSize?: string;
  page?: string;
}): Promise<LeaderboardResponse> => {
  const jwt = getJWTToken();
  const searchParams = new URLSearchParams();

  if (params.pageSize) searchParams.append('pageSize', params.pageSize);
  if (params.page) searchParams.append('page', params.page);

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_REWARDS_API_BASE_URL}/rewards/v1/points/leaderboard?${searchParams.toString()}`,
    {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );

  if (!response.ok) throw response;
  return response.json();
};

export const mockFetchRewardsUserData = async (): Promise<RewardsUserData> => {
  return Promise.resolve(MOCK_REWARDS_USER_DATA);
};

export const fetchRewardsUserData = async (): Promise<RewardsUserData> => {
  const jwt = getJWTToken();
  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/rewards/user-data`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
  });
  if (!response.ok) throw response;
  return response.json();
};

export const optInToRewards = async (): Promise<RewardsUserData> => {
  const jwt = getJWTToken();
  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/rewards/opt-in`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
  });
  if (!response.ok) throw response;
  return response.json();
};

/**
 * Start the tier trial the user has been given — an admin gift, or the welcome
 * offer they qualified for.
 *
 * The duration runs from this call rather than from when the trial was issued,
 * so nothing is lost by leaving a gift unopened. Idempotent server-side: a
 * double tap reports the running trial instead of restarting its clock.
 *
 * Returns the whole rewards payload so the new tier and its countdown can be
 * painted from one response.
 */
export const activateTierTrial = async (): Promise<RewardsUserData> => {
  const jwt = getJWTToken();
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/rewards/trial/activate`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );
  if (!response.ok) throw response;
  return response.json();
};

/**
 * The signed-in user's yield boost: their tier's rate, and what they have
 * earned and can claim, in soFUSE and USD.
 */
export const fetchYieldBoostSummary = async (): Promise<YieldBoostSummary> => {
  const jwt = getJWTToken();
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/rewards/yield-boost`,
    {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );
  if (!response.ok) throw response;
  return response.json();
};

/**
 * Claim the yield boost the user has earned. The backend pays it in soFUSE from
 * its payout wallet, so there is nothing for the user to sign.
 *
 * Answers once the transfer is mined, or with the claim still `submitted` when
 * it takes longer. Throws an {@link ApiError} carrying the backend's reason —
 * nothing to claim yet, today's limit reached, claims paused — for the card to
 * show as is.
 */
export const claimYieldBoost = async (): Promise<YieldBoostClaimResult> => {
  const jwt = getJWTToken();
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/rewards/yield-boost/claim`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );
  if (!response.ok) throw await toApiError(response, "Couldn't claim your yield boost");
  return response.json();
};

/**
 * What each tier costs by either route, what the user has already locked or
 * bought, and the addresses to build the transactions against.
 *
 * One request rather than three: the upgrade screen prices an offer against a
 * balance, and fetching those apart is how a screen ends up showing one from a
 * moment the other no longer belongs to.
 *
 * Asks for the payment modes this build can complete beyond the module charge
 * every build supports — see `TIER_MEMBERSHIP_PAYMENT_MODES`.
 */
export const fetchTierMembership = async (): Promise<TierMembershipState> => {
  const jwt = getJWTToken();
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/tier-membership?paymentModes=${TIER_MEMBERSHIP_PAYMENT_MODES}`,
    {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );
  if (!response.ok) throw response;
  return response.json();
};

/**
 * Report that a FUSE lock landed.
 *
 * Nothing about the lock is stored server-side — the chain has it — but this is
 * what drops the cached position so the tier just bought shows up immediately,
 * and what registers the user for the automatic return when the term is up.
 */
export const confirmTierLock = async (body: {
  transactionHash: string;
}): Promise<TierMembershipState> => {
  const jwt = getJWTToken();
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/tier-membership/lock/confirm`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify(body),
    },
  );
  if (!response.ok) throw response;
  return response.json();
};

/**
 * Report that the subscribe transaction landed, and take the first payment.
 *
 * Fails when the first charge cannot be taken, with the module's own reason —
 * "insufficient balance" rather than "something went wrong".
 */
export const confirmTierSubscription = async (body: {
  tier: RewardsTier;
  transactionHash: string;
  /**
   * The cross-chain transfer that brought the USDC in, when it was bridged.
   * The backend reads it back from LI.FI and lets the first charge absorb what
   * the bridge took, so a transfer that landed a little short still pays.
   */
  funding?: { transactionHash: string; fromChainId: number };
}): Promise<TierMembershipState> => {
  const jwt = getJWTToken();
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/tier-membership/subscription/confirm`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify(body),
    },
  );
  if (!response.ok) throw response;
  return response.json();
};

/**
 * Report that a `transfer`-mode upgrade landed: the first year paid to the
 * treasury and the new mandate signed, in one transaction.
 *
 * Ends the membership it replaces and starts the new one from now. There is
 * no `funding` here — an upgrade has no bridge-fee cover, so the transfer in
 * that transaction is the whole payment.
 */
export const upgradeTierSubscription = async (body: {
  tier: RewardsTier;
  transactionHash: string;
}): Promise<TierMembershipState> => {
  const jwt = getJWTToken();
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/tier-membership/subscription/upgrade`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify(body),
    },
  );
  if (!response.ok) throw response;
  return response.json();
};

/** Stop a membership renewing. The tier runs to the end of the paid period. */
export const cancelTierSubscription = async (body: {
  reason?: string;
}): Promise<TierSubscription> => {
  const jwt = getJWTToken();
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/tier-membership/subscription/cancel`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify(body),
    },
  );
  if (!response.ok) throw response;
  return response.json();
};

/** Undo a cancellation while the paid period is still running. */
export const resumeTierSubscription = async (): Promise<TierSubscription> => {
  const jwt = getJWTToken();
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/tier-membership/subscription/resume`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );
  if (!response.ok) throw response;
  return response.json();
};

export const mockFetchTierBenefits = async (): Promise<TierBenefits[]> => {
  return Promise.resolve(MOCK_TIER_BENEFITS);
};

/**
 * The tier comparison. `currency: 'EUR'` asks for the monthly caps in euros, at the tiers' euro
 * caps — what a euro cardholder's cashback is capped at.
 */
export const fetchTierBenefits = async (currency?: MainCurrency): Promise<TierBenefits[]> => {
  const query = currency === 'EUR' ? '?currency=EUR' : '';
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/rewards/tier-benefits${query}`,
    {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
      },
      credentials: 'include',
    },
  );
  if (!response.ok) throw response;
  return response.json();
};

/**
 * The product fee rates this user currently pays.
 *
 * Read per user rather than from a published table: the rate depends on the
 * tier, and the tier depends on points and FUSE staking that only the server
 * can resolve. One call returns every product so a screen renders its whole fee
 * table from a single snapshot.
 */
export const fetchProductFeeRates = async (): Promise<ProductFeeRates> => {
  const jwt = getJWTToken();
  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/product-fees/rates`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
  });
  if (!response.ok) throw response;
  return response.json();
};

/**
 * The fee promotions running now that would save this user something, with
 * how many free fees they have left under each — e.g. their next SEPA deposits
 * to the euro account being free. Empty when nothing is running, and for a
 * user whose plan already pays nothing on the promoted fee.
 */
export const fetchFeePromotions = async (): Promise<UserFeePromotionsResponse> => {
  const jwt = getJWTToken();
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/product-fees/promotions`,
    {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );
  if (!response.ok) throw response;
  return response.json();
};

/**
 * The user's own KOL invite perk — the membership discount they can still
 * take and their free SEPA months — as `{ perk }`, `perk` null when they hold
 * none. Untrusted: read it through `readUserKolPerk`.
 */
export const fetchKolPerk = async (): Promise<unknown> => {
  const jwt = getJWTToken();
  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/kol-perks/me`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
  });
  if (!response.ok) throw response;
  return response.json();
};

/** What this user would pay on a given amount, right now. */
export const fetchProductFeeQuote = async (
  product: FeeProduct,
  baseAmountUsd: number,
): Promise<ProductFeeQuote> => {
  const jwt = getJWTToken();
  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/product-fees/quote`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
    body: JSON.stringify({ product, baseAmountUsd }),
  });
  if (!response.ok) throw response;
  return response.json();
};

/**
 * Tell the backend a swap fee was collected on-chain.
 *
 * Idempotent on the transaction hash, so a retry after a dropped response
 * records the fee once. The server re-checks the amount against the user's live
 * tier, so this reports what moved rather than asserting what was owed.
 */
export const recordSwapFee = async (
  params: RecordSwapFeeParams,
): Promise<{ recorded: boolean; feeAmountUsd: string }> => {
  const jwt = getJWTToken();
  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/product-fees/swap`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
    body: JSON.stringify(params),
  });
  if (!response.ok) throw response;
  return response.json();
};

/**
 * What this user owes to open a Rain card or virtual account, and whether it is
 * already paid.
 *
 * Read before the fee sheet is shown and again after a payment, so the amount
 * on screen is always the server's.
 */
export const fetchOnboardingFeeQuote = async (
  product: OnboardingFeeProduct,
): Promise<OnboardingFeeQuote> => {
  const jwt = getJWTToken();
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/onboarding-fees/quote?product=${encodeURIComponent(product)}`,
    {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );
  if (!response.ok) throw response;
  return response.json();
};

/**
 * Credit a setup fee the user has just paid on chain.
 *
 * Only the transaction hash is reported. The payer, the payee and the amount
 * are all read back off the chain by the server — a client-asserted "I paid"
 * would not be a fee — so a 400 here means the transaction genuinely does not
 * pay it, and a 503 means the server could not look yet and the call should be
 * retried.
 */
export const confirmOnboardingFee = async (
  params: ConfirmOnboardingFeeParams,
): Promise<OnboardingFeeQuote> => {
  const jwt = getJWTToken();
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/onboarding-fees/confirm`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify(params),
    },
  );
  if (!response.ok) throw response;
  return response.json();
};

/**
 * Tell the backend a stocks trading fee was collected on-chain.
 *
 * Keyed on the CoW order uid rather than a transaction hash: the pre-sign batch
 * is what we broadcast, but the order is what fills, and one batch is one order.
 */
export const recordStocksFee = async (
  params: RecordStocksFeeParams,
): Promise<{ recorded: boolean; feeAmountUsd: string }> => {
  const jwt = getJWTToken();
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/product-fees/stocks`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify(params),
    },
  );
  if (!response.ok) throw response;
  return response.json();
};

export const fetchRewardsConfig = async (): Promise<FullRewardsConfig> => {
  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/rewards-config`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
    },
    credentials: 'include',
  });
  if (!response.ok) throw response;
  return response.json();
};

export const login = async (signedRequest: any) => {
  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/auths/log-in`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
    },
    credentials: 'include',
    body: JSON.stringify({
      ...signedRequest,
    }),
  });
  // Parsed rather than thrown raw: the backend distinguishes an unregistered
  // passkey (404 PASSKEY_NOT_REGISTERED) from other failures, and the raw
  // Response carried neither `code` nor `message`, so every login failure
  // surfaced as the same contentless toast.
  if (!response.ok) throw await toApiError(response, 'Failed to log in');
  return response.json();
};

export const createMercuryoTransaction = async (
  userIp: string,
  transactionId: string,
): Promise<string> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/mercuryo/transactions`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify({
        userIp,
        transactionId,
      }),
    },
  );

  if (!response.ok) throw response;

  const data: { widgetUrl: string } = await response.json();
  return data.widgetUrl;
};

/**
 * A signed Onramper widget URL.
 *
 * Minted per open, never cached: Onramper caps the signature at 15 minutes and
 * treats each URL as single-use, so a stored one fails at checkout rather than
 * at load — the worst place to find out.
 */
export interface OnramperWidgetSession {
  url: string;
  /** ISO timestamp. Past this, the URL must be re-minted. */
  expiresAt: string;
  /**
   * Whether the URL carries the user's Sumsub verification for Onramper to
   * import. Can be false even after the user agreed — a stale approval or a
   * Sumsub outage — in which case the onramp verifies them itself. Absent from
   * backends that predate upstream KYC.
   */
  kycShared?: boolean;
}

/**
 * Whether the user could skip the onramp's own KYC by sharing their Sumsub
 * verification with Onramper. The consent step is shown only when this is true.
 */
export interface OnramperKycShareAvailability {
  available: boolean;
}

/** Asks the backend whether upstream KYC is on offer. Mints nothing. */
export const fetchOnramperKycShareAvailability =
  async (): Promise<OnramperKycShareAvailability> => {
    const jwt = getJWTToken();

    const response = await fetch(
      `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/onramper/kyc-share`,
      {
        headers: {
          ...getPlatformHeaders(),
          ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
        },
        credentials: 'include',
      },
    );

    if (!response.ok) throw response;

    return response.json();
  };

/**
 * What an Onramper purchase funds: the wallet (the Safe), or the card by way of
 * the card deposit address.
 */
export type OnramperDestination = 'wallet' | 'card';

/**
 * Mints a signed widget URL for the signed-in user.
 *
 * The destination address is not sent — the backend reads it from the
 * authenticated user, so nothing the client says can redirect the delivery.
 * `destination` picks only the route, which the backend resolves to that user's
 * own Safe or card deposit address.
 *
 * `shareKyc` is the user's consent to pass their Sumsub verification to
 * Onramper. Sent only when given, so a session without it is exactly the
 * request it was before.
 */
export const fetchOnramperWidgetSession = async (
  platform: 'web' | 'native',
  destination: OnramperDestination,
  shareKyc = false,
): Promise<OnramperWidgetSession> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/onramper/widget-session`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify({ platform, destination, ...(shareKyc && { shareKyc: true }) }),
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

export const bridgeDeposit = async (
  bridge: BridgeDeposit,
): Promise<{ transactionHash: string }> => {
  const jwt = getJWTToken();

  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/bridge/deposit`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
    body: JSON.stringify(bridge),
  });

  if (!response.ok) throw response;

  return response.json();
};

export const bridgeDepositTransactions = async (
  safeAddress: string,
): Promise<BridgeTransaction[]> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/bridge/transactions/${safeAddress}`,
    {
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

/**
 * What every code request answers with. The code the user types is encrypted
 * to `otpEncryptionTargetBundle` before it is sent back (`prepareOtpCode`). It
 * is absent for the App Store reviewer account and from a backend that
 * predates encrypted codes; the code then goes as typed.
 */
export type OtpChallenge = { otpId: string; otpEncryptionTargetBundle?: string };

export const initGenericOtp = async (
  email: string,
  otpLength?: number,
  alphanumeric?: boolean,
  userIdentifier?: string,
) => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/auths/init-generic-otp`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(await getBotProtectionHeaders()),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify({
        email,
        ...(otpLength !== undefined && { otpLength }),
        ...(alphanumeric !== undefined && { alphanumeric }),
        ...(userIdentifier && { userIdentifier }),
      }),
    },
  );
  const data = await response.json();
  if (!response.ok) throw data;
  return data as OtpChallenge;
};

export const createBridgeTransfer = async (params: {
  amount: string;
  sourcePaymentRail: string;
  fiatCurrency: string;
  cryptoCurrency: string;
}): Promise<SourceDepositInstructions> => {
  const jwt = getJWTToken();

  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/bridge-transfers`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
    body: JSON.stringify(params),
  });

  if (!response.ok) throw response;

  return response.json();
};

/**
 * Response of `verify-generic-otp`. From the SEC-010 backend on, a verified
 * code no longer changes the email: `stepUpRequired` asks for the account's
 * passkey to sign the change (see {@link confirmEmailChange}), carrying
 * `verificationToken`. An older backend omits the flag and has already saved
 * the address.
 */
export type VerifyGenericOtpResponse = {
  success: boolean;
  message?: string;
  verificationToken: string;
  stepUpRequired?: boolean;
};

export const verifyGenericOtp = async (
  otpId: string,
  /** The code from `prepareOtpCode`: encrypted to the challenge's target. */
  code: OtpCodeBody,
  email: string,
): Promise<VerifyGenericOtpResponse> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/auths/verify-generic-otp`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify({
        otpId,
        ...code,
        email,
        // This build finishes the change with a passkey (confirmEmailChange).
        // The backend refuses builds that don't, before the code is spent:
        // they would report success while the account kept its old address.
        supportsPasskeyConfirmation: true,
      }),
    },
  );
  const data = await response.json();
  if (!response.ok) throw data;
  return data;
};

/**
 * Last step of an in-app email change. Hands the backend the Turnkey
 * UPDATE_USER_EMAIL that the account's passkey just signed; the backend relays
 * it to Turnkey and only saves the address once Turnkey accepts the signature,
 * so a session token alone can never move the recovery email.
 *
 * `recoveryEmailHoldUntil` is when the new address can start an account
 * recovery — a freshly changed one waits before it can.
 */
export const confirmEmailChange = async (
  otpId: string,
  signedRequest: SignedTurnkeyRequest,
): Promise<{ success: boolean; email: string; recoveryEmailHoldUntil?: string }> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/auths/confirm-email-change`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify({ otpId, signedRequest }),
    },
  );
  const data = await response.json();
  if (!response.ok) throw data;
  return data;
};

export const createDeposit = async (deposit: Deposit): Promise<{ transactionHash: string }> => {
  const jwt = getJWTToken();

  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/deposit`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
    body: JSON.stringify(deposit),
  });

  if (!response.ok) throw response;

  return response.json();
};

/** An external wallet the user linked by signature; deposits may pull from it. */
export type LinkedWallet = { address: string; linkedAt: string };

const linkedWalletsRequest = async <T>(path: string, init: RequestInit = {}): Promise<T> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/linked-wallets${path}`,
    {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );

  // Unlinking answers 204 with no body.
  if (response.status === 204) return undefined as T;
  if (!response.ok) throw await response.json().catch(() => ({}));
  // A success whose body isn't JSON rejects rather than passing as empty.
  return (await response.json()) as T;
};

export const getLinkedWallets = async (): Promise<LinkedWallet[]> => {
  const wallets = await linkedWalletsRequest<unknown>('');
  if (
    !Array.isArray(wallets) ||
    !wallets.every(wallet => typeof (wallet as { address?: unknown })?.address === 'string')
  ) {
    throw new Error('Unexpected response listing linked wallets');
  }
  return wallets as LinkedWallet[];
};

/** The message the wallet must sign to be linked; valid for one use, for 10 minutes. */
export const createWalletLinkChallenge = (
  address: string,
): Promise<{ message: string; expiresAt: string }> =>
  linkedWalletsRequest('/challenge', { method: 'POST', body: JSON.stringify({ address }) });

export const linkWallet = (address: string, signature: string): Promise<LinkedWallet> =>
  linkedWalletsRequest('', { method: 'POST', body: JSON.stringify({ address, signature }) });

export const unlinkWallet = (address: string): Promise<void> =>
  linkedWalletsRequest(`/${address}`, { method: 'DELETE' });

export const depositTransactions = async (safeAddress: string): Promise<DepositTransaction[]> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/deposit/transactions/${safeAddress}`,
    {
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

export const deleteAccount = async (): Promise<{ success: boolean; message?: string }> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/auths/delete-account`,
    {
      method: 'DELETE',
      credentials: 'include',
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

export const getExchangeRate = async (
  from: FromCurrency,
  to: ToCurrency,
): Promise<ExchangeRateResponse> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/bridge-transfers/exchange-rate?from=${from}&to=${to}`,
    {
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

export const getLifiQuote = async ({
  fromAddress,
  fromChain,
  toChain = 1,
  fromAmount,
  fromToken = 'USDC',
  toAddress,
  toToken = 'USDC',
  order = LifiOrder.FASTEST,
}: GetLifiQuoteParams): Promise<LifiQuoteResponse> => {
  const response = await axios.get<LifiQuoteResponse>(`${EXPO_PUBLIC_LIFI_API_URL}/quote`, {
    params: {
      fromAddress,
      fromChain,
      toChain,
      fromAmount,
      fromToken,
      toAddress,
      toToken,
      order,
    },
  });

  return response?.data;
};

export const checkBridgeStatus = async (bridgeTxHash: string): Promise<LifiStatusResponse> => {
  const response = await axios.get<LifiStatusResponse>(`${EXPO_PUBLIC_LIFI_API_URL}/status`, {
    params: {
      txHash: bridgeTxHash,
    },
  });

  return response?.data;
};

export const bridgeTransaction = async (bridge: BridgeTransactionRequest): Promise<Response> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/bridge/transactions`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify(bridge),
    },
  );

  if (!response.ok) throw response;

  return response;
};

export const getBankTransfers = async (): Promise<BridgeApiTransfer[]> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/bridge-transfers/transactions`,
    {
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

export const freezeCard = async (): Promise<{ message: string }> => {
  const jwt = getJWTToken();

  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/freeze`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
  });

  if (!response.ok) throw response;

  return response.json();
};

export const unfreezeCard = async (): Promise<{ message: string }> => {
  const jwt = getJWTToken();

  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/unfreeze`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
  });

  if (!response.ok) throw response;

  return response.json();
};

export const withdrawFromCard = async (body: CardWithdrawal): Promise<CardWithdrawalResponse> => {
  const jwt = getJWTToken();

  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/withdraw`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
    body: JSON.stringify(body),
  });

  if (!response.ok) throw response;

  return response.json();
};

export const withdrawCardToSafeAddress = async (body: {
  amount: string;
  clientNote?: string;
}): Promise<CardWithdrawalResponse> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/withdraw-to-safe`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify(body),
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

export const getCardWithdrawals = async (params?: {
  limit?: number;
  starting_after?: string;
  ending_before?: string;
}): Promise<{ count: number; data: CardWithdrawalResponse[] }> => {
  const jwt = getJWTToken();
  const url = new URL('/accounts/v1/cards/withdrawals', EXPO_PUBLIC_FLASH_API_BASE_URL);

  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined) {
        url.searchParams.append(key, value.toString());
      }
    });
  }

  const response = await fetch(url.toString(), {
    credentials: 'include',
    headers: {
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
  });

  if (!response.ok) throw response;

  return response.json();
};

export const withdrawFromCardToSavings = async (body: {
  amount: string;
}): Promise<WithdrawFromCardToSavingsResponse> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/withdraw/savings`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify(body),
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

export const withdrawCardCollateral = async (
  body: WithdrawCollateralRequest,
): Promise<WithdrawCollateralSignatureResponse> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/collateral/withdraw`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify(body),
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

/**
 * One page of card history.
 *
 * Wirex pages travel in `paginationToken`. Rain and Bridge responses carry no
 * token: their pages are numbered, so a caller that needs more than the first
 * one (the spending insights) asks by `page` instead.
 */
export const getCardTransactions = async (
  paginationToken?: string,
  page?: number,
): Promise<CardTransactionsResponse> => {
  const jwt = getJWTToken();

  const url = new URL('/accounts/v1/cards/transactions', EXPO_PUBLIC_FLASH_API_BASE_URL);
  if (paginationToken) {
    url.searchParams.append('pagination_token', paginationToken);
  } else if (page && page > 1) {
    url.searchParams.append('page', String(page));
  }

  const response = await fetch(url.toString(), {
    headers: {
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
  });

  if (!response.ok) throw response;

  return response.json();
};

export const getCashbacks = async (): Promise<Cashback[]> => {
  const jwt = getJWTToken();

  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/cashback`, {
    headers: {
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
  });

  if (!response.ok) throw response;

  return response.json();
};

export const getCardTransaction = async (
  transactionId: string,
): Promise<CardTransaction | null> => {
  const jwt = getJWTToken();

  const url = new URL(
    `/accounts/v1/cards/transactions/${transactionId}`,
    EXPO_PUBLIC_FLASH_API_BASE_URL,
  );

  const response = await fetch(url.toString(), {
    headers: {
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
  });

  // Not every transaction in the history has a single-transaction read behind
  // it: Wirex serves declined ones in the activity feed but 404s the
  // single-activity endpoint for them. That is an answer, not a failure — it
  // says "use the feed row you already have" rather than an error worth
  // retrying, and the detail screen falls back to exactly that.
  if (response.status === 404) return null;

  if (!response.ok) throw response;

  return response.json();
};

export const fetchTVL = async () => {
  const response = await axios.get<number>(
    `${EXPO_PUBLIC_FLASH_ANALYTICS_API_BASE_URL}/analytics/v1/bigquery-metrics/tvl`,
  );
  return response.data;
};

// ============================================
// Email-First Signup Flow API Functions
// ============================================

/**
 * Step 1: Initiate OTP for signup (public - no auth required)
 * Checks if email is already registered before sending OTP
 */
export const initSignupOtp = async (email: string) => {
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/auths/init-signup-otp`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(await getBotProtectionHeaders()),
      },
      body: JSON.stringify({ email }),
    },
  );
  const data = await response.json();
  if (!response.ok) throw data;
  return data as OtpChallenge;
};

/**
 * Step 2: Verify OTP for signup (public - no auth required)
 * Returns verification token to use in emailSignUp
 * Also stores pending signup for follow-up emails if user doesn't complete registration
 */
export const verifySignupOtp = async (
  otpId: string,
  /** The code from `prepareOtpCode`: encrypted to the challenge's target. */
  code: OtpCodeBody,
  email: string,
  referralCode?: string,
  marketingConsent?: boolean,
) => {
  const body: Record<string, any> = { otpId, ...code, email };
  if (referralCode) body.referralCode = referralCode;
  if (marketingConsent !== undefined) body.marketingConsent = marketingConsent;

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/auths/verify-signup-otp`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
      },
      body: JSON.stringify(body),
    },
  );
  const data = await response.json();
  if (!response.ok) throw data;
  return data as { verificationToken: string; email: string };
};

/**
 * Whether a username can be claimed, and the reason when it cannot (public).
 * The server owns the reserved-name list and uniqueness, so this is the only
 * way the signup form can report either.
 */
export const checkUsernameAvailability = async (
  username: string,
): Promise<{ available: boolean; reason?: string }> => {
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/auths/username-availability/${encodeURIComponent(username)}`,
    {
      method: 'GET',
      headers: {
        ...getPlatformHeaders(),
      },
    },
  );
  const data = await response.json();
  if (!response.ok) throw data;
  return data as { available: boolean; reason?: string };
};

/**
 * Step 3: Create account with email auth proof and optional passkey data (public)
 */
export const emailSignUp = async (
  email: string,
  verificationToken: string,
  challenge?: string,
  attestation?: any,
  credentialId?: string,
  referralCode?: string,
  marketingConsent?: boolean,
  username?: string,
) => {
  const body: Record<string, any> = {
    email,
    verificationToken,
    challenge,
    attestation,
    marketingConsent,
  };
  if (credentialId) body.credentialId = credentialId;
  if (referralCode) body.referralCode = referralCode;
  // Omitted rather than sent empty: the server derives a name from the email
  // when no username is supplied, which is the path the reviewer account and
  // any older client still take.
  if (username) body.username = username;

  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/auths/email-signup`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
    },
    credentials: 'include',
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    // Surface the server's reason: the caller decides which step to return to
    // from it (a taken username is fixed on a different screen than a failed
    // account creation), and it is what the user is shown.
    const data = await response.json().catch(() => null);
    // Nest reports a single failure as a string and validation failures as an
    // array of them.
    const message = Array.isArray(data?.message) ? data.message.join('. ') : data?.message;
    const error = new Error(message || 'Failed to create account. Please try again.') as Error & {
      status: number;
      data: unknown;
    };
    error.status = response.status;
    error.data = data;
    throw error;
  }
  return response.json();
};

/**
 * Check if email is already registered (public)
 * Returns true if email exists, false otherwise
 */
export const emailExists = async (email: string): Promise<boolean> => {
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/auths/email/${encodeURIComponent(email)}`,
    {
      method: 'HEAD',
      headers: {
        ...getPlatformHeaders(),
        ...(await getBotProtectionHeaders()),
      },
    },
  );
  return response.status === 200;
};

/**
 * Setup TOTP (Two-Factor Authentication)
 * Returns secret and URI for QR code generation
 */
export const setupTotp = async (): Promise<{
  qrCode: string;
  secret: string;
  uri: string;
}> => {
  const jwt = getJWTToken();

  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/auths/totp/setup`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
  });

  if (!response.ok) throw response;

  return response.json();
};

/**
 * Verify TOTP code during setup or transaction
 */
export const verifyTotp = async (
  code: string,
  context?: 'setup' | 'transaction',
): Promise<{ verified: boolean; message: string }> => {
  const jwt = getJWTToken();

  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/auths/totp/verify`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
    body: JSON.stringify({ code, context }),
  });

  if (!response.ok) throw response;

  return response.json();
};

/**
 * Get TOTP status (verified or not)
 */
export const getTotpStatus = async (): Promise<{ verified: boolean }> => {
  const jwt = getJWTToken();

  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/auths/totp/status`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
  });

  if (!response.ok) throw response;

  return response.json();
};

/** One passkey on the account, as `GET /auths/passkeys` describes it. */
export interface PasskeySummary {
  /** Turnkey's id for the passkey — what removing one takes. */
  authenticatorId: string;
  /** The WebAuthn credential id — what passkey prompts filter on. */
  credentialId: string;
  name: string;
  createdAt: string | null;
  /** The last login this passkey made. Approvals go to Turnkey and do not count. */
  lastSignInAt: string | null;
}

export interface PasskeyList {
  /** The Turnkey user the passkeys belong to; older installs never stored it. */
  turnkeyUserId: string | null;
  passkeys: PasskeySummary[];
}

/**
 * The account's passkeys, read live from Turnkey. The backend re-syncs the
 * account's stored credentials as it reads, so this is also the call to make
 * after adding or removing one.
 */
export const getPasskeys = async (): Promise<PasskeyList> => {
  const jwt = getJWTToken();

  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/auths/passkeys`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
  });

  if (!response.ok) throw response;

  return response.json();
};

/** Name a passkey. Stored by Solid — Turnkey cannot rename one. */
export const renamePasskey = async (
  authenticatorId: string,
  name: string,
): Promise<PasskeyList> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/auths/passkeys/${encodeURIComponent(authenticatorId)}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify({ name }),
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

/** Failure text fields an activity can carry, which reach Mongo and the admin portal. */
const ACTIVITY_FAILURE_FIELDS = ['error', 'errorMessage', 'reason'] as const;

/**
 * Sanitize an activity's failure text before it leaves the device. Callers have
 * long written `error.message` straight into `metadata.error`, and for RPC
 * failures that message holds the provider URL with its API key: hundreds of
 * activity rows carried one. Applied here so every writer is covered.
 */
const withSanitizedFailure = <T extends { metadata?: unknown; failureReason?: unknown }>(
  event: T,
): T => {
  const metadata =
    event.metadata && typeof event.metadata === 'object'
      ? { ...(event.metadata as Record<string, unknown>) }
      : undefined;
  if (metadata) {
    for (const field of ACTIVITY_FAILURE_FIELDS) {
      if (typeof metadata[field] === 'string') {
        metadata[field] = sanitizeTechnicalMessage(metadata[field]);
      }
    }
  }
  return {
    ...event,
    ...(metadata ? { metadata } : {}),
    ...(typeof event.failureReason === 'string'
      ? { failureReason: sanitizeTechnicalMessage(event.failureReason) }
      : {}),
  };
};

export const createActivityEvent = async (
  event: ActivityEvent,
): Promise<{ transactionHash: string }> => {
  const jwt = getJWTToken();

  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/activity`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
    body: JSON.stringify(withSanitizedFailure(event)),
  });

  if (!response.ok) throw response;

  return response.json();
};

export const fetchActivityEvents = async (
  page: number = 1,
  limit: number = 30,
): Promise<ActivityEvents> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/activity?page=${page}&limit=${limit}`,
    {
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

export const updateActivityEvent = async (
  clientTxId: string,
  event: UpdateActivityEvent,
): Promise<ActivityEvent> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/activity/${clientTxId}`,
    {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify(withSanitizedFailure(event)),
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

export const bulkUpsertActivityEvent = async (
  events: ActivityEvent[],
): Promise<ActivityEvent[]> => {
  const jwt = getJWTToken();

  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/activity/bulk`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
    body: JSON.stringify(events),
  });

  if (!response.ok) throw response;

  return response.json();
};

/**
 * Sync on-chain transactions from Blockscout for the user's wallet.
 * Fetches both token transfers and native transactions, then upserts them as activities.
 *
 * @param options - Optional parameters to customize the sync
 * @param options.chainIds - Array of chain IDs to sync (defaults to all supported: Fuse, Ethereum, Base)
 * @param options.direction - Transaction direction: 'from', 'to', or 'all' (default: 'all')
 * @param options.type - Transaction type: 'token', 'native', or 'all' (default: 'all')
 * @returns Sync result with counts of synced, skipped, and errored transactions
 */
export const syncActivities = async (
  options: SyncActivitiesOptions = {},
): Promise<SyncActivitiesResponse> => {
  const jwt = getJWTToken();

  const params = new URLSearchParams();

  if (options.chainIds?.length) {
    options.chainIds.forEach(chainId => params.append('chainIds[]', chainId.toString()));
  }
  if (options.direction) {
    params.append('direction', options.direction);
  }
  if (options.type) {
    params.append('type', options.type);
  }

  const queryString = params.toString();
  const url = `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/activity/sync${queryString ? `?${queryString}` : ''}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
  });

  if (!response.ok) throw response;

  return response.json();
};

export const fetchVaultBreakdown = async (vault?: string) => {
  const response = await axios.get<VaultBreakdown[]>(
    `${EXPO_PUBLIC_FLASH_VAULT_MANAGER_API_BASE_URL}/vault-manager/v1/tokens/vault-breakdown`,
    vault ? { params: { vault } } : undefined,
  );
  return response.data;
};

// Card Details Reveal Functions

/** Rain only: POST card secrets with SessionId header (base64). Returns 400 for Bridge. */
export const requestCardSecrets = async (
  sessionIdBase64: string,
): Promise<CardSecretsResponseDto> => {
  const jwt = getJWTToken();

  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/secrets`, {
    method: 'POST',
    headers: {
      ...getPlatformHeaders(),
      SessionId: sessionIdBase64,
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
  });

  if (!response.ok) throw response;

  return response.json();
};

/** Rain only: PUT card PIN with SessionId header (base64) and encrypted PIN. */
export const updateCardPin = async (
  sessionIdBase64: string,
  encryptedPin: { iv: string; data: string },
): Promise<{ message?: string }> => {
  const jwt = getJWTToken();

  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/pin`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      SessionId: sessionIdBase64,
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
    body: JSON.stringify({ encryptedPin }),
  });

  if (!response.ok) throw response;

  const text = await response.text();
  return text ? JSON.parse(text) : {};
};

/** Rain only: GET card PIN with SessionId header (base64). Returns encrypted PIN. */
export const getCardPin = async (sessionIdBase64: string): Promise<CardPinResponseDto> => {
  const jwt = getJWTToken();

  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/pin`, {
    headers: {
      ...getPlatformHeaders(),
      SessionId: sessionIdBase64,
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
  });

  if (!response.ok) throw response;

  return response.json();
};

/**
 * Request ephemeral key from backend
 * Your backend will relay this nonce to Bridge and return the ephemeral key
 */
export const requestEphemeralKey = async (nonce: string): Promise<EphemeralKeyResponse> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/ephemeral-key`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify({
        client_nonce: nonce,
      }),
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

/**
 * Directly call Bridge API to reveal card details
 * This bypasses your backend and calls Bridge directly with the ephemeral key
 */
export const revealCardDetails = async (
  ephemeralKey: string,
  clientSecret: string,
  clientTimestamp: number,
): Promise<CardDetailsRevealResponse> => {
  const url = `${EXPO_PUBLIC_BRIDGE_CARD_API_BASE_URL}/v0/card_details/?secret=${encodeURIComponent(clientSecret)}&timestamp=${clientTimestamp}`;

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${ephemeralKey}`,
      'Content-Type': 'application/json',
    },
  });

  if (!response.ok) throw response;

  return response.json();
};

/**
 * Rain card reveal: SessionId + decrypt PAN/CVC. Use when provider is Rain.
 */
export const revealCardDetailsCompleteRain = async (): Promise<CardDetailsRevealResponse> => {
  if (!EXPO_PUBLIC_RAIN_CARD_PUBLIC_KEY_PEM) {
    throw new Error('Rain card public key not configured');
  }
  const details = await getCardDetails();
  const { secretKey, sessionId } = await generateSessionId(EXPO_PUBLIC_RAIN_CARD_PUBLIC_KEY_PEM);
  const secrets = await requestCardSecrets(sessionId);
  const pan = await decryptSecret(secrets.encryptedPan.data, secrets.encryptedPan.iv, secretKey);
  const cvc = await decryptSecret(secrets.encryptedCvc.data, secrets.encryptedCvc.iv, secretKey);
  const expiry = details?.card_details?.expiry ?? '';
  return {
    card_number: pan,
    card_security_code: cvc,
    expiry_date: expiry,
  };
};

/**
 * The 3D Secure challenges waiting on this cardholder.
 *
 * Pulled rather than relying on the push alone: Wirex times a webhook out after
 * 10 seconds and never retries it, so a challenge whose push never arrived is
 * only findable here.
 */
export const getWirexThreeDsRequests = async (): Promise<WirexThreeDsRequestsResponse> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/wirex/3ds/requests`,
    {
      method: 'GET',
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

/**
 * Let a held payment through.
 *
 * The signature is the point: the backend verifies it recovers to the card's own
 * wallet before telling Wirex to approve, so an access token on its own cannot
 * approve someone's spending. Build the message from the list endpoint's
 * `messageTemplate` and sign it with `useWalletMessageSigner` (a passkey prompt).
 */
export const approveWirexThreeDsRequest = async (
  transactionId: string,
  confirmation: { signature: string; nonce: number },
): Promise<WirexThreeDsDecisionResponse> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/wirex/3ds/requests/${encodeURIComponent(
      transactionId,
    )}/approve`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify(confirmation),
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

/**
 * Refuse a held payment. No signature — stopping a transaction you do not
 * recognise must not be gated on a biometric prompt that could fail.
 */
export const declineWirexThreeDsRequest = async (
  transactionId: string,
): Promise<WirexThreeDsDecisionResponse> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/wirex/3ds/requests/${encodeURIComponent(
      transactionId,
    )}/decline`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

/**
 * Mint a Wirex reveal session on our backend (JWT-authenticated). The backend
 * resolves which card and wallet from its own records, so nothing about the card
 * is client-supplied.
 */
export const getWirexRevealSession = async (): Promise<WirexRevealSessionResponse> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/cards/wirex/reveal-session`,
    {
      method: 'POST',
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

/**
 * Wirex card reveal: confirm with a wallet signature, then read the PAN/CVV
 * DIRECTLY from Wirex.
 *
 * Only the session comes from our backend. The card data itself is fetched by the
 * device, because Wirex permits proxying cardholder data only through a PCI DSS
 * compliant backend — the same principle as Rain, where the backend only ever
 * handles ciphertext. The protocol lives in `lib/utils/wirexCardReveal`.
 *
 * @param signMessage Signs a message with the card's wallet (passkey-gated), so
 *   the prompt the user sees is the confirmation Wirex requires.
 */
export const revealCardDetailsCompleteWirex = async (
  signMessage: (message: string) => Promise<string>,
): Promise<CardDetailsRevealResponse> => {
  const session = await getWirexRevealSession();
  return revealWirexCardWithSession(session, signMessage);
};

/**
 * Complete card details reveal flow, dispatched by issuer. Bridge is deprecated
 * and never dispatched.
 *
 * Wirex needs a wallet signature from the user, so callers on that path must
 * supply a signer; without one there is nothing to confirm the reveal with.
 */
export const revealCardDetailsComplete = async (
  provider?: CardProvider,
  signMessage?: (message: string) => Promise<string>,
): Promise<CardDetailsRevealResponse> => {
  if (provider === CardProvider.WIREX) {
    if (!signMessage) {
      throw new Error('A wallet signature is required to show Wirex card details');
    }
    return revealCardDetailsCompleteWirex(signMessage);
  }
  return revealCardDetailsCompleteRain();
};

// --- Wirex card spending via SolidCashModule ---

/**
 * The user's `SolidCashModule` registration status and the limits around it.
 *
 * This is the only card-spend permission mechanism. It replaced an ERC-20 allowance
 * granted to our card-spend wallet, whose single bound was the approved amount — no
 * per-transaction ceiling, no rolling window, and nothing the user could see or shape
 * over time. The module puts all of that on-chain.
 *
 * `refresh` is accepted but no longer meaningful: registration is on-chain state the
 * backend reads live on every request, because module consent can be revoked from any
 * Safe client with no call to us. It is kept so an older build's request still parses.
 */
export const getWirexCardRegistration = async (
  refresh = false,
): Promise<WirexCardRegistrationResponse> => {
  const jwt = getJWTToken();
  const query = refresh ? '?refresh=true' : '';

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/wirex/card-registration${query}`,
    {
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

/**
 * What a Wirex card can spend right now, in dollars and in the card's own currency.
 *
 * The card-details `balances` figures without the Wirex reads that response makes, so the
 * declined receipt can re-read it while the cardholder adds funds. 503 while the chain cannot be
 * read, which callers treat as "unknown" rather than zero.
 */
export const getCardSpendable = async (): Promise<CardSpendableResponse> => {
  const jwt = getJWTToken();

  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/wirex/spendable`, {
    headers: {
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
  });

  if (!response.ok) throw response;

  return response.json();
};

/**
 * Sets the Wirex cardholder's main currency. No transaction: it takes effect on the next payment.
 *
 * Euro is refused with a 400 until EURC is turned on for the card, so callers run that approval
 * first. Switching back to dollars leaves EURC on.
 */
export const setCardMainCurrency = async (
  mainCurrency: MainCurrency,
): Promise<{ main_currency: MainCurrency }> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/wirex/main-currency`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify({ main_currency: mainCurrency }),
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

/**
 * The Wirex card's saved spend order: one database read on the backend, no chain call, so it is
 * cheap enough to back every Spendable figure.
 */
export const getCardSpendOrder = async (): Promise<CardSpendOrder> => {
  const jwt = getJWTToken();

  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/wirex/spend-order`, {
    headers: {
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
  });

  if (!response.ok) throw response;

  return requireOrderArrays<CardSpendOrder>(
    await response.json(),
    ['spendOrder', 'spendExcluded'],
    'spend order',
  );
};

/**
 * Saves the order the card spends balances in and the ones it never uses. No transaction: it
 * takes effect on the next payment. The default order with nothing excluded clears it.
 */
export const setCardSpendOrder = async (body: {
  order: string[];
  excluded: string[];
}): Promise<CardSpendOrder> => {
  const jwt = getJWTToken();

  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/wirex/spend-order`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
    body: JSON.stringify(body),
  });

  if (!response.ok) throw response;

  return requireOrderArrays<CardSpendOrder>(
    await response.json(),
    ['spendOrder', 'spendExcluded'],
    'spend order',
  );
};

/**
 * How a purchase would be paid under a (possibly unsaved) spend order, from the backend's own
 * selection. `amount` is in `currency` for USD and EUR, and in dollars for any other currency.
 */
export const getCardSpendOrderPreview = async (params: {
  amount: number;
  currency: string;
  order?: string[];
  excluded?: string[];
}): Promise<CardSpendOrderPreviewResponse> => {
  const jwt = getJWTToken();
  const query = new URLSearchParams({
    amount: String(params.amount),
    currency: params.currency,
  });
  if (params.order) query.set('order', params.order.join(','));
  if (params.excluded) query.set('excluded', params.excluded.join(','));

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/wirex/spend-order/preview?${query.toString()}`,
    {
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );

  if (!response.ok) throw response;

  return requirePreviewLines<CardSpendOrderPreviewResponse>(await response.json(), 'spend order');
};

/**
 * The order the Wirex card locks collateral in when it borrows: one database read on the backend,
 * no chain call. The full list always comes back, the default when none was saved.
 */
export const getCardCollateralOrder = async (): Promise<CardCollateralOrder> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/wirex/collateral-order`,
    {
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );

  if (!response.ok) throw response;

  return requireOrderArrays<CardCollateralOrder>(
    await response.json(),
    ['collateralOrder', 'defaultCollateralOrder'],
    'collateral order',
  );
};

/**
 * Saves the order the card locks collateral in. Reorder only: every key stays in it. No
 * transaction: it governs the next purchase's new locks, and collateral already locked stays
 * locked. Saving the default order clears it.
 */
export const setCardCollateralOrder = async (body: {
  order: string[];
}): Promise<CardCollateralOrder> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/wirex/collateral-order`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify(body),
    },
  );

  if (!response.ok) throw response;

  return requireOrderArrays<CardCollateralOrder>(
    await response.json(),
    ['collateralOrder', 'defaultCollateralOrder'],
    'collateral order',
  );
};

/**
 * What a purchase would newly lock under a (possibly unsaved) collateral order, simulated by the
 * backend. `amount` is in `currency` for USD and EUR, and in dollars for any other currency.
 */
export const getCardCollateralOrderPreview = async (params: {
  amount: number;
  currency: string;
  order?: string[];
}): Promise<CardCollateralOrderPreviewResponse> => {
  const jwt = getJWTToken();
  const query = new URLSearchParams({
    amount: String(params.amount),
    currency: params.currency,
  });
  if (params.order) query.set('order', params.order.join(','));

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/wirex/collateral-order/preview?${query.toString()}`,
    {
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );

  if (!response.ok) throw response;

  return requirePreviewLines<CardCollateralOrderPreviewResponse>(
    await response.json(),
    'collateral order',
  );
};

/**
 * Every spend-module deployment and whether this user has already enabled each one.
 *
 * Its own request rather than a field on the registration read, for the same reason the
 * spend-mode gate is: that read is a live Fuse chain call, and whether to offer a card for Base
 * must not be unavailable because Fuse is lagging.
 *
 * The enablement half is served from the backend's durable record, which is what stops the enable
 * card reappearing for someone who has already enabled it.
 */
export const getCardSpendDeployments = async (): Promise<CardSpendDeploymentsResponse> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/wirex/spend-deployments`,
    {
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

/**
 * Records that the user enabled the spend module on one chain.
 *
 * Grants nothing: the Safe enabled the module with its own owner signature, and the backend reads
 * that chain to verify it before writing anything. What it buys is that the enable card is not
 * offered again — and the fresh deployment list comes back, so the UI flips on the same
 * interaction rather than waiting out a cache.
 */
export const confirmCardSpendDeployment = async (
  chainId: number,
  body: CardSpendDeploymentConfirmRequest,
): Promise<CardSpendDeploymentsResponse> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/wirex/spend-deployments/${chainId}/confirm`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify(body),
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

/**
 * Whether this user may see the spend-mode picker and the borrow position.
 *
 * Its own request rather than a field on the registration read, and deliberately so: that
 * read is a live chain call, and a rollout gate has no business being unavailable because
 * Fuse is lagging. This is one indexed Mongo lookup.
 */
export const getCardSpendModeAccess = async (): Promise<CardSpendModeAccessResponse> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/wirex/spend-mode/access`,
    {
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

/** Whether the new deposit tokens may be offered to this user — see useDepositTokensAccess. */
export const getDepositTokensAccess = async (): Promise<DepositTokensAccessResponse> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/deposit/tokens/access`,
    {
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

/** Whether Turn on Stocks may be offered to this user — see useStocksAccess. */
export const getStocksAccess = async (): Promise<StocksAccessResponse> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/wirex/stocks/access`,
    {
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

/** Whether the stock vaults may be offered to this user — see useStockVaultsAccess. */
export const getStockVaultsAccess = async (): Promise<StockVaultsAccessResponse> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/savings/stocks/access`,
    {
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

/** Which whitelisted features this user has — see useHasFeature. */
export const getFeatureAccess = async (): Promise<FeatureAccessResponse> => {
  const jwt = getJWTToken();

  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/feature-access`, {
    headers: {
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
  });

  if (!response.ok) throw response;

  return response.json();
};

/** The months the signed-in user can download a statement for, newest first. */
export const getAvailableStatements = async (): Promise<AvailableStatementsResponse> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/statements/available`,
    {
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

const STATEMENT_FILENAME = /filename="([^"]+)"/;

/**
 * One month's statement — the wallet and the card as one account — as a PDF's
 * bytes or as CSV text. The server names the file (it marks the current month
 * `-partial`), so the name is read from Content-Disposition and only rebuilt
 * here if that header is not exposed to the client.
 */
export const downloadStatement = async (
  month: string,
  format: StatementFormat,
): Promise<StatementDownload> => {
  const jwt = getJWTToken();
  const params = new URLSearchParams({ month, format });

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/statements?${params.toString()}`,
    {
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );

  if (!response.ok) throw response;

  const disposition = response.headers.get('Content-Disposition') ?? '';
  const filename =
    STATEMENT_FILENAME.exec(disposition)?.[1] ?? `solid-statement-${month}.${format}`;

  if (format === 'pdf') {
    return {
      filename,
      content: new Uint8Array(await response.arrayBuffer()),
      mimeType: 'application/pdf',
    };
  }
  return { filename, content: await response.text(), mimeType: 'text/csv' };
};

/**
 * Record a completed registration and get the re-read status back.
 *
 * This grants nothing — the Safe registered itself with its own owner signature — it
 * persists the outcome so the sweep engine and support see the same limits the user
 * chose without re-deriving them, and saves the UI from waiting out the snapshot TTL.
 *
 * The limits are sent even though the backend can read them from the chain: if the
 * two ever disagree, that is worth knowing about, and a mismatch is invisible if only
 * one side is ever recorded.
 */
export const confirmWirexCardRegistration = async (
  body: WirexCardRegistrationConfirmRequest,
): Promise<WirexCardRegistrationResponse> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/wirex/card-registration/confirm`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify(body),
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

export const fetchAPYs = async (): Promise<APYsByAsset> => {
  const response = await axios.get<APYsByAsset>(
    `${EXPO_PUBLIC_FLASH_ANALYTICS_API_BASE_URL}/analytics/v1/bigquery-metrics/apys`,
  );
  return response.data;
};

/**
 * The active What's New popup, in any format. v2 because this code can draw a
 * single image or video: v1 hides those from older app code, which can't.
 */
export const fetchLatestWhatsNew = async (): Promise<WhatsNew | null> => {
  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v2/whats-new/latest`, {
    credentials: 'include',
    headers: {
      ...getPlatformHeaders(),
    },
  });

  if (response.status === 404 || response.status === 204) return null;
  if (!response.ok) throw response;

  const text = await response.text();
  if (!text) return null;

  return JSON.parse(text);
};

export const fetchPromotionsBanner = async (): Promise<PromotionsBannerResponse> => {
  // The installed native version, so the backend can drop banners gated to
  // other versions before they reach the device. Absent on web, which always
  // runs the latest build and is never gated.
  const appVersion = Application.nativeApplicationVersion;
  const query = appVersion ? `?appVersion=${encodeURIComponent(appVersion)}` : '';

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/promotions-banner${query}`,
    {
      credentials: 'include',
      headers: {
        ...getPlatformHeaders(),
      },
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

export const fetchActivityEvent = async (clientTxId: string): Promise<ActivityEvent> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/activity/${clientTxId}`,
    {
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

/** Rows the backend hid since `since`, for the stored feed to drop. See `syncDeletedActivity`. */
export interface DeletedActivityPage {
  clientTxIds: string[];
  /** The last hide this page covers (or now, once nothing is left). */
  until: string;
  /** More rows were hidden than one page holds; ask again from `next`. */
  hasMore: boolean;
  /**
   * Where to resume: pass back as `after`. Unlike `until` it also names the
   * last row, so a batch hidden in one millisecond is read past, not again.
   */
  next?: string;
}

/**
 * A wallet refresh reads the hidden rows before it polls pending transactions,
 * so the read gives up rather than hold the refresh; it is retried on the next.
 */
const DELETED_ACTIVITY_TIMEOUT_MS = 15000;

/**
 * The page as the server sent it, or an error. A page the sync cannot use must
 * not move its cursor past hides it never applied: `clientTxIds` must be a list
 * of strings (empty is fine), `until` a time and `hasMore` a boolean. `next`
 * is optional (an older server sends none).
 */
export function parseDeletedActivityPage(raw: unknown): DeletedActivityPage {
  const page = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const { clientTxIds, until, hasMore, next } = page;
  if (
    !Array.isArray(clientTxIds) ||
    !clientTxIds.every(id => typeof id === 'string' && id.length > 0) ||
    typeof until !== 'string' ||
    !Number.isFinite(Date.parse(until)) ||
    typeof hasMore !== 'boolean' ||
    (next != null && typeof next !== 'string')
  ) {
    throw new Error('Unexpected deleted-activity page');
  }
  return { clientTxIds, until, hasMore, ...(next ? { next } : {}) };
}

/**
 * `after`: the `next` of an earlier page (an ISO time is accepted too). Its time
 * also goes as `since`, for a server that does not read `after` yet.
 */
export const fetchDeletedActivityIds = async (after?: string): Promise<DeletedActivityPage> => {
  const jwt = getJWTToken();
  const since = after?.split('~')[0];
  const query = after
    ? `?since=${encodeURIComponent(since ?? after)}&after=${encodeURIComponent(after)}`
    : '';

  return fetchWithTimeout(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/activity/deleted${query}`,
    {
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
    DELETED_ACTIVITY_TIMEOUT_MS,
    // The body is read inside the timeout too: a stalled body must not hold the refresh.
    async response => {
      if (!response.ok) throw response;
      return parseDeletedActivityPage(await response.json());
    },
  );
};

/** The paid-recipient list holds the send review's lookalike check, so it fails rather than hangs. */
const PAID_RECIPIENTS_TIMEOUT_MS = 15000;

/** The addresses in a paid-recipients response; throws on any other shape. */
export function parsePaidRecipients(body: unknown): string[] {
  const addresses = (body as { addresses?: unknown } | null)?.addresses;
  if (!Array.isArray(addresses)) throw new Error('Invalid paid recipients response');
  return addresses.filter((address): address is string => typeof address === 'string');
}

/**
 * The addresses the user paid from the app most recently, as the server's
 * address-poisoning check counts them (up to the dashboard's known-recipient
 * limit). The send review checks a lookalike against these too: the app holds
 * only the activity pages it has loaded, so someone paid on an older page
 * would otherwise be a stranger there.
 */
export const fetchPaidRecipients = async (): Promise<string[]> => {
  const jwt = getJWTToken();
  return fetchWithTimeout(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/activity/paid-recipients`,
    {
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
    PAID_RECIPIENTS_TIMEOUT_MS,
    async response => {
      if (!response.ok) throw response;
      return parsePaidRecipients(await response.json());
    },
  );
};

// Direct Deposit Session API

/**
 * Deposit-address requests block a screen that can show nothing until they
 * answer, so they fail rather than hang: the backend derives the address over
 * an RPC call and registers it with webhook providers, and a stalled provider
 * used to leave the client on an endless spinner.
 */
const DIRECT_DEPOSIT_SESSION_TIMEOUT_MS = 30000;

export const createDirectDepositSession = async (
  chainId: number,
  tokenSymbol: string,
  destinationType?: DirectDepositDestinationType,
): Promise<DirectDepositSessionResponse> => {
  const jwt = getJWTToken();

  const response = await fetchWithTimeout(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/deposit/direct-session`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify({
        chainId,
        tokenSymbol,
        ...(destinationType ? { destinationType } : {}),
      }),
    },
    DIRECT_DEPOSIT_SESSION_TIMEOUT_MS,
  );

  if (!response.ok) throw response;

  return response.json();
};

/**
 * Poll for a deposit landing on the user's direct deposit address.
 * `since` is the epoch-ms instant the client started watching, so deposits from
 * an earlier visit never trigger a redirect.
 */
export const getDetectedDirectDeposit = async (
  since: number,
  destinationType?: DirectDepositDestinationType,
): Promise<DetectedDirectDepositResponse> => {
  const jwt = getJWTToken();

  const params = new URLSearchParams({ since: String(since) });
  if (destinationType) params.set('destinationType', destinationType);

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/deposit/direct-deposit-detected?${params}`,
    {
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

/**
 * The deposit bridge fee a deposit to this destination would pay, without an
 * amount: whether it applies on this chain, and at what rate. The rate is the
 * one set for the route and chain on the admin Deposit fees page, or the 0.03%
 * default where none is set.
 */
export const getDepositFeeQuote = async (
  destinationType: 'PROTOCOL' | 'RAIN_CARD' | 'WALLET',
  chainId: number,
  tokenSymbol: string,
): Promise<DepositFeeQuote> => {
  const jwt = getJWTToken();

  const params = new URLSearchParams({
    destinationType,
    chainId: String(chainId),
    tokenSymbol,
  });

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/deposit/fee-quote?${params}`,
    {
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

export const getDirectDepositSession = async (
  sessionId: string,
): Promise<DirectDepositSessionResponse> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/deposit/direct-session/${sessionId}`,
    {
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

export const deleteDirectDepositSession = async (
  clientTxId: string,
): Promise<{ success: boolean; message: string }> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/deposit/direct-session/${clientTxId}`,
    {
      method: 'DELETE',
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

// Safe recovery: funds in the user's Safe on networks the app does not run on

/** How long `execute` may take: deploying the Safe, sending, and the receipt. */
const SAFE_RECOVERY_EXECUTE_TIMEOUT_MS = 150_000;

/** Reads: the balances read the chain, so they get more than a plain lookup. */
const SAFE_RECOVERY_READ_TIMEOUT_MS = 20_000;

/**
 * Reads a recovery response inside the request's deadline: the status check and the body both,
 * so a body that stalls after the headers still times out. A non-OK response is thrown as is.
 */
const readSafeRecovery =
  <T>(parse: (body: unknown) => T) =>
  async (response: Response): Promise<T> => {
    if (!response.ok) throw response;
    return parse(await response.json());
  };

const safeRecoveryHeaders = (): Record<string, string> => {
  const jwt = getJWTToken();
  return {
    'Content-Type': 'application/json',
    ...getPlatformHeaders(),
    ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
  };
};

/** Tokens in the user's Safe on networks the app does not run on (Plasma). */
export const getSafeRecoveryBalances = (): Promise<SafeRecoveryBalancesResponse> =>
  fetchWithTimeout(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/safe-recovery/balances`,
    { headers: safeRecoveryHeaders(), credentials: 'include' },
    SAFE_RECOVERY_READ_TIMEOUT_MS,
    readSafeRecovery(parseSafeRecoveryBalances),
  );

/**
 * The Safe transaction that moves the whole balance of one token back into
 * Solid. The backend picks the destination and amount; the caller checks them
 * before asking the user to sign.
 */
export const prepareSafeRecovery = async (request: {
  chainId: number;
  tokenAddress: string;
}): Promise<SafeRecoveryPrepared> =>
  fetchWithTimeout(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/safe-recovery/prepare`,
    {
      method: 'POST',
      headers: safeRecoveryHeaders(),
      credentials: 'include',
      body: JSON.stringify(request),
    },
    DIRECT_DEPOSIT_SESSION_TIMEOUT_MS,
    // Checked field by field before signing, by `verifiedSafeRecoveryHash`.
    readSafeRecovery(body => body as SafeRecoveryPrepared),
  );

/** Hand over the user's signature; the backend relays the Safe transaction. */
export const executeSafeRecovery = (id: string, signature: string): Promise<SafeRecovery> =>
  fetchWithTimeout(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/safe-recovery/${encodeURIComponent(id)}/execute`,
    {
      method: 'POST',
      headers: safeRecoveryHeaders(),
      credentials: 'include',
      body: JSON.stringify({ signature }),
    },
    SAFE_RECOVERY_EXECUTE_TIMEOUT_MS,
    readSafeRecovery(parseSafeRecovery),
  );

/** One recovery, its status read fresh from the chain when still on its way. */
export const getSafeRecovery = (id: string): Promise<SafeRecovery> =>
  fetchWithTimeout(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/safe-recovery/${encodeURIComponent(id)}`,
    { headers: safeRecoveryHeaders(), credentials: 'include' },
    SAFE_RECOVERY_READ_TIMEOUT_MS,
    readSafeRecovery(parseSafeRecovery),
  );

// rhino.fi Smart Deposit Address API

/**
 * The chains rhino.fi takes deposits on, the tokens on each and where each can
 * be paid out. Unauthenticated, like `/deposit/assets`: the answer is config and
 * the same for everyone. `enabled: false` means rhino.fi is not configured on
 * this backend, and nothing rhino is offered.
 */
export const getRhinoDepositAssets = async (): Promise<RhinoDepositAssetsResponse> => {
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/deposit/rhino/assets`,
    {
      credentials: 'include',
      headers: {
        ...getPlatformHeaders(),
      },
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

/**
 * The user's rhino.fi deposit address for a (chain, token, destination).
 *
 * A POST because the backend creates the address on first ask, but the answer is
 * stable: one address per destination, the same on every EVM chain. Like the
 * direct-deposit session it can wait on a third party, so it fails rather than
 * hangs. 400: the combination is not offered; 412: the user has no wallet yet;
 * 503: rhino.fi is unavailable or not configured.
 */
export const createRhinoDepositAddress = async (
  request: RhinoDepositAddressRequest,
): Promise<RhinoDepositAddressResponse> => {
  const jwt = getJWTToken();

  const response = await fetchWithTimeout(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/deposit/rhino/address`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify(request),
    },
    DIRECT_DEPOSIT_SESSION_TIMEOUT_MS,
  );

  if (!response.ok) throw response;

  return response.json();
};

/**
 * The user's rhino.fi deposits seen since `since` (epoch ms) — the leg before
 * the payout reaches Solid, which the regular deposit pipeline reports from
 * there on.
 */
export const getRhinoDeposits = async (since: number): Promise<RhinoDepositsResponse> => {
  const jwt = getJWTToken();

  const params = new URLSearchParams({ since: String(since) });

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/deposit/rhino/deposits?${params}`,
    {
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

export const fetchHistoricalAPY = async (
  days: string = '30',
  vault?: VaultType,
): Promise<HistoricalAPYPoint[]> => {
  // No stock vault has a rate history to chart yet: an empty chart, rather than the
  // USD vault's history under its name.
  if (isStockVaultType(vault)) return [];
  const params = new URLSearchParams({ days });
  // Every vault but the USD default names itself. soEURC used to fall to the
  // default and would have charted the USD vault's history as its own; the
  // analytics API takes `vault=eur` and answers from soEUR's own exchange-rate
  // table (a flat 0% where that table is not configured).
  switch (vault) {
    case VaultType.FUSE:
      params.set('vault', VaultType.FUSE);
      break;
    case VaultType.ETH:
      params.set('vault', VaultType.ETH);
      break;
    case VaultType.EUR:
      params.set('vault', VaultType.EUR);
      break;
    case VaultType.BTC:
      params.set('vault', VaultType.BTC);
      break;
    default:
  }
  const response = await axios.get<HistoricalAPYPoint[]>(
    `${EXPO_PUBLIC_FLASH_ANALYTICS_API_BASE_URL}/analytics/v1/bigquery-metrics/historical-apy?${params.toString()}`,
  );
  return response.data;
};

/**
 * Step 1: Ask for a recovery code.
 *
 * `identifier` is an email or a username. `email` is sent alongside it only
 * when the identifier is an address, so a backend that predates the username
 * path still reads the field it knows.
 */
export const initRecoveryOtp = async (
  identifier: string,
): Promise<
  OtpChallenge & {
    /**
     * Masked address the code went to, e.g. `o•••••@gmail.com`. Absent from an
     * older backend; the caller falls back to what the user typed.
     */
    emailHint?: string;
  }
> => {
  const trimmed = identifier.trim();
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/auths/init-recovery-otp`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(await getBotProtectionHeaders()),
      },
      body: JSON.stringify({
        identifier: trimmed,
        ...(trimmed.includes('@') && { email: trimmed }),
      }),
    },
  );
  const data = await response.json();
  if (!response.ok) throw data;
  return data;
};

/** The session a recovery opens, ready for `storeSession`. */
export type RecoverySession = {
  credentialBundle: string;
  userId: string;
  organizationId: string;
  /**
   * When the session minted here stops being able to act, as epoch ms. The
   * add-passkey step that follows cannot renew it, so it checks this rather
   * than offering a retry that cannot succeed.
   */
  expiresAt?: number;
};

/**
 * The code checked out, and the login waits for this device's signature:
 * sign `loginMessage` with the key the code was encrypted with
 * (`signRecoveryLogin`) and send it to {@link completeRecoveryLogin}
 * before `loginExpiresAt` (epoch ms).
 */
export type RecoveryLoginRequired = {
  loginRequired: true;
  loginMessage: string;
  loginExpiresAt: number;
};

/**
 * Step 2: Verify the recovery code (public, no auth).
 *
 * The backend answers with the login for this device to sign. A backend that
 * predates encrypted codes (or the code going as typed) answers with the
 * session directly.
 */
export const verifyRecoveryOtp = async (
  otpId: string,
  /** The code from `prepareOtpCode`: encrypted to the challenge's target. */
  code: OtpCodeBody,
  /**
   * The address the code went to, when this recovery started from one. Omitted
   * for a username recovery, which never learns it — the backend resolves the
   * account from the address the challenge was issued against instead.
   */
  email: string | undefined,
  /** The session key the recovered session is opened for (`createApiKeyPair`). */
  publicKey: string,
): Promise<RecoverySession | RecoveryLoginRequired> => {
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/auths/verify-recovery-otp`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
      },
      body: JSON.stringify({ otpId, ...code, ...(email && { email }), publicKey }),
    },
  );
  const data = await response.json();
  if (!response.ok) throw data;
  return data;
};

/**
 * Step 3: Open the recovered session (public, no auth) with this device's
 * signature over the login message step 2 returned. A wrong signature is
 * refused without spending the login, so a retry can still succeed.
 */
export const completeRecoveryLogin = async (
  otpId: string,
  /** Hex r||s over the login message, from `signRecoveryLogin`. */
  signature: string,
): Promise<RecoverySession> => {
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/auths/complete-recovery-login`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
      },
      body: JSON.stringify({ otpId, signature }),
    },
  );
  const data = await response.json();
  if (!response.ok) throw data;
  return data;
};

/**
 * The swap list is part of every wallet balance read (it decides which tokens show), and the
 * global axios has no timeout: a hung request held the whole read, and the home balances behind
 * it, until the OS gave up. Without the list the read degrades as it already does on a failure.
 */
const TOKEN_LIST_TIMEOUT_MS = 10_000;

export const fetchTokenList = async (params: SwapTokenRequest) => {
  const response = await axios.get<SwapTokenResponse[]>(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/swap-tokens`,
    {
      params,
      timeout: TOKEN_LIST_TIMEOUT_MS,
    },
  );
  return response.data;
};

// =====================================================================
// Agent Wallet
// =====================================================================

const agentEndpoint = (path: string) =>
  `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/agents${path}`;

const agentJsonHeaders = () => {
  const jwt = getJWTToken();
  return {
    'Content-Type': 'application/json',
    ...getPlatformHeaders(),
    ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
  };
};

const postAgentJson = async <T>(path: string, body?: unknown): Promise<T> => {
  const response = await fetch(agentEndpoint(path), {
    method: 'POST',
    headers: agentJsonHeaders(),
    credentials: 'include',
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw response;
  return response.json();
};

export const provisionAgentInit = (): Promise<ProvisioningInitResponse> =>
  postAgentJson('/provision/init');

export const provisionAgentWalletAccount = (
  input: ProvisioningStepInput,
): Promise<{ activity: ProvisioningActivity }> => postAgentJson('/provision/wallet-account', input);

export const provisionAgentUser = (
  input: ProvisioningStepInput,
): Promise<{ activity: ProvisioningActivity }> => postAgentJson('/provision/user', input);

export const provisionAgentPolicy = (
  input: ProvisioningStepInput,
): Promise<{ agentEoaAddress: string }> => postAgentJson('/provision/policy', input);

export const fetchAgent = async (): Promise<AgentSummary> => {
  const response = await fetch(agentEndpoint('/me'), {
    method: 'GET',
    headers: agentJsonHeaders(),
    credentials: 'include',
  });
  if (!response.ok) throw response;
  return response.json();
};

/**
 * Returns true iff the user has at least one successful AGENT_WALLET_DEPOSIT
 * activity. Cached on the UI side to avoid re-querying on every render.
 */
export const fetchAgentHasDeposited = async (): Promise<boolean> => {
  const jwt = getJWTToken();
  const url = `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/activity?scope=agent&type=agent_wallet_deposit&status=success&limit=1`;
  const response = await fetch(url, {
    headers: {
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
  });
  if (!response.ok) throw response;
  const json = (await response.json()) as { totalDocs?: number; docs?: unknown[] };
  return (json.totalDocs ?? json.docs?.length ?? 0) > 0;
};

export const fetchAgentApiKeys = async (): Promise<AgentApiKeySummary[]> => {
  const response = await fetch(agentEndpoint('/me/api-keys'), {
    method: 'GET',
    headers: agentJsonHeaders(),
    credentials: 'include',
  });
  if (!response.ok) throw response;
  return response.json();
};

export const generateAgentApiKey = async (name?: string): Promise<GenerateAgentApiKeyResponse> => {
  const response = await fetch(agentEndpoint('/me/api-keys'), {
    method: 'POST',
    headers: agentJsonHeaders(),
    credentials: 'include',
    body: JSON.stringify({ name }),
  });
  if (!response.ok) throw response;
  return response.json();
};

export const revokeAgentApiKey = async (id: string): Promise<void> => {
  const response = await fetch(agentEndpoint(`/me/api-keys/${id}`), {
    method: 'DELETE',
    headers: agentJsonHeaders(),
    credentials: 'include',
  });
  if (!response.ok) throw response;
};

export const fetchAddressBook = async (): Promise<AddressBookResponse[]> => {
  const jwt = getJWTToken();
  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/address-book`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
  });

  if (!response.ok) throw response;
  return response.json();
};

/**
 * Addresses the feed can name without a saved contact: the user's own wallets ("your wallet") and
 * Solid's (cashback and referral payouts, the deposit account). Lower priority than the user's own
 * contacts, which they named themselves.
 */
export const fetchKnownAddresses = async (): Promise<KnownAddressResponse[]> => {
  const jwt = getJWTToken();
  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/address-book/known`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
  });

  if (!response.ok) throw response;
  return response.json();
};

export const addToAddressBook = async (data: AddressBookRequest): Promise<AddressBookResponse> => {
  const jwt = getJWTToken();
  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/address-book`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
    body: JSON.stringify(data),
  });

  if (!response.ok) throw response;
  return response.json();
};

/**
 * Every (chain, token) a deposit may be sent in, with the minimum worth sending.
 *
 * Unauthenticated, like the other config endpoints — the answer is the same for
 * everyone. Callers must cope with it failing: the deposit screens fall back to
 * their committed table rather than showing no minimum at all.
 */
export const getDepositAssets = async (): Promise<DepositAssetsResponse> => {
  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/deposit/assets`, {
    credentials: 'include',
    headers: {
      ...getPlatformHeaders(),
    },
  });

  if (!response.ok) throw response;

  return response.json();
};

export const getCardDepositBonusConfig = async (): Promise<CardDepositBonusConfig> => {
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/app-config/card-deposit-bonus`,
    {
      credentials: 'include',
      headers: {
        ...getPlatformHeaders(),
      },
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

/** The defaults apply until it answers, so a slow request only delays a dashboard change. */
const ADDRESS_POISONING_CONFIG_TIMEOUT_MS = 10_000;

/**
 * The address-poisoning protections, as set on the admin dashboard (Config →
 * Address poisoning). Public, like the other config endpoints. Read through
 * `parseAddressPoisoningConfig`, which keeps a default for anything missing.
 */
export const getAddressPoisoningConfig = async (): Promise<unknown> => {
  const response = await fetchWithTimeout(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/app-config/address-poisoning`,
    {
      credentials: 'include',
      headers: {
        ...getPlatformHeaders(),
      },
    },
    ADDRESS_POISONING_CONFIG_TIMEOUT_MS,
  );

  if (!response.ok) throw response;

  return response.json();
};

/** How long the dashboard's TransFi list may take before the build's applies alone. */
const TRANSFI_PROHIBITED_TIMEOUT_MS = 10_000;

/**
 * Where TransFi's cash deposits and cash-outs are hidden, as set on the admin
 * dashboard (Config → Countries). Public, and empty until someone sets it; the
 * build's own list always applies on top.
 */
export const getTransfiProhibitedCountries = async (): Promise<{
  prohibitedCountries: string[];
}> => {
  // Callers hold TransFi back until this settles, so a request that never
  // answers must not hide it for good: time it out, and the build's list applies.
  const response = await fetchWithTimeout(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/country-access/transfi`,
    {
      credentials: 'include',
      headers: {
        ...getPlatformHeaders(),
      },
    },
    TRANSFI_PROHIBITED_TIMEOUT_MS,
  );

  if (!response.ok) throw response;

  const body: unknown = await response.json();
  const countries = (body as { prohibitedCountries?: unknown } | null)?.prohibitedCountries;
  // A malformed answer is a failed read, not an empty list: an empty list
  // would quietly drop every country the dashboard closed.
  if (!Array.isArray(countries)) {
    throw new Error('Malformed TransFi prohibited-countries response');
  }
  return {
    prohibitedCountries: countries.filter((code): code is string => typeof code === 'string'),
  };
};

export const getLandingPageApy = async (): Promise<LandingPageApyConfig> => {
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/app-config/landing-page-apy`,
    {
      credentials: 'include',
      headers: {
        ...getPlatformHeaders(),
      },
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

export const getHoldingFundsPointsMultiplier =
  async (): Promise<HoldingFundsPointsMultiplierConfig> => {
    const response = await fetch(
      `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/app-config/holding-funds-points-multiplier`,
      {
        credentials: 'include',
        headers: {
          ...getPlatformHeaders(),
        },
      },
    );

    if (!response.ok) throw response;

    return response.json();
  };

// ============================================
// Activity Webhook API Functions
// (live updates arrive over the realtime socket — see lib/realtime)
// ============================================

/**
 * Get current webhook registration status for the user.
 * Returns which chains are registered for activity webhooks.
 */
export const getWebhookStatus = async (): Promise<WebhookStatus> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/activity/webhook-status`,
    {
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

/**
 * Ensure user is subscribed to activity webhooks.
 * Safe to call multiple times - won't create duplicates.
 * Automatically registers for Ethereum and Fuse chains.
 */
export const ensureWebhookSubscription = async (): Promise<EnsureWebhookResponse> => {
  const jwt = getJWTToken();

  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/activity/ensure-webhook-subscription`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
  );

  if (!response.ok) throw response;

  return response.json();
};

// Push Notification Token Management

/**
 * Register this device's push token. `timezone` (the device's IANA zone) lets
 * marketing nudges wait out the user's quiet hours; `appVersion` lets the
 * backend tell which builds a token belongs to. Older backends ignore both.
 */
export const registerPushToken = async (
  token: string,
  platform: string,
  device: { timezone?: string; appVersion?: string } = {},
) => {
  const jwt = getJWTToken();
  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/users/push-token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
    body: JSON.stringify({ token, platform, ...device }),
  });
  if (!response.ok) throw response;
  return response.json();
};

export const removePushToken = async (token: string) => {
  const jwt = getJWTToken();
  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/users/push-token`, {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
    body: JSON.stringify({ token }),
  });
  if (!response.ok) throw response;
  return response.json();
};

/**
 * Names the account a request is made for. On web the session cookie says who
 * is signed in, and another tab can switch it to a different account without
 * this one knowing: the server refuses (409) a request whose account is not
 * the signed-in one, before reading or writing anything.
 */
export const expectedAccountHeaders = (expectedUserId?: string): Record<string, string> =>
  expectedUserId ? { 'X-Expected-Account': expectedUserId } : {};

/** The signed-in user's marketing email choice. */
export const getMarketingConsent = async (expectedUserId?: string): Promise<MarketingConsent> => {
  const jwt = getJWTToken();
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/users/me/marketing-consent`,
    {
      credentials: 'include',
      headers: {
        ...getPlatformHeaders(),
        ...expectedAccountHeaders(expectedUserId),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
    },
  );
  if (!response.ok) throw response;
  return response.json();
};

/**
 * Turn marketing emails on or off. Off also takes the address off marketing
 * lists straight away; on adds it at the next nightly sync.
 */
export const updateMarketingConsent = async (
  marketingConsent: boolean,
  expectedUserId?: string,
): Promise<MarketingConsent> => {
  const jwt = getJWTToken();
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/users/me/marketing-consent`,
    {
      method: 'PUT',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...expectedAccountHeaders(expectedUserId),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      body: JSON.stringify({ marketingConsent }),
    },
  );
  if (!response.ok) throw response;
  return response.json();
};

/** The customer's own requests for a copy of their data or its erasure. */
export const getMyPrivacyRequests = async (expectedUserId?: string): Promise<MyPrivacyRequests> => {
  const jwt = getJWTToken();
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/users/me/privacy-requests`,
    {
      credentials: 'include',
      headers: {
        ...getPlatformHeaders(),
        ...expectedAccountHeaders(expectedUserId),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
    },
  );
  if (!response.ok) throw response;
  return response.json();
};

/**
 * Ask for a copy of their data or for it to be erased. The team answers
 * within the deadline; asking again while one is open returns that one.
 */
export const createMyPrivacyRequest = async (
  type: PrivacyRequestType,
  expectedUserId?: string,
): Promise<MyPrivacyRequests> => {
  const jwt = getJWTToken();
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/users/me/privacy-requests`,
    {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...expectedAccountHeaders(expectedUserId),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      body: JSON.stringify({ type }),
    },
  );
  if (!response.ok) throw response;
  return response.json();
};

export const trackUserPlatform = async (platform: typeof Platform.OS) => {
  const jwt = getJWTToken();
  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/users/platforms`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
    body: JSON.stringify({ platform }),
  });
  if (!response.ok) throw response;
};

/**
 * Record that the user opened the app (launch or return to the foreground) and
 * read back whether this open should surface the native in-app review sheet.
 * The eligibility rules — card deposits, cooldown — live on the backend so they
 * survive a reinstall and can be tuned without shipping an app update.
 */
export const recordAppOpen = async (
  platform: typeof Platform.OS,
  deviceId?: string,
): Promise<AppOpenResponse> => {
  const jwt = getJWTToken();
  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/app-opens`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
    body: JSON.stringify({
      platform,
      appVersion: Application.nativeApplicationVersion ?? undefined,
      deviceId,
    }),
  });
  if (!response.ok) throw response;
  return response.json();
};

/** A failure the app just showed, as `POST /accounts/v1/client-errors` takes it. */
export interface ClientErrorReport {
  ref: string;
  eventId: string;
  requestId?: string;
  action: string;
  code: string;
  kind: string;
  surface: 'sheet' | 'toast' | 'inline' | 'screen';
  title: string;
  body?: string;
  message?: string;
  httpStatus?: number;
  nothingSent?: boolean;
  platform?: 'ios' | 'android' | 'web';
  appVersion?: string;
  route?: string;
  details?: { amount?: string; token?: string; network?: string };
  occurredAt: string;
}

/**
 * Record a failure the user was shown, under the Ref on their screen, so
 * support can look it up from the admin portal. Works signed out too: sign-up
 * and login fail as well. Telemetry only — callers must not await it in a UI
 * path or surface its failure.
 */
export const reportClientError = async (report: ClientErrorReport): Promise<void> => {
  const jwt = getJWTToken();
  const response = await fetch(`${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/client-errors`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
    body: JSON.stringify(report),
  });
  if (!response.ok) throw response;
};

/** Confirm the native review sheet was actually invoked, starting its cooldown. */
export const markStoreReviewPrompted = async (
  platform: typeof Platform.OS,
): Promise<StoreReviewPromptedResponse> => {
  const jwt = getJWTToken();
  const response = await fetch(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/app-opens/review-prompted`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify({ platform }),
    },
  );
  if (!response.ok) throw response;
  return response.json();
};

export const fetchSavingsSummary = async (
  vault: string = 'USDC',
): Promise<SavingsSummaryResponse> => {
  const jwt = getJWTToken();

  const url = new URL('/accounts/v1/savings/summary', EXPO_PUBLIC_FLASH_API_BASE_URL);
  url.searchParams.append('vault', vault);

  const response = await fetch(url.toString(), {
    headers: {
      ...getPlatformHeaders(),
      ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
    },
    credentials: 'include',
  });

  if (!response.ok) throw response;

  return response.json();
};

/** A stock token's market data from the backend's shared CoinGecko cache. */
export type StockMarket = {
  priceUsd: number;
  /** Over the last 24 hours: the tokens trade around the clock. */
  change24hUsd: number | null;
  change24hPercent: number | null;
  /** The token's own 24-hour trading volume. */
  volume24hUsd: number | null;
  high24hUsd: number | null;
  low24hUsd: number | null;
};

/** The ranges the stock chart takes. */
export type StockChartRange = '1D' | '1W' | '1M' | '3M' | '1Y' | 'ALL';

/** `[timestamp ms, USD price]`, oldest first. */
export type StockPricePoint = [number, number];

const STOCK_MARKET_TIMEOUT_MS = 8_000;

const fetchStockRoute = async <T>(route: string): Promise<T> => {
  const jwt = getJWTToken();
  const response = await fetchWithTimeout(
    `${EXPO_PUBLIC_FLASH_API_BASE_URL}/accounts/v1/prices/stocks${route}`,
    {
      headers: {
        ...getPlatformHeaders(),
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
      },
      credentials: 'include',
    },
    STOCK_MARKET_TIMEOUT_MS,
  );
  if (!response.ok) throw new Error(`Stock market data responded ${response.status}`);
  return (await response.json()) as T;
};

const finiteOrNull = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

/**
 * Every stock token's market data (price, the last 24 hours' change and volume), by
 * ticker. A stock with no data is left out.
 */
export const fetchStockMarkets = async (): Promise<Record<string, StockMarket>> => {
  const data = await fetchStockRoute<{ stocks?: Record<string, Partial<StockMarket>> }>('');
  const markets: Record<string, StockMarket> = {};
  for (const [ticker, row] of Object.entries(data?.stocks ?? {})) {
    const price = finiteOrNull(row?.priceUsd);
    if (price === null || price <= 0) continue;
    markets[ticker] = {
      priceUsd: price,
      change24hUsd: finiteOrNull(row.change24hUsd),
      change24hPercent: finiteOrNull(row.change24hPercent),
      volume24hUsd: finiteOrNull(row.volume24hUsd),
      high24hUsd: finiteOrNull(row.high24hUsd),
      low24hUsd: finiteOrNull(row.low24hUsd),
    };
  }
  return markets;
};

/** A stock token's USD price over `range`, oldest first; malformed points dropped. */
export const fetchStockChart = async (
  ticker: string,
  range: StockChartRange,
): Promise<StockPricePoint[]> => {
  const data = await fetchStockRoute<{ points?: unknown }>(
    `/${encodeURIComponent(ticker)}/chart?range=${range}`,
  );
  if (!Array.isArray(data?.points)) return [];
  return data.points.filter(
    (point): point is StockPricePoint =>
      Array.isArray(point) && finiteOrNull(point[0]) !== null && (finiteOrNull(point[1]) ?? 0) > 0,
  );
};
