import type { WirexCardRevealSdkConfig } from '@/lib/types';

/**
 * Web: Wirex's reveal frames load only with a client id, and only on origins
 * Wirex registered against it. Without one (QA today) the reveal stays on the
 * direct read.
 */
export const canRevealWithWirexSdk = (sdk: WirexCardRevealSdkConfig): boolean =>
  Boolean(sdk.clientId);
