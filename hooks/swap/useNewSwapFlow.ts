import { useFeatureAccess } from '@/hooks/useFeatureAccess';
import { isDevFeatureEnabled } from '@/lib/config';

/**
 * Whether this user gets the redesigned swap: one form for every network,
 * asset-first pickers, a review sheet and a done screen, and the only form that
 * moves a yield share between Fuse and Base over its vault's teller instead of
 * LI.FI.
 *
 * The backend opened it to every user (feature-access `swap`, RolloutFeature.SWAP,
 * Nov 2026), so it is on unless the server answers that this user doesn't have
 * it: on while the feature-access request is out, and on if it fails. It used
 * to be off until the answer came, and the swap modal settles its form when it
 * opens, so opening the swap before the answer (a fresh page load) kept users
 * on the old LI.FI-only form for the whole swap. Everyone on qa and preview
 * builds gets it regardless.
 */
export function useNewSwapFlow(): boolean {
  const { hasFeature, ready, isError } = useFeatureAccess('swap');
  if (isDevFeatureEnabled) return true;
  return !ready || isError || hasFeature;
}
