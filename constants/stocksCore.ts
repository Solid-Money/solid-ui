import { Address } from 'viem';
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

/**
 * `SolidSpendLensV3` on Base, which reads a Safe on either core. The fallback for the address the
 * backend serves (`CardSpendDeployment.spendLensV3Address`), which wins.
 */
export const STOCKS_CORE_LENS_ADDRESS = envAddress(
  process.env.EXPO_PUBLIC_BASE_SPEND_LENS_V3_ADDRESS,
);

/**
 * The v3 core and lens deployed on Base mainnet (Dec 2026), for READING only: which core a Safe is
 * on, and what it owes or has escrowed there. A Safe that moved is v3's whatever this build's env
 * says, so those reads cannot wait on the env, and asking a core about a Safe it does not know
 * returns nothing. Never a reason to offer the move: that stays on {@link isStocksCoreConfigured}.
 */
export const BASE_V3_DEPLOYED = {
  module: '0x29F22817537f45244fB78ac48aC50d20E21C2Df6',
  lens: '0x7aff16398f0d21a1D6A8E36c16812a672cC83502',
} as const satisfies Record<string, Address>;

export const isStocksCoreConfigured = (): boolean => STOCKS_CORE_MODULE_ADDRESS !== undefined;

/**
 * The version of the Stocks terms the risks screen shows. Bump it with any change to the
 * terms text, so a Safe that accepted an older version is asked again.
 */
export const STOCKS_TERMS_VERSION = 'solid-stocks-terms-2026-11-30';
