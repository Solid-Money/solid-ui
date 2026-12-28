import mmkvStorage from '@/lib/mmvkStorage';

/** `sent`: links this device made. `received`: a gift opened here and not yet collected. */
export type GiftSecretKind = 'sent' | 'received';

const storage = () => mmkvStorage('gift-secrets');
const nameOf = (kind: GiftSecretKind, key: string) => `${kind}:${key.toLowerCase()}`;

/**
 * Where a gift link's secret is kept, by the gift's public key. On the web that
 * is this browser's storage; phones use the system keychain
 * (`secretStorage.native.ts`). It never leaves the device.
 */
export const saveGiftSecret = async (kind: GiftSecretKind, key: string, secret: string) => {
  storage().setItem(nameOf(kind, key), secret);
};

export const readGiftSecret = async (kind: GiftSecretKind, key: string): Promise<string | null> =>
  storage().getItem(nameOf(kind, key));

export const deleteGiftSecret = async (kind: GiftSecretKind, key: string) => {
  storage().removeItem(nameOf(kind, key));
};
