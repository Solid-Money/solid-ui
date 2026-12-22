import * as Keychain from 'react-native-keychain';

import type { GiftSecretKind } from './secretStorage';

export type { GiftSecretKind } from './secretStorage';

const serviceOf = (kind: GiftSecretKind, key: string) =>
  `xyz.solid.gift.${kind}.${key.toLowerCase()}`;

/**
 * Where a gift link's secret is kept, by the gift's public key: the Keychain on
 * iOS and the Keystore on Android, for this device only (left out of iCloud
 * and device backups).
 */
export const saveGiftSecret = async (kind: GiftSecretKind, key: string, secret: string) => {
  await Keychain.setGenericPassword('gift', secret, {
    service: serviceOf(kind, key),
    accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
};

export const readGiftSecret = async (kind: GiftSecretKind, key: string): Promise<string | null> => {
  const stored = await Keychain.getGenericPassword({ service: serviceOf(kind, key) });
  return stored ? stored.password : null;
};

export const deleteGiftSecret = async (kind: GiftSecretKind, key: string) => {
  await Keychain.resetGenericPassword({ service: serviceOf(kind, key) });
};
