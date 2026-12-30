import { type Href } from 'expo-router';

import { path } from '@/constants/path';

import type { AiKeyOverview } from '@/lib/api/ai-key';

/** Where registering ends: the workspace, with the amounts open. */
export const AI_KEY_TOP_UP = `${String(path.AI_KEY_DASHBOARD)}?topUp=1` as Href;

/**
 * Where Top up leads for this key: the register page of `/ai-api-3`, or null to
 * open the amounts right away. A key is registered once a Solid account has it.
 * One paid for before that was asked has its email from Stripe, and is let be.
 *
 * Only a plain no counts: Accounts from before it could save a key says nothing.
 */
export const aiKeyRegisterHref = ({
  saved,
  email,
}: Pick<AiKeyOverview, 'saved' | 'email'>): Href | null =>
  saved === false && !email ? path.AI_KEY_ACCOUNT : null;
