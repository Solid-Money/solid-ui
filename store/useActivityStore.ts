import { produce } from 'immer';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { USER } from '@/lib/config';
import mmkvStorage from '@/lib/mmvkStorage';
import { ActivityEvent, TransactionStatus } from '@/lib/types';
import { isPayoutAwaitingFunds } from '@/lib/utils/payoutAwaitingFunds';

// Maximum events stored per user in the Zustand store (and MMKV).
// Oldest events beyond this cap are evicted to prevent unbounded memory/disk growth.
// Eviction uses a buffer so we don't sort on every single upsert.
const MAX_EVENTS_PER_USER = 500;
const EVICTION_BUFFER = 50;

/**
 * Validates that an activity has all required fields with correct types.
 * Used to filter out corrupted data from storage hydration.
 */
function isValidActivity(activity: unknown): activity is ActivityEvent {
  if (!activity || typeof activity !== 'object') return false;

  const a = activity as Record<string, unknown>;
  return (
    typeof a.clientTxId === 'string' &&
    a.clientTxId.length > 0 &&
    typeof a.type === 'string' &&
    typeof a.status === 'string'
  );
}

/**
 * Status priority for downgrade protection.
 * SUCCESS is the highest priority — once a transaction succeeds, no other
 * status (including FAILED from a stale .catch() or backend race) can
 * overwrite it.  Other terminal states sit at priority 2 and are protected
 * from non-terminal (PENDING / PROCESSING) overwrites.
 */
const STATUS_PRIORITY: Record<string, number> = {
  [TransactionStatus.PENDING]: 0,
  [TransactionStatus.DETECTED]: 1,
  [TransactionStatus.PROCESSING]: 1,
  [TransactionStatus.FAILED]: 2,
  [TransactionStatus.REFUNDED]: 2,
  [TransactionStatus.TRANSFERRED_TO_SAFE]: 2,
  [TransactionStatus.CANCELLED]: 2,
  [TransactionStatus.EXPIRED]: 2,
  [TransactionStatus.SUCCESS]: 3,
};

function isStatusDowngrade(existingStatus: string, incomingStatus: string): boolean {
  return (STATUS_PRIORITY[incomingStatus] ?? 0) < (STATUS_PRIORITY[existingStatus] ?? 0);
}

/**
 * Whether an incoming status is stale and must not overwrite the stored one.
 *
 * A downgrade normally is. The exception is a row the backend has moved back
 * to in-progress because its payout is waiting on our payout wallet
 * (`metadata.payout.state === 'awaiting_funds'`): a Wirex bank deposit Wirex
 * already reported complete, before our EURC transfer to the user went out.
 * That is the backend correcting a premature "complete", not a stale write,
 * and refusing it would keep showing the deposit as done while the user has
 * not been paid.
 *
 * The same ordering holds the other way: once a row carries that correction,
 * a copy written before it — a delayed "complete" from before the payout
 * wallet ran short — must not move it, upgrade or not. The payout landing
 * comes as a newer copy and completes it then. A copy without a usable
 * `updatedAt` is not called older, as {@link keptFromNewerCopy} treats it,
 * so the status and the flag it keeps never disagree.
 */
function isStaleStatus(existing: ActivityEvent, incoming: ActivityEvent): boolean {
  if (isPayoutAwaitingFunds(existing.metadata) && isOlderCopy(existing, incoming)) return true;
  if (!isStatusDowngrade(existing.status, incoming.status)) return false;
  // The awaiting-funds correction, but only from a copy known to be at least
  // as new as the stored one: an older response landing after the payout's
  // "complete" must not put the row back to Pending.
  return !(isPayoutAwaitingFunds(incoming.metadata) && isKnownNotOlder(existing, incoming));
}

/**
 * Whether `incoming` can be trusted to be at least as new as `existing`, for
 * the one exception that lets a status go backwards.
 *
 * Stricter than {@link isOlderCopy}: with a valid `updatedAt` on the stored
 * copy, an incoming one must carry its own, or nothing orders the two and the
 * downgrade is refused. A stored copy without one (a row this device created
 * before the backend's first write) has nothing to order against, and the
 * correction is taken.
 */
function isKnownNotOlder(existing: ActivityEvent, incoming: ActivityEvent): boolean {
  const existingAt = Date.parse(existing.updatedAt ?? '');
  if (!Number.isFinite(existingAt)) return true;
  const incomingAt = Date.parse(incoming.updatedAt ?? '');
  return Number.isFinite(incomingAt) && incomingAt >= existingAt;
}

/** Whether `incoming` was written by the backend after `existing` was. */
function isNewerCopy(existing: ActivityEvent, incoming: ActivityEvent): boolean {
  const incomingAt = Date.parse(incoming.updatedAt ?? '');
  const existingAt = Date.parse(existing.updatedAt ?? '');
  return Number.isFinite(incomingAt) && (!Number.isFinite(existingAt) || incomingAt > existingAt);
}

/**
 * Whether `incoming` was written by the backend before `existing` was.
 *
 * Read from `updatedAt`, which every REST page and realtime event carries. A
 * copy without one is not called older: nothing then says it is.
 */
function isOlderCopy(existing: ActivityEvent, incoming: ActivityEvent): boolean {
  const incomingAt = Date.parse(incoming.updatedAt ?? '');
  const existingAt = Date.parse(existing.updatedAt ?? '');
  return Number.isFinite(incomingAt) && Number.isFinite(existingAt) && incomingAt < existingAt;
}

/**
 * What a merge keeps from the stored copy when the incoming one is older.
 *
 * An older copy can still be merged for a field it changes (a hash, say), but
 * it must not carry back its older `updatedAt` or `metadata`: with those, a
 * replay of the same stale copy would then look current and could put a
 * completed payout back to Pending.
 *
 * A copy without a usable `updatedAt` is not ordered either way and merges as
 * it always has, except that it never replaces a valid stored `updatedAt`:
 * the row would then have nothing to order later copies against, and a replay
 * of an awaiting-funds copy would pass as current.
 */
function keptFromNewerCopy(
  existing: ActivityEvent,
  incoming: ActivityEvent,
): Partial<Pick<ActivityEvent, 'updatedAt' | 'metadata'>> {
  if (isOlderCopy(existing, incoming)) {
    return { updatedAt: existing.updatedAt, metadata: existing.metadata };
  }
  if (isValidTime(existing.updatedAt) && !isValidTime(incoming.updatedAt)) {
    return { updatedAt: existing.updatedAt };
  }
  return {};
}

function isValidTime(value: string | undefined): boolean {
  return Number.isFinite(Date.parse(value ?? ''));
}

/** How long a hide read from the server is re-applied to late copies, and how many per user. */
const HIDDEN_IDS_TTL_MS = 24 * 60 * 60 * 1000;
const HIDDEN_IDS_MAX = 1000;

/**
 * The hide to re-apply to `event`, if any: the server time it was known by,
 * when the copy was written before then. A history response fetched before
 * the server hid a row can land after the sync read the hide; without this it
 * would put the row back, or add it if the store did not hold it yet. A copy
 * the server wrote at or after that time (a restore) is taken as it is, and so
 * is one without a usable `updatedAt`: as with {@link isOlderCopy}, nothing then
 * says it is older (REST pages always carry one).
 */
function staleHide(
  hidden: Record<string, string> | undefined,
  event: ActivityEvent,
): string | undefined {
  const hiddenAt = hidden?.[event.clientTxId];
  if (!hiddenAt) return undefined;
  const writtenAt = Date.parse(event.updatedAt ?? '');
  return Number.isFinite(writtenAt) && writtenAt < Date.parse(hiddenAt) ? hiddenAt : undefined;
}

/** `event` with the hide it predates re-applied. */
function withHide(hidden: Record<string, string> | undefined, event: ActivityEvent): ActivityEvent {
  const hiddenAt = staleHide(hidden, event);
  return hiddenAt ? { ...event, deleted: true, deletedAt: event.deletedAt ?? hiddenAt } : event;
}

/**
 * Whether the stored row stays shown or hidden as it is when `incoming` is an
 * older copy of it: an older copy never changes that. Without this, a row the
 * server restored after a hide would be hidden again by a delayed copy from
 * before the restore, since the hide re-applied to that copy still predates it.
 * When the stored row itself predates a recorded hide, the hide still applies.
 */
function keptVisibility(
  hidden: Record<string, string> | undefined,
  existing: ActivityEvent,
  incoming: ActivityEvent,
): Partial<Pick<ActivityEvent, 'deleted' | 'deletedAt'>> {
  if (!isOlderCopy(existing, incoming) || staleHide(hidden, existing)) return {};
  return { deleted: existing.deleted, deletedAt: existing.deletedAt };
}

interface ActivityState {
  events: Record<string, ActivityEvent[]>;
  setEvents: (userId: string, events: ActivityEvent[]) => void;
  upsertEvent: (userId: string, event: ActivityEvent) => void;
  bulkUpsertEvent: (userId: string, events: ActivityEvent[]) => void;
  removeEvents: () => void;
  markDeleted: (userId: string, clientTxId: string, deletedAt: Date) => void;
  /**
   * `markDeleted` for a batch, in one write, of rows the server hid by
   * `deletedAt` (server time). Ids the store does not hold yet are kept in
   * `hiddenIds`, so a copy written before the hide that lands later is hidden too.
   */
  markManyDeleted: (userId: string, clientTxIds: string[], deletedAt: Date) => void;
  removeActivity: (userId: string, clientTxId: string) => void;
  /**
   * Per user, where the next read of the server's hidden rows resumes: the
   * `next` the server last gave (an ISO time, possibly with the last row's
   * id). See `syncDeletedActivity`.
   */
  deletedSyncedUntil: Record<string, string>;
  setDeletedSyncedUntil: (userId: string, until: string) => void;
  /**
   * Per user, the rows `markManyDeleted` was told the server hid, by
   * clientTxId, with the server time the hide was known by: re-applied to a
   * copy written before it that lands later (see `staleHide`), including a row
   * the store did not hold yet. Kept for a day, at most 1000 per user.
   */
  hiddenIds: Record<string, Record<string, string>>;
}

// Helper to check if two events are the same.
// Only match by primary identifiers (clientTxId, userOpHash).
// Hash-based matching was removed because different activities can share
// the same tx hash (e.g., "Deposited USDC" and "Deposit soUSD to Savings"
// both reference the protocol deposit hash). Hash-based dedup is handled
// at render time by deduplicateTransactions() instead.
function isSameEvent(a: ActivityEvent, b: ActivityEvent): boolean {
  // Guard against undefined/null events
  if (!a || !b) return false;

  return (
    a.clientTxId === b.clientTxId ||
    (!!a.userOpHash && a.userOpHash === b.userOpHash) ||
    (!!b.userOpHash && a.clientTxId === b.userOpHash) ||
    (!!a.userOpHash && b.clientTxId === a.userOpHash)
  );
}

/**
 * Strip undefined/null values from an event before merging.
 * Prevents SSE partial updates (where backend sends sanitized fields that may
 * be undefined) from overwriting existing valid data via object spread.
 * e.g., `{ ...existing, ...event }` would set `type: undefined` if event.type
 * is undefined, corrupting the stored event and breaking color/type logic.
 */
function stripNullish(event: ActivityEvent): Partial<ActivityEvent> {
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(event)) {
    if (value !== undefined && value !== null) {
      cleaned[key] = value;
    }
  }
  return cleaned as Partial<ActivityEvent>;
}

// Helper to check if event data has actually changed
function hasEventChanged(existing: ActivityEvent, incoming: ActivityEvent): boolean {
  // A status downgrade is not a real change — it's a stale update
  const statusActuallyChanged =
    existing.status !== incoming.status && !isStaleStatus(existing, incoming);
  // The payout flag coming or going is a change on its own, even with the
  // status unchanged — unless the copy carrying it is the older one.
  const payoutFlagChanged =
    isPayoutAwaitingFunds(existing.metadata) !== isPayoutAwaitingFunds(incoming.metadata) &&
    !isOlderCopy(existing, incoming);
  // A newer copy is kept even when nothing else in it differs, so the stored
  // `updatedAt` is always the newest seen: otherwise a copy from between the
  // two would compare against the older one and pass as current.
  const newerCopy = isNewerCopy(existing, incoming);

  return (
    statusActuallyChanged ||
    payoutFlagChanged ||
    newerCopy ||
    existing.hash !== incoming.hash ||
    existing.deleted !== incoming.deleted ||
    existing.failureReason !== incoming.failureReason ||
    existing.amount !== incoming.amount ||
    existing.symbol !== incoming.symbol ||
    existing.title !== incoming.title
  );
}

/**
 * Trim an events array to MAX_EVENTS_PER_USER if it exceeds the threshold.
 * Keeps the most recent events by sorting on timestamp descending.
 * Only triggers when length > MAX + BUFFER to amortize the sort cost.
 *
 * Note: ActivityEvent.timestamp is a string containing Unix seconds.
 */
function trimIfNeeded(events: ActivityEvent[]): ActivityEvent[] {
  if (events.length <= MAX_EVENTS_PER_USER + EVICTION_BUFFER) return events;
  return [...events]
    .sort((a, b) => {
      const ta = parseInt(a.timestamp) || 0;
      const tb = parseInt(b.timestamp) || 0;
      return tb - ta;
    })
    .slice(0, MAX_EVENTS_PER_USER);
}

export const useActivityStore = create<ActivityState>()(
  persist(
    set => ({
      events: {},
      deletedSyncedUntil: {},
      hiddenIds: {},

      setEvents: (userId: string, events: ActivityEvent[]) => {
        set(
          produce(state => {
            state.events[userId] = events;
          }),
        );
      },

      upsertEvent: (userId: string, incoming: ActivityEvent) => {
        // Guard against invalid input
        if (!userId || !incoming) return;

        // All checks happen inside produce() to avoid TOCTOU races
        set(
          produce(state => {
            const event = withHide(state.hiddenIds?.[userId], incoming);
            state.events[userId] = state.events[userId] || [];
            const idx = state.events[userId].findIndex((e: ActivityEvent) => isSameEvent(e, event));

            if (idx === -1) {
              state.events[userId].push(event);
              state.events[userId] = trimIfNeeded(state.events[userId]);
            } else {
              const existing = state.events[userId][idx];
              // Skip if nothing meaningfully changed
              if (!hasEventChanged(existing, event)) return;

              const mergedStatus =
                event.status && isStaleStatus(existing, event)
                  ? existing.status
                  : (event.status ?? existing.status);

              state.events[userId][idx] = {
                ...existing,
                ...stripNullish(event),
                status: mergedStatus,
                ...keptFromNewerCopy(existing, event),
                ...keptVisibility(state.hiddenIds?.[userId], existing, event),
              };
            }
          }),
        );
      },

      bulkUpsertEvent: (userId: string, events: ActivityEvent[]) => {
        // Guard against invalid input
        if (!userId || !events?.length) return;

        // All filtering happens inside produce() to avoid TOCTOU races:
        // getState() outside could return a stale snapshot that's outdated
        // by the time produce() executes.
        set(
          produce(state => {
            state.events[userId] = state.events[userId] || [];

            let changed = false;
            const hidden = state.hiddenIds?.[userId];
            for (const incoming of events) {
              if (!incoming) continue;
              const event = withHide(hidden, incoming);

              const existingIndex = state.events[userId].findIndex((e: ActivityEvent) =>
                isSameEvent(e, event),
              );

              if (existingIndex === -1) {
                state.events[userId].push(event);
                changed = true;
              } else {
                const existing = state.events[userId][existingIndex];
                if (hasEventChanged(existing, event)) {
                  const mergedStatus =
                    event.status && isStaleStatus(existing, event)
                      ? existing.status
                      : (event.status ?? existing.status);

                  const stripped = stripNullish(event);

                  state.events[userId][existingIndex] = {
                    ...existing,
                    ...stripped,
                    status: mergedStatus,
                    ...keptFromNewerCopy(existing, event),
                    ...keptVisibility(hidden, existing, event),
                  };
                  changed = true;
                }
              }
            }

            if (changed) {
              state.events[userId] = trimIfNeeded(state.events[userId]);
            }
          }),
        );
      },

      removeEvents: () => {
        set(
          produce(state => {
            state.events = {};
            state.deletedSyncedUntil = {};
            state.hiddenIds = {};
          }),
        );
      },

      markDeleted: (userId: string, clientTxId: string, deletedAt: Date) => {
        if (!userId || !clientTxId || !deletedAt) return;

        set(
          produce(state => {
            if (!state.events[userId]) return;

            const existingIndex = state.events[userId].findIndex(
              (e: ActivityEvent) => e.clientTxId === clientTxId,
            );

            if (existingIndex !== -1) {
              state.events[userId][existingIndex] = {
                ...state.events[userId][existingIndex],
                deleted: true,
                deletedAt: deletedAt.toISOString(),
              };
            }
          }),
        );
      },

      markManyDeleted: (userId: string, clientTxIds: string[], deletedAt: Date) => {
        if (!userId || !clientTxIds.length) return;
        const ids = new Set(clientTxIds);

        set(
          produce(state => {
            const at = deletedAt.toISOString();

            // Kept for copies that land later, held here or not (see `staleHide`).
            const cutoff = Date.now() - HIDDEN_IDS_TTL_MS;
            const hidden: Record<string, string> = { ...state.hiddenIds?.[userId] };
            for (const id of ids) hidden[id] = at;
            const kept = Object.entries(hidden)
              .filter(([, hiddenAt]) => Date.parse(hiddenAt) >= cutoff)
              .sort(([, a], [, b]) => Date.parse(b) - Date.parse(a))
              .slice(0, HIDDEN_IDS_MAX);
            state.hiddenIds = state.hiddenIds || {};
            state.hiddenIds[userId] = Object.fromEntries(kept);

            const events: ActivityEvent[] | undefined = state.events[userId];
            if (!events) return;
            for (let i = 0; i < events.length; i++) {
              const event = events[i];
              if (event && !event.deleted && ids.has(event.clientTxId)) {
                events[i] = { ...event, deleted: true, deletedAt: at };
              }
            }
          }),
        );
      },

      setDeletedSyncedUntil: (userId: string, until: string) => {
        if (!userId || !until) return;
        set(
          produce(state => {
            state.deletedSyncedUntil = state.deletedSyncedUntil || {};
            state.deletedSyncedUntil[userId] = until;
          }),
        );
      },

      removeActivity: (userId: string, clientTxId: string) => {
        if (!userId || !clientTxId) return;

        set(
          produce(state => {
            if (!state.events[userId]) return;

            state.events[userId] = state.events[userId].filter(
              (e: ActivityEvent) => e.clientTxId !== clientTxId,
            );
          }),
        );
      },
    }),
    {
      name: USER.activityStorageKey,
      storage: createJSONStorage(() => mmkvStorage(USER.activityStorageKey)),
      // Validate and clean corrupted data on hydration
      onRehydrateStorage: () => state => {
        if (!state?.events) return;

        // Clean corrupted events on hydration
        let totalCorrupted = 0;
        const cleanedEvents: Record<string, ActivityEvent[]> = {};

        for (const [userId, events] of Object.entries(state.events)) {
          if (!Array.isArray(events)) {
            totalCorrupted++;
            cleanedEvents[userId] = [];
            continue;
          }

          const validEvents = events.filter(isValidActivity);
          const corruptedCount = events.length - validEvents.length;

          if (corruptedCount > 0) {
            totalCorrupted += corruptedCount;
          }

          cleanedEvents[userId] = trimIfNeeded(validEvents);
        }

        // Always apply cleaned (and trimmed) events — the trimIfNeeded call
        // is a no-op when under the cap, so this is safe and simple.
        state.events = cleanedEvents;
      },
    },
  ),
);
