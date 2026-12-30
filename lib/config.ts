import { Address } from 'viem';
import { mainnet } from 'viem/chains';

import { supportApiUrlFor } from '@/lib/support/supportApiUrl';
import { parseRetiredCashModulesV2 } from '@/lib/utils/safeModules';

import type { CardProvider } from '@/lib/types';

export const EXPO_PUBLIC_BASE_URL = process.env.EXPO_PUBLIC_BASE_URL ?? '';
export const EXPO_PUBLIC_CARD_ISSUER = process.env.EXPO_PUBLIC_CARD_ISSUER as
  | CardProvider
  | undefined;
/**
 * Fallback only, while the Alchemy JWT rolls out: Alchemy requests carry the
 * signed-in user's short-lived token (lib/alchemyAuth.ts) and use this key
 * only when there is no token to be had (signed out, or the backend has no
 * signing key for this platform yet). Leave it unset once tokens work, so no
 * Alchemy key ships in the app.
 */
export const EXPO_PUBLIC_ALCHEMY_API_KEY = process.env.EXPO_PUBLIC_ALCHEMY_API_KEY ?? '';
export const EXPO_PUBLIC_PIMLICO_API_KEY = process.env.EXPO_PUBLIC_PIMLICO_API_KEY ?? '';
// Pimlico sponsorship policy attached to every userop. Empty means no policy is sent.
export const EXPO_PUBLIC_PIMLICO_SPONSORSHIP_POLICY_ID =
  process.env.EXPO_PUBLIC_PIMLICO_SPONSORSHIP_POLICY_ID ?? '';
export const EXPO_PUBLIC_FLASH_API_BASE_URL = process.env.EXPO_PUBLIC_FLASH_API_BASE_URL ?? '';
/**
 * flash-support-service (the in-house support chat), e.g.
 * https://support-api.solid.xyz. Empty means the chat is unavailable and the
 * app keeps using Intercom. Unset, it follows the accounts API: qa builds get
 * the qa support service and production builds the production one; see
 * `supportApiUrlFor`.
 */
export const EXPO_PUBLIC_SUPPORT_API_BASE_URL =
  process.env.EXPO_PUBLIC_SUPPORT_API_BASE_URL || supportApiUrlFor(EXPO_PUBLIC_FLASH_API_BASE_URL);
export const EXPO_PUBLIC_FLASH_ANALYTICS_API_BASE_URL =
  process.env.EXPO_PUBLIC_FLASH_ANALYTICS_API_BASE_URL ?? '';
export const EXPO_PUBLIC_ENVIRONMENT = process.env.EXPO_PUBLIC_ENVIRONMENT ?? '';
/**
 * Error tracking (GlitchTip, self-hosted at https://glitchtip.fuse.io).
 *
 * The SDK is still `@sentry/react-native` — GlitchTip speaks the Sentry
 * ingest protocol, so the env vars keep the SENTRY_ prefix that the SDK and
 * `sentry-cli` read. Only the DSN host changes.
 *
 * Empty DSN disables reporting entirely, which is what local dev and any
 * deployment that has not been given the secret should do.
 */
export const EXPO_PUBLIC_SENTRY_DSN = process.env.EXPO_PUBLIC_SENTRY_DSN ?? '';
/**
 * Release identifier, `solid-ui@<git-commit-sha>`, set by scripts/export-web.mjs
 * at web build time and matched by the source map upload so stack traces
 * resolve. Native builds leave this empty on purpose: the Sentry Expo plugin
 * uploads under the SDK's auto-derived `<bundleId>@<version>+<build>` release,
 * and overriding it here would point events at a release that has no artifacts.
 */
export const EXPO_PUBLIC_SENTRY_RELEASE = process.env.EXPO_PUBLIC_SENTRY_RELEASE ?? '';
/**
 * Report the failures users are shown without a Ref, and other error toasts,
 * to the accounts service for the admin Errors page. On unless set to `false`;
 * never sends anything from a dev build either way (see lib/telemetry).
 */
export const EXPO_PUBLIC_ERRORS_INGEST_ENABLED =
  process.env.EXPO_PUBLIC_ERRORS_INGEST_ENABLED !== 'false';
// Sandbox: skip the TransFi buy-crypto KYC gate on the client and go straight to
// the amount/quote screen. Pair with backend TRANSFI_SKIP_KYC. Never set in prod.
export const EXPO_PUBLIC_TRANSFI_SKIP_KYC = process.env.EXPO_PUBLIC_TRANSFI_SKIP_KYC === 'true';
// Comma-separated ISO alpha-2 codes TransFi refuses to onboard (UA,RU,BY…).
// Unset falls back to the list in constants/compliance.ts; set it empty to block none.
export const EXPO_PUBLIC_TRANSFI_PROHIBITED_COUNTRIES =
  process.env.EXPO_PUBLIC_TRANSFI_PROHIBITED_COUNTRIES;
/**
 * Card spend v2: the Credit and Smart funding modes, and the borrow position behind them.
 *
 * Gated on a flag rather than on whether {@link ADDRESSES}.fuse.cashModuleV2 is still the zero
 * address, so a QA build can point at a testnet deployment before mainnet has one. Off means the
 * card behaves exactly as it does today — every cardholder is on v1, spending cash, and the two
 * modes they cannot use are not offered.
 *
 * The flag alone is not sufficient: the addresses have to be real too, which
 * `isCardSpendV2Configured` checks. Both are required because they fail differently — a flag with
 * no address is a misconfigured build, and an address with no flag is a deliberate dark launch.
 */
export const EXPO_PUBLIC_CARD_SPEND_V2 = process.env.EXPO_PUBLIC_CARD_SPEND_V2 === 'true';
// Onramper buy-crypto (iOS only — the SDK has no Android/web implementation).
// `apiKey` is Onramper's publishable partner key: EXPO_PUBLIC_* values are inlined
// into the JS bundle, so only ever put a publishable key here, never a secret.
export const EXPO_PUBLIC_THIRDWEB_CLIENT_ID = process.env.EXPO_PUBLIC_THIRDWEB_CLIENT_ID ?? '';
export const EXPO_PUBLIC_TURNKEY_API_BASE_URL = process.env.EXPO_PUBLIC_TURNKEY_API_BASE_URL ?? '';
export const EXPO_PUBLIC_TURNKEY_ORGANIZATION_ID =
  process.env.EXPO_PUBLIC_TURNKEY_ORGANIZATION_ID ?? '';
export const EXPO_PUBLIC_SHARED_REVIEW_ACCESS_EMAIL =
  process.env.EXPO_PUBLIC_SHARED_REVIEW_ACCESS_EMAIL ?? '';
/**
 * Cloudflare Turnstile site key (public by design) for the web app's proof it is
 * a real browser on recovery, signup and account lookups. Unset, the web app
 * sends no token — fine while the backend's bot protection is in monitor mode.
 * See lib/botProtection.web.ts.
 */
export const EXPO_PUBLIC_TURNSTILE_SITE_KEY = process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY ?? '';
export const EXPO_PUBLIC_BRIDGE_AUTO_DEPOSIT_ADDRESS =
  process.env.EXPO_PUBLIC_BRIDGE_AUTO_DEPOSIT_ADDRESS ?? '';
export const EXPO_PUBLIC_FLASH_REWARDS_API_BASE_URL =
  process.env.EXPO_PUBLIC_FLASH_REWARDS_API_BASE_URL ?? '';
export const EXPO_PUBLIC_MINIMUM_SPONSOR_AMOUNT =
  process.env.EXPO_PUBLIC_MINIMUM_SPONSOR_AMOUNT ?? '10';
export const EXPO_PUBLIC_MINIMUM_FUSE_DEPOSIT_AMOUNT =
  process.env.EXPO_PUBLIC_MINIMUM_FUSE_DEPOSIT_AMOUNT ?? '5000';
export const EXPO_PUBLIC_MINIMUM_ETH_DEPOSIT_AMOUNT =
  process.env.EXPO_PUBLIC_MINIMUM_ETH_DEPOSIT_AMOUNT ?? '0.01';
/** Minimum WBTC (on Ethereum or Base) into soBTC: about $50 at $100k a BTC. */
export const EXPO_PUBLIC_MINIMUM_BTC_DEPOSIT_AMOUNT =
  process.env.EXPO_PUBLIC_MINIMUM_BTC_DEPOSIT_AMOUNT ?? '0.0005';
/**
 * Minimum USDC for a card funding the backend carries out: from the Solid
 * wallet, or from a connected wallet to the card's deposit address. Matches the
 * backend's MINIMUM_SPONSOR_AMOUNT_CARD, which refuses or refunds anything less.
 */
export const EXPO_PUBLIC_MINIMUM_CARD_DEPOSIT_AMOUNT =
  process.env.EXPO_PUBLIC_MINIMUM_CARD_DEPOSIT_AMOUNT ?? '10';

/** Minimum EURC into soEURC. Unset, it matches the USD vault's minimum (in EURC rather than USDC). */
export const EXPO_PUBLIC_MINIMUM_EUR_DEPOSIT_AMOUNT =
  process.env.EXPO_PUBLIC_MINIMUM_EUR_DEPOSIT_AMOUNT ?? EXPO_PUBLIC_MINIMUM_SPONSOR_AMOUNT;
export const EXPO_PUBLIC_FUSE_GAS_RESERVE = process.env.EXPO_PUBLIC_FUSE_GAS_RESERVE ?? '0.01';
export const EXPO_PUBLIC_LIFI_API_URL = process.env.EXPO_PUBLIC_LIFI_API_URL ?? '';
export const EXPO_PUBLIC_INTERCOM_APP_ID = process.env.EXPO_PUBLIC_INTERCOM_APP_ID ?? '';
export const EXPO_PUBLIC_INTERCOM_IOS_API_KEY = process.env.EXPO_PUBLIC_INTERCOM_IOS_API_KEY ?? '';
export const EXPO_PUBLIC_INTERCOM_ANDROID_API_KEY =
  process.env.EXPO_PUBLIC_INTERCOM_ANDROID_API_KEY ?? '';
export const EXPO_PUBLIC_FIREBASE_API_KEY = process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? '';
export const EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN = process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN ?? '';
export const EXPO_PUBLIC_FIREBASE_PROJECT_ID = process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? '';
export const EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET =
  process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET ?? '';
export const EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID =
  process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? '';
export const EXPO_PUBLIC_FIREBASE_APP_ID = process.env.EXPO_PUBLIC_FIREBASE_APP_ID ?? '';
export const EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID =
  process.env.EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID ?? '';
export const EXPO_PUBLIC_FIREBASE_DATABASE_URL =
  process.env.EXPO_PUBLIC_FIREBASE_DATABASE_URL ?? '';
export const EXPO_PUBLIC_AMPLITUDE_API_KEY = process.env.EXPO_PUBLIC_AMPLITUDE_API_KEY ?? '';
export const EXPO_PUBLIC_AMPLITUDE_PROXY_URL = process.env.EXPO_PUBLIC_AMPLITUDE_PROXY_URL ?? '';
/** The project token, public by design: it can only send events. Off outside production. */
export const EXPO_PUBLIC_POSTHOG_KEY =
  process.env.EXPO_PUBLIC_POSTHOG_KEY ||
  (EXPO_PUBLIC_ENVIRONMENT === 'production'
    ? 'phc_uHvfqMBA9txXbTS4ew5Pp9Wqjj5m3LrumphGVbUTZJoj'
    : '');
/** `https://eu.i.posthog.com` for a project in the EU: the wrong one drops every event. */
export const EXPO_PUBLIC_POSTHOG_HOST =
  process.env.EXPO_PUBLIC_POSTHOG_HOST || 'https://us.i.posthog.com';
export const EXPO_PUBLIC_MERKL_CAMPAIGN_ID = process.env.EXPO_PUBLIC_MERKL_CAMPAIGN_ID ?? '';
export const EXPO_PUBLIC_FLASH_VAULT_MANAGER_API_BASE_URL =
  process.env.EXPO_PUBLIC_FLASH_VAULT_MANAGER_API_BASE_URL ?? '';
export const EXPO_PUBLIC_BRIDGE_CARD_API_BASE_URL =
  process.env.EXPO_PUBLIC_BRIDGE_CARD_API_BASE_URL ?? '';
export const EXPO_PUBLIC_RAIN_CARD_PUBLIC_KEY_PEM = (
  process.env.EXPO_PUBLIC_RAIN_CARD_PUBLIC_KEY_PEM ?? ''
).replace(/\\n/g, '\n');
export const EXPO_PUBLIC_CARD_FUNDING_CHAIN_ID = Number(
  process.env.EXPO_PUBLIC_CARD_FUNDING_CHAIN_ID ?? '84532',
);
export const EXPO_PUBLIC_CARD_FUNDING_CHAIN_KEY =
  process.env.EXPO_PUBLIC_CARD_FUNDING_CHAIN_KEY ?? 'base';
export const EXPO_PUBLIC_RAIN_CARD_DEPOSIT_TOKEN_ADDRESS = (
  process.env.EXPO_PUBLIC_RAIN_CARD_DEPOSIT_TOKEN_ADDRESS ?? ''
).trim();
export const EXPO_PUBLIC_RAIN_CARD_DEPOSIT_TOKEN_SYMBOL =
  process.env.EXPO_PUBLIC_RAIN_CARD_DEPOSIT_TOKEN_SYMBOL ?? 'rUSD';
export const EXPO_PUBLIC_PERSONA_RAIN_TEMPLATE_ID =
  process.env.EXPO_PUBLIC_PERSONA_RAIN_TEMPLATE_ID ?? '';
export const EXPO_PUBLIC_PERSONA_SANDBOX_ENVIRONMENT_ID =
  process.env.EXPO_PUBLIC_PERSONA_SANDBOX_ENVIRONMENT_ID ?? '';
/**
 * Request new soUSD withdrawals on Base instead of Ethereum: shares bridge
 * Fuse -> Base and are queued on the Base vault for Base USDC.
 *
 * Off until the Fuse teller is peered with Base and the Base vault's transfer
 * hook is set. Before then a Fuse -> Base bridge reverts, or mints shares the
 * queue cannot pull. Withdrawals already bridged to Ethereum finish there
 * either way.
 */
export const EXPO_PUBLIC_SOUSD_BASE_WITHDRAWALS =
  process.env.EXPO_PUBLIC_SOUSD_BASE_WITHDRAWALS === 'true';

/**
 * Flashnet Orchestra — the Lightning fiat onramp.
 *
 * No key and no base URL live here any more. The accounts service holds the
 * Orchestra *server* key and proxies every call, so the app reaches Orchestra
 * only through EXPO_PUBLIC_FLASH_API_BASE_URL like any other backend feature.
 * Whether the deposit method is available is the backend's answer too — its
 * /orchestra/config route 503s when it has no key — so there is nothing to
 * gate on here either.
 */
export const isProduction = EXPO_PUBLIC_ENVIRONMENT === 'production';
// In-development features: visible on qa/preview builds, hidden in production.
export const isDevFeatureEnabled = !isProduction;
/**
 * Quote the launch cashback rates baked into the app (Core 3%, Prime 4%, Ultra
 * 5% — see `lib/tierCashback.ts`) rather than the rate the rewards API reports.
 *
 * On by default, because the API still serves the pre-launch rates and every
 * build would otherwise contradict the tier comparison screen. Set
 * EXPO_PUBLIC_HARDCODED_TIER_CASHBACK=false to hand the cashback surfaces back
 * to the API once the admin-configured rates are live.
 */
export const IS_TIER_CASHBACK_HARDCODED =
  process.env.EXPO_PUBLIC_HARDCODED_TIER_CASHBACK !== 'false';

/**
 * Marketing site that hosts the referral landing page.
 *
 * Distinct from {@link EXPO_PUBLIC_BASE_URL}, which is the app's own origin.
 * Staging points at the Webflow preview so a referral link shared from a QA
 * build lands on the QA site instead of sending testers into production.
 */
export const SOLID_WEBSITE_URL = isProduction
  ? 'https://www.solid.xyz'
  : 'https://solid-qa.webflow.io';

/**
 * The web app's own public origin, for links meant to open the app — the
 * referral invite link (`/invite/CODE`) above all. `app.solid.xyz` serves the
 * Universal Link / App Link files for every path, so the link opens the app
 * when it is installed and the web build's invite page when it is not. QA has
 * its own origin so a link shared from a QA build never lands in production.
 */
export const SOLID_APP_URL = isProduction ? 'https://app.solid.xyz' : 'https://app-qa.solid.xyz';

type Addresses = {
  ethereum: {
    teller: Address;
    weth: Address;
    usdc: Address;
    usdt: Address;
    usds: Address;
    nativeFeeToken: Address;
    vault: Address;
    paymasterAddress: Address;
    bridgePaymasterAddress: Address;
    boringQueue: Address;
    accountant: Address;
    soEthVault: Address;
    soEthTeller: Address;
    soEthAccountant: Address;
    soEthBoringQueue: Address;
  };
  fuse: {
    vault: Address;
    teller: Address;
    fuseVault: Address;
    fuseTeller: Address;
    fuseAccountant: Address;
    nativeFeeToken: Address;
    bridgePaymasterAddress: Address;
    merklDistributor: Address;
    cardDepositManager: Address;
    /** SolidCashModule — the Safe module the card backend debits through. */
    cashModule: Address;
    /** SolidCashLens — one-call read of a Safe's spending power across its allowlisted assets. */
    cashLens: Address;
    /**
     * SolidCashModuleV2 — the card spend module that adds the Credit and Smart funding modes.
     *
     * **One address for both halves.** The module is split into a core and a setters contract to
     * fit EIP-170, and the core `delegatecall`s anything it does not implement into the setters —
     * so callers only ever use this address, for reads as well as writes.
     *
     * A Safe is operated by v1 or by v2, never both: v2 goes inert while v1 is still enabled, and
     * `registerSafe` refuses unless v1 is disabled. Migration is therefore one batched user
     * operation, and it only happens when a cardholder first chooses a mode v1 cannot serve.
     */
    cashModuleV2: Address;
    /**
     * Earlier SolidCashModuleV2 cores that {@link cashModuleV2} replaced.
     *
     * A redeploy cannot move a Safe: the old core stays enabled on every Safe that consented to
     * it, and the backend no longer reads it — so a Safe left there declines every card payment
     * with `SAFE_NOT_REGISTERED` while the old lens still reports it as set up. Every write that
     * puts a Safe on v2 disables whichever of these it still has enabled, in the same batch.
     */
    retiredCashModulesV2: readonly Address[];
    /**
     * SolidSpendLens — the cohort-aware read serving BOTH module generations from one call.
     *
     * Distinct from {@link cashLens}, which only knows v1. This one reports which module owns a
     * given Safe, which is what lets the app ask "what can this Safe spend?" without first knowing
     * which generation the cardholder is on.
     */
    spendLensV2: Address;
    fastWithdrawManager: Address;
    stargateOftUSDC: Address;
    aaveV3Pool: Address;
    aaveAlgebraAdapter: Address;
    aSoUSD: Address;
    soFuseBoringQueue: Address;
    soEthVault: Address;
    soEthTeller: Address;
    soEthAccountant: Address;
  };
  /**
   * Base vaults. soUSD deposited on Base keeps its shares on Base, where the card spends them and
   * lends against them; withdrawals are requested on the Base queue once
   * {@link EXPO_PUBLIC_SOUSD_BASE_WITHDRAWALS} is on. soETH has a Base vault too: ETH and WETH
   * deposited on Base, and Ethereum deposits, mint their shares here.
   */
  base: {
    vault: Address;
    teller: Address;
    accountant: Address;
    boringQueue: Address;
    usdc: Address;
    /** Canonical Base WETH: the soETH vault's base asset and what a Base soETH withdrawal pays. */
    weth: Address;
    /**
     * soETH on Base: share token, LayerZero teller (public `deposit` takes ETH and WETH, shares
     * mint to the caller), accountant and withdraw queue. Zero in a build without a Base soETH
     * deployment, which keeps every Base soETH path off.
     */
    soEthVault: Address;
    soEthTeller: Address;
    soEthAccountant: Address;
    soEthBoringQueue: Address;
    /** soEURC BoringVault — also the share token, and the spender a EURC deposit approves. */
    soEurcVault: Address;
    /** Plain TellerWithMultiAssetSupport: `deposit` is public, no LayerZero, no native deposits. */
    soEurcTeller: Address;
    soEurcAccountant: Address;
    soEurcBoringQueue: Address;
    /**
     * FUSE on Base: the ERC-20 (18 decimals, never native) bridged from Fuse over Fuse's
     * LayerZero token bridge. The Base soFUSE vault's base asset, what a Base soFUSE deposit
     * takes and what a Base soFUSE withdrawal pays.
     */
    fuse: Address;
    /**
     * soFUSE on Base: share token, LayerZero teller (peered with the Fuse soFUSE teller, public
     * `deposit` takes Base FUSE and mints to the caller), accountant and withdraw queue. Zero in a
     * build without a Base soFUSE deployment, which keeps every Base soFUSE path off (see
     * `isSoFuseBaseConfigured`).
     */
    soFuseVault: Address;
    soFuseTeller: Address;
    soFuseAccountant: Address;
    soFuseBoringQueue: Address;
  };
};

/** Stand-in for a contract this build has no address for. Never a valid call target. */
const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000' as const;

/** Canonical production share tokens, also recognizable in development wallet previews. */
export const PRODUCTION_VAULT_ADDRESSES = {
  ethereum: {
    vault: '0x6E575AE5e1A12e910641183F555Fad62eD1481F2',
    soEthVault: '0xf9039d4f49686F34936b6937D13bBbe413f910c4',
  },
  fuse: {
    vault: '0x75333830E7014e909535389a6E5b0C02aA62ca27',
    fuseVault: '0xb33c8F0b0816fd147FCF896C594a3ef408845e2C',
    soEthVault: '0xEf1c1fFbEabDF358E61D3F5F14777e9c1bC8D1c7',
  },
  base: {
    vault: '0x3c0c8f95D7f4265B2dc5575eBc37a6945c7a7A31',
    soEurcVault: '0x4f4B212aF8B5020399dde325e1Bc5B33b53DB70B',
    soEthVault: '0x9b0e0EFA48C00eBEeA845AeA197F0bB71529D235',
    soFuseVault: '0x3fcd0406ea6996d7218aA1301313Cc16E4747835',
  },
} as const;

export const ADDRESSES: Addresses = {
  ethereum: {
    teller: isProduction
      ? '0x43F2face25Bb22d296B9Ab643Dac7755D89632E5'
      : '0xf2bFC2C7c36560279b97F553a2480B59965e9eC0',
    weth: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
    usdc: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
    usdt: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
    usds: '0xdC035D45d973E3EC169d2276DDab16f1e407384F',
    nativeFeeToken: '0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE',
    vault: isProduction
      ? PRODUCTION_VAULT_ADDRESSES.ethereum.vault
      : '0x3e2cD0AeF639CD72Aff864b85acD5c07E2c5e3FA',
    paymasterAddress: '0x6666666666667849c56f2850848ce1c4da65c68b',
    bridgePaymasterAddress: '0xcE0c6c2a6C99dF88bd127e732EC3bb3E0cB4a507',
    boringQueue: isProduction
      ? '0x5514A3360B460675dB9c9414c3CAd357098FA964'
      : '0x5090eee1a6e568c46178861fddd31e2c33f4d5a4',
    accountant: isProduction
      ? '0x10f3996904F1fA09Db48e5d46AAdD6D9fd516eFe'
      : '0xC594ea2B28F5766eB66D101E0F59A958Feb9C0c5',
    soEthVault: isProduction
      ? PRODUCTION_VAULT_ADDRESSES.ethereum.soEthVault
      : '0x1e0d158ce986abb26b35da11f876268c60d7c9df',
    soEthTeller: isProduction
      ? '0x4149c11b479B26080428Dc5e688F4D27253C4783'
      : '0x70884eC5e887A5E4fBc868C3BB4A845072b40118',
    soEthAccountant: isProduction
      ? '0x803ed5a218a7704fC8697d36079F70df974Abb11'
      : '0xA36b0Dd2C01459A602ff85F914B7727B34bC25e6',
    soEthBoringQueue: isProduction
      ? '0xcfd7a4236ed557e9c2c03ce3256f091a0b60de28' // TODO: replace with production soETH BoringQueue address
      : '0x0000000000000000000000000000000000000000', // TODO: replace with staging soETH BoringQueue address
  },
  fuse: {
    vault: isProduction
      ? PRODUCTION_VAULT_ADDRESSES.fuse.vault
      : '0x740636B7e6E6F6a4FD80A8781CfD3AA993821C1D',
    teller: isProduction
      ? '0x220d4667AA06E0Aa39f62c601690848f2e48BC15'
      : '0xcBA3D8DC1DdE5fbD4c04cBbD5624Dc79D300963d',
    fuseVault: isProduction
      ? PRODUCTION_VAULT_ADDRESSES.fuse.fuseVault
      : '0xDA737B0C12a08D85C973F10f25459F07F2BB2882',
    fuseTeller: isProduction
      ? '0x4Aa13c96d45FDF14731acEF8F6a2DBf17D6BD53c'
      : '0x1f8D6492F324916465B1E216a3061B69aa631C94',
    fuseAccountant: isProduction
      ? '0xb29B5F760d38587f7F4C896C458B9EEB5CAd9C0C'
      : '0xc864e169a1d40b957170E6c848BbcE49f28b361B',
    nativeFeeToken: '0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE',
    bridgePaymasterAddress: '0x8D5333d3d9683D4D67F329027F0f5d4057f3306b',
    merklDistributor: '0x3Ef3D8bA38EBe18DB133cEc108f4D14CE00Dd9Ae',
    cardDepositManager: '0x22BBc13D022735f2586d4eb04a93f0F4E0173E50',
    // Deployed 2026-08-21. Non-upgradeable by design: a new module cannot be swapped
    // in for a user, it has to be enabled by their own Safe owner signature. Changing
    // this address therefore means every registered Safe must re-consent.
    cashModule: '0x31F7f64769C6B2D4d3edd053421a0465FB371061',
    cashLens: '0x2036512E45BF7c61814050fF9B1b5403353854a6',
    // NOT DEPLOYED YET. Both are the zero address until the v2 deployment lands, and
    // `isCardSpendV2Configured` is what stops the app offering a mode it cannot execute. The env
    // overrides exist so a QA build can point at a testnet deployment without waiting for mainnet.
    cashModuleV2: (process.env.EXPO_PUBLIC_CASH_MODULE_V2_ADDRESS ?? ZERO_ADDRESS) as Address,
    retiredCashModulesV2: parseRetiredCashModulesV2(
      process.env.EXPO_PUBLIC_RETIRED_CASH_MODULE_V2_ADDRESSES,
      process.env.EXPO_PUBLIC_CASH_MODULE_V2_ADDRESS,
    ),
    spendLensV2: (process.env.EXPO_PUBLIC_SPEND_LENS_V2_ADDRESS ?? ZERO_ADDRESS) as Address,
    fastWithdrawManager: '0x0bA17eab7B6B2353eA4731c37A2cBA2a5AA4Ea1b',
    stargateOftUSDC: '0xAF54BE5B6eEc24d6BFACf1cce4eaF680A8239398',
    aaveV3Pool: '0xe3eda4b12ae4ACC031E4CF9Eae08ACe6250CED3E',
    aaveAlgebraAdapter: '0x9888085600B3A5712caBF68De3847376DFB95d3e',
    aSoUSD: '0xeb1017EFa183397F90C6D0d8a890a0cb7fC81632',
    soFuseBoringQueue: isProduction
      ? '0x8a6612ff8bA43C4c8A1e7DD5c0eE2d7CBEDF0E66'
      : '0x5FD429278E39342920CD6629574f9E0c4766c675',
    soEthVault: isProduction
      ? PRODUCTION_VAULT_ADDRESSES.fuse.soEthVault
      : '0xF88Ce04C3ef43F3501fA99eE06a5473f5ef33BED',
    soEthTeller: isProduction
      ? '0xEaacf4534cCC05CAd929830fAF611d872b291d41'
      : '0x39D0F3EdCD14A9995393Bfee990F6719469874B6',
    soEthAccountant: isProduction
      ? '0x4BD5873720072b4AC7956898dbCBc543b2fD3749'
      : '0x7EFD6391537518dC2A8260ff535439704AD6a111',
  },
  // QA has no soUSD or soETH teller, accountant or queue on Base yet; a QA build points
  // at one through the env overrides, and stays off Base without them.
  base: {
    usdc: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
    weth: '0x4200000000000000000000000000000000000006',
    vault: isProduction
      ? PRODUCTION_VAULT_ADDRESSES.base.vault
      : ((process.env.EXPO_PUBLIC_BASE_SOUSD_VAULT_ADDRESS ?? ZERO_ADDRESS) as Address),
    teller: isProduction
      ? '0xf84cAB7b080fDE4C19C303bd7A1A60beEbe11c13'
      : ((process.env.EXPO_PUBLIC_BASE_SOUSD_TELLER_ADDRESS ?? ZERO_ADDRESS) as Address),
    accountant: isProduction
      ? '0x88a2cB28C1219388dE9f0647067C3Fa97EAe38d1'
      : ((process.env.EXPO_PUBLIC_BASE_SOUSD_ACCOUNTANT_ADDRESS ?? ZERO_ADDRESS) as Address),
    boringQueue: isProduction
      ? '0x204bdC7cc220A743D3b4aC88B2017ccc6b2c21e2'
      : ((process.env.EXPO_PUBLIC_BASE_SOUSD_QUEUE_ADDRESS ?? ZERO_ADDRESS) as Address),
    soEthVault: isProduction
      ? PRODUCTION_VAULT_ADDRESSES.base.soEthVault
      : ((process.env.EXPO_PUBLIC_BASE_SOETH_VAULT_ADDRESS ?? ZERO_ADDRESS) as Address),
    soEthTeller: isProduction
      ? '0xd41Eb8Bd56A6366c2C17662D6c9DE44b9D522E83'
      : ((process.env.EXPO_PUBLIC_BASE_SOETH_TELLER_ADDRESS ?? ZERO_ADDRESS) as Address),
    soEthAccountant: isProduction
      ? '0x7F67a32fFBbd83bA7FcE88b72Feb80d752c4C032'
      : ((process.env.EXPO_PUBLIC_BASE_SOETH_ACCOUNTANT_ADDRESS ?? ZERO_ADDRESS) as Address),
    soEthBoringQueue: isProduction
      ? '0xfa7CA93485fb2A8Fa9C505E0Af21EBA4823D9D99'
      : ((process.env.EXPO_PUBLIC_BASE_SOETH_QUEUE_ADDRESS ?? ZERO_ADDRESS) as Address),
    // soEURC (on-chain "Solid EUR", symbol soEUR). QA and production each have their
    // own deployment; which builds can see the vault is decided by `isDevFeatureEnabled`
    // in constants/vaults.ts.
    soEurcVault: isProduction
      ? PRODUCTION_VAULT_ADDRESSES.base.soEurcVault
      : '0xd094c7012357096b7DE164dc471630273A6fDa8C',
    soEurcTeller: isProduction
      ? '0x47B18fB56882bb44B747423B732785A3896Ef112'
      : '0x06cCD4774D3649Fdd76C78dac306705DA53De0c9',
    soEurcAccountant: isProduction
      ? '0xdCf7A01E32Bff2a15b5b42197f75fBA7e1f8bE35'
      : '0x955B7c02754C74e76b2A25A6f50D2C639265CC9D',
    soEurcBoringQueue: isProduction
      ? '0x2bb79C2f37Ec9A4d907832Bf0607dCAE0651d147'
      : '0x60fCf867453aE1D2C3F8F400E44A0d5F9698B693',
    fuse: '0x01facC69EC7360640AA5898E852326752801674A',
    // soFUSE on Base is production only (deployed 2026-12-15, start block 70834948). A QA build is
    // off unless the env overrides name a deployment.
    soFuseVault: isProduction
      ? PRODUCTION_VAULT_ADDRESSES.base.soFuseVault
      : ((process.env.EXPO_PUBLIC_BASE_SOFUSE_VAULT_ADDRESS || ZERO_ADDRESS) as Address),
    soFuseTeller: isProduction
      ? '0x8DF1F39cf82525969689c5da0Ea8E9CB36e93238'
      : ((process.env.EXPO_PUBLIC_BASE_SOFUSE_TELLER_ADDRESS || ZERO_ADDRESS) as Address),
    soFuseAccountant: isProduction
      ? '0x67C1c935B456bFE21A0412D81C84182c94e93b26'
      : ((process.env.EXPO_PUBLIC_BASE_SOFUSE_ACCOUNTANT_ADDRESS || ZERO_ADDRESS) as Address),
    soFuseBoringQueue: isProduction
      ? '0x379831B28995f0AfbCD336Aaa1aCf7Af0ABc1e5d'
      : ((process.env.EXPO_PUBLIC_BASE_SOFUSE_QUEUE_ADDRESS || ZERO_ADDRESS) as Address),
  },
};

/**
 * Whether this build has a Base soFUSE deployment: share, teller, accountant and queue all set.
 * Without one, soFUSE is read, deposited and withdrawn on Fuse only.
 */
export const isSoFuseBaseConfigured =
  ADDRESSES.base.soFuseVault !== ZERO_ADDRESS &&
  ADDRESSES.base.soFuseTeller !== ZERO_ADDRESS &&
  ADDRESSES.base.soFuseAccountant !== ZERO_ADDRESS &&
  ADDRESSES.base.soFuseBoringQueue !== ZERO_ADDRESS;

export const USER = {
  storageKey: 'flash_user',
  passkeyStorageKey: 'flash_passkey_list',
  pimlicoUrl: (chainId: number = mainnet.id) =>
    `https://api.pimlico.io/v2/${chainId}/rpc?apikey=${EXPO_PUBLIC_PIMLICO_API_KEY}`,
  depositStorageKey: 'flash_deposit',
  sendStorageKey: 'flash_send',
  withdrawStorageKey: 'flash_withdraw',
  unstakeStorageKey: 'flash_unstake',
  stakeStorageKey: 'flash_stake',
  depositFromSafeAccountStorageKey: 'flash_deposit_from_safe_account',
  referralStorageKey: 'flash_referral',
  attributionStorageKey: 'flash_attribution',
  activityStorageKey: 'flash_activity',
  lifiSwapsStorageKey: 'flash_lifi_swaps',
  balanceStorageKey: 'flash_balance',
  poolsStorageKey: 'pools-storage',
  swapTokensStorageKey: 'swap-tokens',
  tokensStorageKey: 'tokens-storage',
  pointsStorageKey: 'points-storage',
  coinStorageKey: 'coin-storage',
  savingStorageKey: 'saving-storage',
  rewardsStorageKey: 'rewards-storage',
};
