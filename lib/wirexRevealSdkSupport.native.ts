import { loadWirexMobileSdk } from '@/lib/wirexMobileWallet';

import type { WirexCardRevealSdkConfig } from '@/lib/types';

/**
 * iOS / Android: Wirex's native reveal rows need the SDK's native modules,
 * which ship in app binaries from 2.1.0. An older binary reached by an update
 * keeps the direct read rather than failing the reveal.
 */
export const canRevealWithWirexSdk = (_sdk: WirexCardRevealSdkConfig): boolean =>
  loadWirexMobileSdk() !== null;
