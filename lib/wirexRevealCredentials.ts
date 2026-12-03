import { WIREX_ACTION_TOKEN_TTL_MS } from '@/lib/utils/wirexCardReveal';

import type { WirexSdkRevealGrant } from '@/lib/wirexRevealSdk.types';
import type {
  WirexActionScope,
  WirexCredentialProvider,
  WirexRevealConfig,
} from '@wirexapp/mobile-sdk';

/**
 * The credentials Wirex's native reveal SDK asks for, and its one-time setup.
 *
 * The SDK is configured once per process with a single credential provider,
 * and asks that provider for tokens when it needs them. The provider answers
 * from the reveal in progress — the grant minted when the user confirmed — so
 * the passkey prompt is spent once, before the SDK starts, and the SDK never
 * raises a second one for the same reveal (Wirex's "sign once" pattern).
 *
 * Type-only imports of the SDK: this module is loaded by the native reveal and
 * by tests, and the package's root import touches native modules.
 * @see https://docs.wirexapp.com/docs/retail-pci-sdk-react-native-reveal#sign-once
 */

let activeGrant: WirexSdkRevealGrant | null = null;

/** Make `grant` the reveal the provider answers for. */
export const offerWirexRevealGrant = (grant: WirexSdkRevealGrant): void => {
  activeGrant = grant;
};

/**
 * Stop answering for `grant` — when its view closes. A later grant that has
 * already replaced it is left alone.
 */
export const revokeWirexRevealGrant = (grant: WirexSdkRevealGrant): void => {
  if (activeGrant === grant) activeGrant = null;
};

/**
 * What the SDK reads as the user saying no: it abandons the reveal and reports
 * no error. `WirexDeclined` itself would need the package's root import.
 */
const declined = (): Error => Object.assign(new Error('declined'), { code: 'declined' });

export const wirexRevealCredentials: WirexCredentialProvider = {
  getAccessToken: async () => {
    if (!activeGrant) throw new Error('No Wirex card reveal in progress');
    return activeGrant.getAccessToken();
  },
  // Both scopes take the same `GetCardDetails` token, and it covers every
  // endpoint of one reveal, so the token minted at confirmation answers each
  // ask while it lasts. Past that the SDK is told the user declined: it must
  // never raise a passkey prompt the user did not start.
  getActionToken: async (_scope: WirexActionScope) => {
    const grant = activeGrant;
    if (!grant || Date.now() - grant.mintedAtMs >= WIREX_ACTION_TOKEN_TTL_MS) throw declined();
    return grant.actionToken;
  },
  // Exactly one identity: the API answers 400 to both.
  get userEmail() {
    return undefined;
  },
  get userWallet() {
    return activeGrant?.session.walletAddress;
  },
};

/** The part of `WirexReveal` the setup drives. */
export interface WirexRevealConfigurable {
  configure(config: WirexRevealConfig): Promise<void>;
  setIdentity(userEmail?: string, userWallet?: string): void;
}

let configured: { key: string; promise: Promise<void> } | undefined;
let configuredWallet: string | undefined;

/**
 * Configure the SDK for `grant` once per process, and offer it the grant.
 *
 * Configured again only if the environment or chain changes. The identity
 * header is read at configure time and held natively, so a different wallet —
 * another account on this device — is pushed with `setIdentity` instead.
 */
export const prepareWirexReveal = async (
  reveal: WirexRevealConfigurable,
  grant: WirexSdkRevealGrant,
  logging: WirexRevealConfig['logging'] = 'warn',
): Promise<void> => {
  offerWirexRevealGrant(grant);
  const { sdk, chainId, walletAddress } = grant.session;
  const key = `${sdk.testMode}:${chainId}`;

  if (configured?.key !== key) {
    const promise = reveal
      .configure({ testMode: sdk.testMode, chainId, credentials: wirexRevealCredentials, logging })
      .catch((error: unknown) => {
        // A later reveal tries again.
        if (configured?.promise === promise) configured = undefined;
        throw error;
      });
    configured = { key, promise };
    configuredWallet = walletAddress;
  }
  await configured.promise;

  if (configuredWallet !== walletAddress) {
    reveal.setIdentity(undefined, walletAddress);
    configuredWallet = walletAddress;
  }
};

/** Test seam: forget the process-wide setup. */
export const resetWirexRevealSetupForTests = (): void => {
  activeGrant = null;
  configured = undefined;
  configuredWallet = undefined;
};
