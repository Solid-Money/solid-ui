import { fetchDeletedActivityIds } from '@/lib/api';
import { withRefreshToken } from '@/lib/utils';
import { useActivityStore } from '@/store/useActivityStore';

/** Pages read per call; the rest is picked up on the next refresh. */
const MAX_PAGES = 10;

/**
 * Drop rows the backend hid while the app was not listening.
 *
 * The stored feed only ever merges rows in, and a hide is announced live only
 * to an open app. A poisoned row the backend swept (on a schedule or from the
 * dashboard) while the app was closed would otherwise stay on the device for
 * good, still offering the scammer's address. This asks for the ids hidden
 * since the last read and flags them deleted, which the feed already skips.
 *
 * Never throws: it is a clean-up on top of a refresh, and an older backend
 * without the endpoint answers 404.
 */
export async function syncDeletedActivity(
  userId: string,
  isSelected: () => boolean = () => true,
): Promise<void> {
  try {
    for (let page = 0; page < MAX_PAGES; page++) {
      const after = useActivityStore.getState().deletedSyncedUntil?.[userId];
      const result = await withRefreshToken(() => fetchDeletedActivityIds(after));
      if (!result || !isSelected()) return;

      // `fetchDeletedActivityIds` only returns a page it could read, so the cursor below never
      // moves past hides that were not applied. The store also keeps the ids it does not hold
      // yet, for a copy fetched before the hide that lands after this.
      const store = useActivityStore.getState();
      if (result.clientTxIds.length) {
        // The page's server time: each of its hides happened by then.
        store.markManyDeleted(userId, result.clientTxIds, new Date(result.until));
      }
      const resumeAt = result.next || result.until;
      if (typeof resumeAt === 'string' && resumeAt) {
        store.setDeletedSyncedUntil(userId, resumeAt);
      }
      if (!result.hasMore) return;
    }
  } catch {
    // Retried on the next refresh, from the same point.
  }
}
