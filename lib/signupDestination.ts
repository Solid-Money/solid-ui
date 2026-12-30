import { Platform } from 'react-native';

import { path } from '@/constants/path';
import { useUserStore } from '@/store/useUserStore';

/**
 * Where a sign-up that has just finished goes next.
 *
 * Storing the new account changes the passkeys `TurnkeyProvider` is keyed on,
 * so the whole app remounts while `/signup/creating` is still the page. The
 * screen then finds an account that already exists and has to leave to the same
 * place the sign-up was going, although nothing the first mount held is left.
 * It used to read `redirectFrom` again, which was already spent, and went home
 * instead. So the answer is kept here, outside React, for that one move.
 */
let finished: { to: string; usedAt?: number } | null = null;

/** How long the remounted screen may still ask. A later visit goes home. */
const REMOUNT_WINDOW_MS = 5_000;

/** Whether the move is still on: what is kept must not outlive it. */
const isMoving = (now: number): boolean =>
  !!finished && (finished.usedAt === undefined || now - finished.usedAt < REMOUNT_WINDOW_MS);

function takeRedirectFrom(): string | null {
  const { redirectFrom, setRedirectFrom } = useUserStore.getState();
  if (redirectFrom) setRedirectFrom(null);
  return redirectFrom;
}

/** Call before the account is stored: storing it is what starts the move. */
export function finishSignup(): void {
  finished = {
    to: takeRedirectFrom() ?? String(Platform.OS === 'web' ? path.HOME : path.NOTIFICATIONS),
  };
}

/**
 * Where `/signup/creating` sends someone who has an account. The same answer
 * however many times it is asked during the move, then home: coming back to the
 * screen later must not replay the notification step.
 */
export function signupDestination(now = Date.now()): string {
  if (finished && isMoving(now)) {
    finished.usedAt ??= now;
    return finished.to;
  }
  finished = null;
  return takeRedirectFrom() ?? String(path.HOME);
}

/** Whether a sign-up is on its way to `to`, for a screen drawn during the move. */
export const isSignupGoingTo = (to: string, now = Date.now()): boolean =>
  isMoving(now) && finished?.to === to;
