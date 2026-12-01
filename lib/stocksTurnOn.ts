import { Address, encodeFunctionData, maxUint256 } from 'viem';

import { Safe_ABI } from '@/lib/abis/Safe';
import { SolidCashModuleV2_ABI } from '@/lib/abis/SolidCashModuleV2';
import { SolidCashModuleV3_ABI } from '@/lib/abis/SolidCashModuleV3';
import { buildModuleDisables, includesModule } from '@/lib/utils/safeModules';

/**
 * Turning on Stocks: the pure half of the flow, kept apart from the hook so every rule here can
 * be tested without a chain.
 *
 * Stocks (plain stock tokens) and Stock Yield (vault shares) only exist on the v3 Base core.
 * A cardholder on the v2 core moves to v3 when they turn Stocks on. Their card, limits, mode and
 * spent-this-window carry over, because v3's `registerSafe` copies them from v2. A user with no
 * v2 card account only accepts the terms, which signs nothing.
 *
 * v3 is v2 with the 24-token cap removed, so every function called on it keeps its v2 signature.
 * Calls to v3 are encoded with its own ABI, generated from boring-vault's `ISolidCashModuleV3`
 * (`lib/abis/SolidCashModuleV3.ts`); calls to v2 with v2's.
 */

export type Transaction = { to: Address; data: `0x${string}` };

/** One token v2 escrows for the Safe, with how much. */
export interface EscrowedToken {
  token: Address;
  amount: bigint;
  /** For the Blocked sheet. Absent when the symbol read failed. */
  symbol?: string;
  decimals?: number;
}

/** What the v2 Base core says about the Safe. */
export interface StocksV2Snapshot {
  address: Address;
  registered: boolean;
  moduleEnabled: boolean;
  /** v2 credit debt, 6-decimal USD. */
  debtUsd: bigint;
  /** `safePaused` on v2. The move would leave the pause behind, so it waits. */
  paused: boolean;
  /** An armed collateral withdrawal, which the batch cancels before withdrawing everything. */
  hasPendingWithdrawal: boolean;
  /** Only tokens with a non-zero balance: `withdrawCollateral` reverts on zero. */
  escrow: EscrowedToken[];
  dailyLimitUsd: bigint;
  monthlyLimitUsd: bigint;
  timezoneOffset: bigint;
}

export interface StocksCoreSnapshot {
  /** Null when this build has no v2 Base core, or the Safe has never been near it. */
  v2: StocksV2Snapshot | null;
  v3: { address: Address; registered: boolean; moduleEnabled: boolean };
  /** The Safe's module list on Base. Empty while the Safe is undeployed there. */
  modules: Address[];
}

/**
 * - `on`: nothing to do. The Safe is on v3, or it has no v2 card account and has already
 *   accepted the terms.
 * - `needs-move`: the card runs on v2. Turning on moves it.
 * - `needs-consent`: no v2 card account to move. Turning on only accepts the terms.
 */
export type StocksStatus = 'on' | 'needs-move' | 'needs-consent';

export const isV2Live = (v2: StocksV2Snapshot | null): v2 is StocksV2Snapshot =>
  !!v2 && v2.registered && v2.moduleEnabled;

export const isV3Live = (snapshot: StocksCoreSnapshot): boolean =>
  snapshot.v3.registered && snapshot.v3.moduleEnabled;

export const stocksStatus = (
  snapshot: StocksCoreSnapshot,
  hasAcceptedTerms: boolean,
): StocksStatus => {
  if (isV3Live(snapshot)) return 'on';
  // A card still on v2 has to move whatever was accepted before: its stocks could not be
  // spent or borrowed against otherwise.
  if (isV2Live(snapshot.v2)) return 'needs-move';
  return hasAcceptedTerms ? 'on' : 'needs-consent';
};

/** A card payment still waiting to settle. Settling it needs the core it was authorized on. */
export interface PendingCardPayment {
  merchant: string;
  amount: string;
  currency: string;
}

export type StocksBlocker =
  | { kind: 'credit'; debtUsd: bigint; escrow: EscrowedToken[] }
  | { kind: 'pending'; payment: PendingCardPayment }
  | { kind: 'paused' };

/**
 * Why the move cannot run yet, checked on Continue so nobody agrees to the terms and then gets
 * blocked. Only a card that has to move can be blocked: accepting the terms alone always works.
 *
 * - Credit debt: v3 refuses to register a Safe with v2 debt, and v2 escrow only leaves at zero.
 * - A pending card payment: its clearing settles on the core it was authorized against, and
 *   that core is about to lose its module.
 * - A paused Safe: support has frozen it, and the move must not step around that.
 */
export const stocksBlocker = (
  snapshot: StocksCoreSnapshot,
  pendingPayments: readonly PendingCardPayment[],
): StocksBlocker | null => {
  const v2 = snapshot.v2;
  if (isV3Live(snapshot) || !v2) return null;
  // Checked even for a card whose module is off: the batch withdraws its escrow, and
  // `withdrawCollateral` reverts while there is debt.
  if (v2.debtUsd > 0n) return { kind: 'credit', debtUsd: v2.debtUsd, escrow: v2.escrow };
  if (!isV2Live(v2)) return null;
  if (v2.paused) return { kind: 'paused' };
  if (pendingPayments.length > 0) return { kind: 'pending', payment: pendingPayments[0] };
  return null;
};

/**
 * The calls the passkey signs, in order. One user operation, so they all land or none do and a
 * card is never left with no core able to debit it.
 *
 * Moving a v2 card:
 *  1. `cancelCollateralWithdrawal` on v2, when one is armed.
 *  2. `withdrawCollateral(token, max)` on v2 for each escrowed token. Immediate at zero debt;
 *     v2 clamps the max to the balance. v3 locks it again at the next credit spend.
 *  3. `disableModule(v2)`. v3 refuses to register while v2 is enabled.
 *  4. `enableModule(v3)`.
 *  5. `registerSafe` on v3, which copies mode, caps and spent-this-window from v2. The caps
 *     are passed too, for a v3 that falls back to its arguments.
 *
 * Without a v2 card the batch is empty: accepting the terms is recorded on the device and
 * signs nothing. A v2 card whose module was switched off by the cardholder is not switched
 * back on, but its escrow still comes out.
 */
export const buildStocksTurnOnTransactions = (
  safeAddress: Address,
  snapshot: StocksCoreSnapshot,
): Transaction[] => {
  const { v2, v3 } = snapshot;
  const transactions: Transaction[] = [];

  if (v2) {
    if (v2.hasPendingWithdrawal) {
      transactions.push({
        to: v2.address,
        data: encodeFunctionData({
          abi: SolidCashModuleV2_ABI,
          functionName: 'cancelCollateralWithdrawal',
        }),
      });
    }

    for (const { token, amount } of v2.escrow) {
      if (amount <= 0n) continue;
      transactions.push({
        to: v2.address,
        data: encodeFunctionData({
          abi: SolidCashModuleV2_ABI,
          functionName: 'withdrawCollateral',
          args: [token, maxUint256],
        }),
      });
    }
  }

  const moveCard = isV2Live(v2) && !isV3Live(snapshot);

  if (v2 && includesModule(snapshot.modules, v2.address)) {
    transactions.push(
      ...buildModuleDisables(safeAddress, snapshot.modules, [v2.address]).transactions,
    );
  }

  if (moveCard) {
    if (!v3.moduleEnabled) {
      transactions.push({
        to: safeAddress,
        data: encodeFunctionData({
          abi: Safe_ABI,
          functionName: 'enableModule',
          args: [v3.address],
        }),
      });
    }

    if (!v3.registered) {
      transactions.push({
        to: v3.address,
        data: encodeFunctionData({
          abi: SolidCashModuleV3_ABI,
          functionName: 'registerSafe',
          args: [v2.dailyLimitUsd, v2.monthlyLimitUsd, v2.timezoneOffset],
        }),
      });
    }
  }

  return transactions;
};

/** Card statuses that mean a payment is authorized and not yet settled. */
const PENDING_CARD_STATUSES = new Set(['pending']);

export const pendingCardPayments = (
  transactions: readonly {
    status: string;
    merchant_name?: string;
    description: string;
    amount: string;
    currency: string;
  }[],
): PendingCardPayment[] =>
  transactions
    .filter(transaction => PENDING_CARD_STATUSES.has(transaction.status?.toLowerCase()))
    .map(transaction => ({
      merchant: transaction.merchant_name || transaction.description,
      amount: transaction.amount,
      currency: transaction.currency,
    }));

/**
 * What a status read publishes to the shared cache. Only the latest read started may publish its
 * own snapshot. A superseded one keeps what is cached, and with nothing cached publishes nothing,
 * so an old snapshot can never be left behind when the newer read fails.
 */
export const settleStatusRead = <T>(
  isLatest: boolean,
  snapshot: T,
  cached: T | undefined,
): T | null => (isLatest ? snapshot : (cached ?? null));

/**
 * How long a recorded batch whose nonce never moved is still treated as possibly landing. A
 * bundler drops an operation it could not include well inside this, so past it the batch was
 * never going to land, and holding the user off any longer would only strand them.
 */
export const IN_FLIGHT_TTL_MS = 30 * 60 * 1000;

/**
 * Whether a recorded batch's outcome is settled, so another may be sent: the account's EntryPoint
 * nonce has moved past the batch's (that slot was used and can never land again), or the record
 * is older than {@link IN_FLIGHT_TTL_MS}. Until then it may still land, and sending another would
 * race it.
 */
export const isInFlightSettled = (
  inFlightNonce: bigint,
  currentNonce: bigint,
  ageMs = 0,
): boolean => currentNonce > inFlightNonce || ageMs > IN_FLIGHT_TTL_MS;
