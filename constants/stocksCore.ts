import { Address, keccak256, toBytes } from 'viem';
import { base } from 'viem/chains';

/**
 * The Base cash core that can hold stocks (v3), and the terms a user accepts to move onto it.
 *
 * v2 on Base is capped at 24 tokens and sealed, so stocks (the plain stock tokens and the
 * Stock Yield shares) only go on v3. A cardholder moves from v2 to v3 when they turn Stocks
 * on, in one passkey batch; everyone else stays on v2.
 *
 * The address comes from env like the other spend-module addresses (see
 * `spendModuleDeployments.ts`), written out statically so Expo inlines it. Unset means v3 is not
 * deployed for this build: the Turn on Stocks flow stays off and stocks open as they do today.
 */
const envAddress = (value: string | undefined): Address | undefined => {
  const trimmed = value?.trim();
  if (!trimmed || /^0x0{40}$/i.test(trimmed)) return undefined;
  return trimmed as Address;
};

export const STOCKS_CORE_CHAIN = base;

/** `SolidCashModuleV3` on Base. */
export const STOCKS_CORE_MODULE_ADDRESS = envAddress(
  process.env.EXPO_PUBLIC_BASE_CASH_MODULE_V3_ADDRESS,
);

export const isStocksCoreConfigured = (): boolean => STOCKS_CORE_MODULE_ADDRESS !== undefined;

/**
 * The version of the Stocks terms the risks screen shows. Bump it with any change to the
 * terms text: the hash goes on-chain in `acceptTerms`, so the record names what was agreed to.
 */
export const STOCKS_TERMS_VERSION = 'solid-stocks-terms-2026-11-30';

export const STOCKS_TERMS_HASH = keccak256(toBytes(STOCKS_TERMS_VERSION));
