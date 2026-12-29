import { type Href } from 'expo-router';

import { path } from '@/constants/path';

import type { AiKeyOverview } from '@/lib/api/ai-key';

/**
 * The register page of `/ai-api-3`, once there is one: a guest who presses Top
 * up is sent there first. Null: Top up goes straight to the amounts, and the
 * email comes from Stripe.
 *
 * To plug the page in, set its path. It is opened with `?next=<path>` and must
 * end with `router.replace(next)`, which opens the amounts. Accounts must by
 * then give the key's `/guest/overview` an email: that is what registered means
 * here.
 */
export const AI_KEY_REGISTER_PATH: string | null = null;

/** Where Top up leads for this key; null to open the amounts right away. */
export const aiKeyRegisterHref = (
  overview: Pick<AiKeyOverview, 'email'>,
  registerPath: string | null = AI_KEY_REGISTER_PATH,
): Href | null => {
  if (!registerPath || overview.email) return null;
  const next = `${String(path.AI_KEY_DASHBOARD)}?topUp=1`;
  return `${registerPath}?next=${encodeURIComponent(next)}` as Href;
};
