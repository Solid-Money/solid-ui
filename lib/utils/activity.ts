import { ActivityEvent } from '@/lib/types';

const ACTIVITY_SYMBOLS = new Map([
  ['cbbtc', 'cbBTC'],
  ['sobtc', 'soBTC'],
  ['sofuse', 'soFUSE'],
  ['sousd', 'soUSD'],
  ['usdc.e', 'USDC.e'],
]);

export function formatActivitySymbol(symbol?: string): string {
  const ticker = symbol?.trim() ?? '';
  return ACTIVITY_SYMBOLS.get(ticker.toLowerCase()) ?? ticker;
}

/**
 * Safely filters activities to return only visible/valid ones.
 * Filters out:
 * - Deleted activities
 * - Invalid/malformed activities
 * - Activities missing required fields
 *
 * Sorts by createdAt descending (newest first)
 *
 * @param activities - Array of activity events to filter
 * @returns Filtered and sorted array of valid activity events
 */
export function getVisibleActivities(activities: ActivityEvent[]): ActivityEvent[] {
  if (!Array.isArray(activities)) {
    return [];
  }

  return activities
    .filter(activity => {
      // Guard against undefined/null
      if (!activity || typeof activity !== 'object') {
        return false;
      }

      // Filter out deleted activities
      if (activity.deleted) {
        return false;
      }

      // Ensure required fields exist
      if (!activity.clientTxId || !activity.type || !activity.status) {
        return false;
      }

      return true;
    })
    .sort((a, b) => {
      // Sort by timestamp descending (newest first)
      // Guard against invalid timestamps
      const timestampA = a.timestamp ? new Date(a.timestamp).getTime() : 0;
      const timestampB = b.timestamp ? new Date(b.timestamp).getTime() : 0;

      // Handle NaN cases (invalid date strings)
      const dateA = isNaN(timestampA) ? 0 : timestampA;
      const dateB = isNaN(timestampB) ? 0 : timestampB;

      return dateB - dateA;
    });
}

/**
 * Convert activities from a Record<string, ActivityEvent[]> to a flat array
 * and filter for visibility.
 *
 * @param eventsRecord - Record mapping userId to their activity events
 * @param userId - Optional userId to filter events for a specific user
 * @returns Filtered and sorted array of valid activity events
 */
export function getVisibleActivitiesFromRecord(
  eventsRecord: Record<string, ActivityEvent[]>,
  userId?: string,
): ActivityEvent[] {
  if (!eventsRecord || typeof eventsRecord !== 'object') {
    return [];
  }

  if (userId) {
    const userEvents = eventsRecord[userId] || [];
    return getVisibleActivities(userEvents);
  }

  // If no userId specified, get all events from all users
  const allEvents = Object.values(eventsRecord).flat();
  return getVisibleActivities(allEvents);
}

/**
 * When a row happened, as the wide activity list shows it on desktop:
 * "Mar 4, 2026 at 9:41 AM".
 *
 * Takes seconds, the unit both an activity's `timestamp` and a card
 * transaction's derived one are in, so wallet and card rows in the same list
 * cannot end up reading their dates differently.
 */
export function formatActivityTimestamp(timestampSeconds: number | string): string | null {
  const seconds = Number(timestampSeconds);
  if (!seconds || Number.isNaN(seconds)) return null;

  try {
    const date = new Date(seconds * 1000);
    // Date and time formatted apart and joined here. Formatting them together and swapping a comma
    // for " at" depended on where the platform's ICU put its commas: current ones write
    // "Nov 27, 2026, 9:41 PM", so the first comma went and rows read "Nov 27 at 2026, 9:41 PM".
    const day = new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(date);
    const time = new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(date);
    return `${day} at ${time}`;
  } catch {
    return null;
  }
}
