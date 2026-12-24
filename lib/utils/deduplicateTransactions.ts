import { ActivityEvent, TransactionType } from '@/lib/types';

/**
 * Helper to get deduplication key - prioritize hash, then userOpHash, then clientTxId
 * Also check metadata.txHash if hash is not available
 */
function getDedupKey(tx: ActivityEvent): string | null {
  // Normalize hash values for consistent key generation
  const hash = tx.hash?.toLowerCase().trim() || tx.metadata?.txHash?.toLowerCase().trim();
  const userOpHash = tx.userOpHash?.toLowerCase().trim();
  const clientTxId = tx.clientTxId;

  return hash || userOpHash || clientTxId || null;
}

/**
 * Helper to check if two transactions are duplicates
 */
function isDuplicate(a: ActivityEvent, b: ActivityEvent): boolean {
  // Never let a deposit activity and its own savings counterpart (e.g.,
  // "tracking_abc" vs "tracking_abc_savings") decide each other here: which one
  // has a hash would pick the survivor. `dropDepositSiblings` folds the pair into
  // the deposit row once this pass is done.
  if (a.clientTxId && b.clientTxId && a.clientTxId !== b.clientTxId) {
    const aIsSavings = a.clientTxId.endsWith('_savings');
    const bIsSavings = b.clientTxId.endsWith('_savings');
    if (aIsSavings !== bIsSavings) {
      const savingsId = aIsSavings ? a.clientTxId : b.clientTxId;
      const otherId = aIsSavings ? b.clientTxId : a.clientTxId;
      if (savingsId === `${otherId}_savings`) return false;
    }
  }

  // A connect-wallet card deposit creates TWO card_deposit activities for the
  // same user action: the frontend's optimistic one (trackingId) and the
  // backend Temporal workflow's card-funding one (`${trackingId}_card`).
  // Unlike the savings flow above (two distinct user-visible steps), these are
  // the same step — collapse them so the deposit shows once. The keep-decision
  // below prefers the row with an on-chain hash (the frontend doc), which
  // carries the explorer link.
  if (a.clientTxId && b.clientTxId && a.clientTxId !== b.clientTxId) {
    const aIsCard = a.clientTxId.endsWith('_card');
    const bIsCard = b.clientTxId.endsWith('_card');
    if (aIsCard !== bIsCard) {
      const cardId = aIsCard ? a.clientTxId : b.clientTxId;
      const otherId = aIsCard ? b.clientTxId : a.clientTxId;
      if (cardId === `${otherId}_card`) return true;
    }
  }

  // Normalize hash values for comparison (lowercase, trim)
  const normalizeHash = (hash: string | undefined) => hash?.toLowerCase().trim();
  const aHash = normalizeHash(a.hash);
  const bHash = normalizeHash(b.hash);
  const aMetadataHash = normalizeHash(a.metadata?.txHash);
  const bMetadataHash = normalizeHash(b.metadata?.txHash);

  // Same hash is always a duplicate
  if (aHash && bHash && aHash === bHash) return true;
  // Hash matches metadata.txHash
  if (aHash && bMetadataHash && aHash === bMetadataHash) return true;
  if (bHash && aMetadataHash && bHash === aMetadataHash) return true;
  // Same metadata.txHash
  if (aMetadataHash && bMetadataHash && aMetadataHash === bMetadataHash) return true;
  // Same userOpHash is a duplicate
  if (a.userOpHash && b.userOpHash && a.userOpHash.toLowerCase() === b.userOpHash.toLowerCase())
    return true;
  // Same clientTxId is a duplicate
  if (a.clientTxId && b.clientTxId && a.clientTxId === b.clientTxId) return true;
  // Hash matches userOpHash or clientTxId
  if (aHash && (aHash === b.userOpHash?.toLowerCase() || aHash === b.clientTxId?.toLowerCase()))
    return true;
  if (bHash && (bHash === a.userOpHash?.toLowerCase() || bHash === a.clientTxId?.toLowerCase()))
    return true;
  return false;
}

/**
 * Check if a transaction is a card deposit
 */
function isCardDeposit(transaction: ActivityEvent): boolean {
  // Guard against null/corrupted transactions
  if (!transaction || !transaction.type) return false;

  return (
    transaction.type === TransactionType.BRIDGE_DEPOSIT ||
    transaction.type === TransactionType.CARD_TRANSACTION ||
    (transaction.type === TransactionType.SEND &&
      transaction.toAddress &&
      transaction.metadata?.description?.toLowerCase().includes('card'))
  );
}

/**
 * Check if transaction is from analytics (has clientTxId like "TYPE-timestamp" or "TYPE-hash")
 */
function isAnalyticsTransaction(transaction: ActivityEvent): boolean {
  // Guard against null/corrupted transactions
  if (!transaction || !transaction.clientTxId) return false;

  return (
    (typeof transaction.clientTxId === 'string' &&
      transaction.clientTxId.includes('-') &&
      !!(
        transaction.clientTxId.match(/^[A-Z_]+-\d+$/) ||
        transaction.clientTxId.match(/^[A-Z_]+-0x[a-fA-F0-9]+$/)
      )) ||
    (typeof transaction.clientTxId === 'string' &&
      !transaction.metadata?.source &&
      !transaction.clientTxId.startsWith('direct_deposit_') &&
      transaction.type &&
      transaction.clientTxId.includes(`${transaction.type}-`))
  );
}

const CARD_SUFFIX = '_card';

/** Stands in for a missing address so nullish never collides with a real value. */
const NULLISH = '\u0000';

const bucketKey = (value?: string | null) => (value == null ? NULLISH : value.toLowerCase());

/**
 * Every identifier `isDuplicate` can match on, normalised the same way it does.
 * Two transactions are duplicates only when one of these tokens is shared (or
 * they are a `_card` sibling pair), which is what lets the index below stand in
 * for a scan over every row already kept.
 */
function identifiersOf(transaction: ActivityEvent) {
  return {
    hashes: [
      transaction.hash?.toLowerCase().trim(),
      transaction.metadata?.txHash?.toLowerCase().trim(),
    ],
    userOpHash: transaction.userOpHash?.toLowerCase(),
    clientTxId: transaction.clientTxId,
    clientTxIdLower: transaction.clientTxId?.toLowerCase(),
  };
}

/**
 * Deduplicate transactions based on hash/userOpHash
 * Priority: BRIDGE_DEPOSIT > CARD_TRANSACTION > SEND for card deposits
 * For other transactions, keep the one with the most complete data
 */
export function deduplicateTransactions(transactions: ActivityEvent[]): ActivityEvent[] {
  // Filter out null/corrupted transactions first to prevent crashes
  const validTransactions = transactions.filter(
    (tx): tx is ActivityEvent =>
      tx != null &&
      typeof tx === 'object' &&
      typeof tx.type === 'string' &&
      typeof tx.clientTxId === 'string',
  );

  const deduplicated = new Map<string, ActivityEvent>();

  // Identifier → the keys currently holding it. This replaces the scan over
  // every kept row that ran for each incoming transaction: with the 500-event
  // store cap that was ~125k isDuplicate calls, each allocating a handful of
  // lowercased strings, on every recompute of the activity list.
  const byHash = new Map<string, Set<string>>();
  const byUserOpHash = new Map<string, Set<string>>();
  const byClientTxId = new Map<string, Set<string>>();
  const byClientTxIdLower = new Map<string, Set<string>>();
  // Map iteration order decided which duplicate the old scan found first, so
  // keep the equivalent ordering for the candidates the index turns up.
  const insertionOrder = new Map<string, number>();
  let nextInsertion = 0;

  const addToken = (index: Map<string, Set<string>>, token: string | undefined, key: string) => {
    if (!token) return;
    const keys = index.get(token);
    if (keys) keys.add(key);
    else index.set(token, new Set([key]));
  };

  const removeToken = (index: Map<string, Set<string>>, token: string | undefined, key: string) => {
    if (!token) return;
    const keys = index.get(token);
    if (!keys) return;
    keys.delete(key);
    if (!keys.size) index.delete(token);
  };

  const forEachToken = (
    transaction: ActivityEvent,
    key: string,
    apply: (index: Map<string, Set<string>>, token: string | undefined, key: string) => void,
  ) => {
    const ids = identifiersOf(transaction);
    ids.hashes.forEach(hash => apply(byHash, hash, key));
    apply(byUserOpHash, ids.userOpHash, key);
    apply(byClientTxId, ids.clientTxId, key);
    apply(byClientTxIdLower, ids.clientTxIdLower, key);
  };

  /** Mirrors `Map.set`: a new key appends, an existing key keeps its position. */
  const keep = (key: string, transaction: ActivityEvent) => {
    const replaced = deduplicated.get(key);
    if (replaced) forEachToken(replaced, key, removeToken);
    else insertionOrder.set(key, nextInsertion++);
    deduplicated.set(key, transaction);
    forEachToken(transaction, key, addToken);
  };

  const drop = (key: string) => {
    const removed = deduplicated.get(key);
    if (!removed) return;
    forEachToken(removed, key, removeToken);
    deduplicated.delete(key);
    insertionOrder.delete(key);
  };

  const findDuplicateKey = (transaction: ActivityEvent): string | undefined => {
    const ids = identifiersOf(transaction);
    const candidates = new Set<string>();
    const collect = (index: Map<string, Set<string>>, token: string | undefined) => {
      if (!token) return;
      index.get(token)?.forEach(key => candidates.add(key));
    };

    // Our hash against their hash, userOpHash or clientTxId.
    for (const hash of ids.hashes) {
      collect(byHash, hash);
      collect(byUserOpHash, hash);
      collect(byClientTxIdLower, hash);
    }
    // Their hash against our userOpHash or clientTxId.
    collect(byHash, ids.userOpHash);
    collect(byHash, ids.clientTxIdLower);
    // The same userOpHash, or the very same clientTxId.
    collect(byUserOpHash, ids.userOpHash);
    collect(byClientTxId, ids.clientTxId);
    // The `${trackingId}` / `${trackingId}_card` pair, either way round.
    if (ids.clientTxId) {
      collect(byClientTxId, `${ids.clientTxId}${CARD_SUFFIX}`);
      if (ids.clientTxId.endsWith(CARD_SUFFIX)) {
        collect(byClientTxId, ids.clientTxId.slice(0, -CARD_SUFFIX.length));
      }
    }

    // isDuplicate still has the final say — it vetoes a `_savings` sibling pair
    // that shares identifiers, which no index can express.
    let bestKey: string | undefined;
    let bestOrder = Infinity;
    for (const candidateKey of candidates) {
      const candidate = deduplicated.get(candidateKey);
      if (!candidate || !isDuplicate(transaction, candidate)) continue;
      const order = insertionOrder.get(candidateKey) ?? Infinity;
      if (order < bestOrder) {
        bestOrder = order;
        bestKey = candidateKey;
      }
    }
    return bestKey;
  };

  for (const transaction of validTransactions) {
    const key = getDedupKey(transaction);
    const currentIsCardDeposit = isCardDeposit(transaction);

    if (!key) {
      // No key available, add as-is (will be unique by clientTxId in keyExtractor)
      keep(transaction.clientTxId || `no-key-${Math.random()}`, transaction);
      continue;
    }

    // Check if this transaction duplicates any existing one
    // First check if key already exists (fast path), then ask the index
    const existingKey = deduplicated.has(key) ? key : findDuplicateKey(transaction);
    const existing = existingKey ? deduplicated.get(existingKey) : undefined;

    if (!existing) {
      keep(key, transaction);
      continue;
    }

    // A deposit and its own `_savings` row that collided on one key: the deposit
    // row is the one the user follows, whichever came first.
    if (isSavingsSiblingPair(transaction, existing)) {
      if (!transaction.clientTxId.endsWith(SAVINGS_SUFFIX)) {
        drop(existingKey!);
        keep(key, transaction);
      }
      continue;
    }

    // If we found an existing duplicate, we need to decide which one to keep
    // Check if either transaction is a card deposit
    const existingIsCardDeposit = isCardDeposit(existing);
    // Check if they share the same toAddress (card funding address)
    // If so, treat SEND as a card deposit and prioritize BRIDGE_DEPOSIT/CARD_TRANSACTION
    const sameCardAddress =
      transaction.toAddress &&
      existing.toAddress &&
      transaction.toAddress.toLowerCase() === existing.toAddress.toLowerCase() &&
      Math.abs(parseInt(transaction.timestamp || '0') - parseInt(existing.timestamp || '0')) < 300; // Within 5 minutes

    // If both are card deposits or share same card address, prioritize by type
    if (currentIsCardDeposit || existingIsCardDeposit || sameCardAddress) {
      const typePriority = {
        [TransactionType.BRIDGE_DEPOSIT]: 3,
        [TransactionType.CARD_TRANSACTION]: 2,
        [TransactionType.SEND]: 1,
      };

      const currentPriority = typePriority[transaction.type as keyof typeof typePriority] || 0;
      const existingPriority = typePriority[existing.type as keyof typeof typePriority] || 0;

      if (currentPriority > existingPriority) {
        // Current has higher priority, replace existing
        drop(existingKey!);
        keep(key, transaction);
        continue;
      }
      if (currentPriority < existingPriority) {
        // Existing has higher priority, skip current
        continue;
      }
      // If priorities are equal, fall through to general deduplication logic
    }

    // For other duplicates, prefer the one with:
    // 1. More complete data (has hash over just userOpHash)
    // 2. Status from backend over analytics (analytics have clientTxId like "TYPE-timestamp" or "TYPE-hash")
    // 3. More recent timestamp
    const currentHasHash = !!transaction.hash;
    const existingHasHash = !!existing.hash;

    if (currentHasHash && !existingHasHash) {
      drop(existingKey!);
      keep(key, transaction);
    } else if (!currentHasHash && existingHasHash) {
      // Keep existing
    } else {
      // Both have same hash status, prefer backend status over analytics
      const currentIsAnalytics = isAnalyticsTransaction(transaction);
      const existingIsAnalytics = isAnalyticsTransaction(existing);

      const currentIsFrontend = transaction.metadata?.source === 'transaction-hook';
      const existingIsFrontend = existing.metadata?.source === 'transaction-hook';

      // Priority: Backend > Frontend-created > Analytics
      // (Backend has most reliable status, frontend-created is user-initiated, analytics can be inconsistent)
      if (
        !currentIsAnalytics &&
        !currentIsFrontend &&
        (existingIsAnalytics || existingIsFrontend)
      ) {
        // Current is backend, existing is not - prefer current
        drop(existingKey!);
        keep(key, transaction);
      } else if (
        (currentIsAnalytics || currentIsFrontend) &&
        !existingIsAnalytics &&
        !existingIsFrontend
      ) {
        // Current is not backend, existing is backend - keep existing
      } else if (currentIsFrontend && existingIsAnalytics) {
        // Current is frontend-created, existing is analytics - prefer current
        drop(existingKey!);
        keep(key, transaction);
      } else if (currentIsAnalytics && existingIsFrontend) {
        // Current is analytics, existing is frontend-created - keep existing
      } else {
        // Both from same source category, prefer more recent
        const currentTime = parseInt(transaction.timestamp || '0');
        const existingTime = parseInt(existing.timestamp || '0');
        if (currentTime > existingTime) {
          drop(existingKey!);
          keep(key, transaction);
        }
      }
    }
  }

  let deduplicatedArray = Array.from(deduplicated.values());

  // Second pass: Remove SEND transactions that have a corresponding BRIDGE_DEPOSIT or CARD_TRANSACTION
  // with the same toAddress (card funding address) and similar timestamp.
  // Bucketed by funding address — the address has to match exactly, so each SEND
  // only compares timestamps against the rows that could pair with it rather
  // than re-walking the whole list.
  const cardDepositsByAddress = new Map<string, ActivityEvent[]>();
  for (const tx of deduplicatedArray) {
    if (
      tx.type !== TransactionType.BRIDGE_DEPOSIT &&
      tx.type !== TransactionType.CARD_TRANSACTION
    ) {
      continue;
    }
    const address = bucketKey(tx.toAddress);
    const bucket = cardDepositsByAddress.get(address);
    if (bucket) bucket.push(tx);
    else cardDepositsByAddress.set(address, [tx]);
  }

  deduplicatedArray = deduplicatedArray.filter(transaction => {
    // Keep all non-SEND transactions
    if (transaction.type !== TransactionType.SEND) return true;

    // For SEND transactions, check if there's a BRIDGE_DEPOSIT or CARD_TRANSACTION with same toAddress
    const timestamp = parseInt(transaction.timestamp || '0');
    const hasCardDepositTransaction = cardDepositsByAddress
      .get(bucketKey(transaction.toAddress))
      ?.some(
        tx => tx !== transaction && Math.abs(parseInt(tx.timestamp || '0') - timestamp) < 300, // Within 5 minutes
      );

    // Remove SEND if there's a corresponding card deposit transaction
    return !hasCardDepositTransaction;
  });

  // Third pass: Remove BRIDGE_DEPOSIT activities that are part of a Fuse→Ethereum
  // withdraw flow. When a user withdraws soUSD from Fuse, two activities are created:
  // 1. BRIDGE_DEPOSIT (chain 122) - bridges soUSD from Fuse to Ethereum
  // 2. WITHDRAW (chain 1) - redeems soUSD for USDC via BoringQueue
  // We hide the BRIDGE_DEPOSIT when a matching WITHDRAW exists from the same address
  // within 60 minutes, since the WITHDRAW is the user-facing final result.
  // Bucketed on the two fields that have to match exactly, same as above.
  const withdrawsByAddressAndAmount = new Map<string, ActivityEvent[]>();
  for (const tx of deduplicatedArray) {
    if (tx.type !== TransactionType.WITHDRAW) continue;
    const withdrawKey = `${bucketKey(tx.fromAddress)}|${tx.amount ?? NULLISH}`;
    const bucket = withdrawsByAddressAndAmount.get(withdrawKey);
    if (bucket) bucket.push(tx);
    else withdrawsByAddressAndAmount.set(withdrawKey, [tx]);
  }

  deduplicatedArray = deduplicatedArray.filter(transaction => {
    if (transaction.type !== TransactionType.BRIDGE_DEPOSIT) return true;

    const timestamp = parseInt(transaction.timestamp || '0');
    const hasMatchingWithdraw = withdrawsByAddressAndAmount
      .get(`${bucketKey(transaction.fromAddress)}|${transaction.amount ?? NULLISH}`)
      ?.some(
        tx => tx !== transaction && Math.abs(parseInt(tx.timestamp || '0') - timestamp) < 3600, // Within 60 minutes
      );

    return !hasMatchingWithdraw;
  });

  return dropDepositSiblings(deduplicatedArray);
}

export const SAVINGS_SUFFIX = '_savings';

/** `trackingId` and `trackingId_savings`, either way round. */
function isSavingsSiblingPair(a: ActivityEvent, b: ActivityEvent): boolean {
  return (
    a.clientTxId === `${b.clientTxId}${SAVINGS_SUFFIX}` ||
    b.clientTxId === `${a.clientTxId}${SAVINGS_SUFFIX}`
  );
}

/**
 * Fourth pass: one row per deposit.
 *
 * - A savings deposit writes two rows for one action: the app's own ("Deposit USDC", which the
 *   user follows through the deposit's steps) and the backend's `${trackingId}_savings` ("Deposit
 *   soUSD to Savings", the shares minted). Shown together they read as the same deposit twice, for
 *   every vault (soUSD, soEURC, soETH, soFUSE). The deposit row stays; its detail screen shows the
 *   shares from the hidden `_savings` row (`findSavingsSibling`). A `_savings` row whose deposit
 *   row is not there is the only record of that deposit and stays.
 * - A cross-chain swap's output arrives as an incoming transfer the swap already shows (its
 *   `metadata.destinationTxHash`): on Fuse it was even titled "Deposit soUSD to Savings". The swap
 *   stays.
 *
 * Kept apart from the first pass on purpose: there a `_savings` pair is never a duplicate, so
 * neither row can win the "which one has a hash" contest by accident; here the deposit row always
 * wins.
 */
function dropDepositSiblings(transactions: ActivityEvent[]): ActivityEvent[] {
  const clientTxIds = new Set<string>();
  const swapOutputs = new Set<string>();
  for (const tx of transactions) {
    clientTxIds.add(tx.clientTxId);
    if (tx.type === TransactionType.SWAP) {
      const output = tx.metadata?.destinationTxHash;
      if (typeof output === 'string' && output) swapOutputs.add(output.toLowerCase());
    }
  }

  return transactions.filter(tx => {
    if (tx.clientTxId.endsWith(SAVINGS_SUFFIX)) {
      return !clientTxIds.has(tx.clientTxId.slice(0, -SAVINGS_SUFFIX.length));
    }
    if (
      tx.type !== TransactionType.SWAP &&
      tx.hash &&
      swapOutputs.has(tx.hash.toLowerCase()) &&
      (tx.type === TransactionType.RECEIVE || tx.type === TransactionType.DEPOSIT) &&
      /^(blockscout|webhook)_/.test(tx.clientTxId)
    ) {
      return false;
    }
    return true;
  });
}

/**
 * The `_savings` row of a savings deposit — the shares it minted and the vault transaction — for
 * the deposit row's detail screen, which is the only row the feed shows for it.
 */
export function findSavingsSibling(
  deposit: Pick<ActivityEvent, 'clientTxId' | 'type'>,
  activities: readonly ActivityEvent[],
): ActivityEvent | undefined {
  if (!deposit.clientTxId || deposit.clientTxId.endsWith(SAVINGS_SUFFIX)) return undefined;
  const siblingId = `${deposit.clientTxId}${SAVINGS_SUFFIX}`;
  return activities.find(activity => activity.clientTxId === siblingId);
}
