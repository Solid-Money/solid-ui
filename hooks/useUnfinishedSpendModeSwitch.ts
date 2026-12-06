import { useEffect, useRef } from 'react';

import { useBaseSpendMode } from '@/hooks/useCardCreditPositions';
import { useCardSpendRegistration } from '@/hooks/useCardSpendRegistration';
import useUser from '@/hooks/useUser';
import { useUserStore } from '@/store/useUserStore';

import type { SpendMode } from '@/components/Card/NewCardDetails/SpendMode/spendModes';

type UnfinishedSwitch = { mode: SpendMode; baseMode: SpendMode };

/**
 * Whether Base kept its old mode after a switch that reached Fuse alone.
 *
 * The same test the spend-mode sheet makes before it offers to finish the change: Base answered,
 * its mode is not the card's, and no Fuse switch is still armed.
 */
export const isSpendModeSwitchUnfinished = (
  mode: SpendMode,
  baseMode: SpendMode | null,
  pendingMode: SpendMode | null,
): baseMode is SpendMode => !!baseMode && baseMode !== mode && !pendingMode;

/**
 * A spend-mode switch that only half-finished, or null when there is none to report.
 *
 * The card's mode is read from Fuse, so a switch that reached Fuse and not Base looks finished
 * everywhere outside the spend-mode sheet: the cardholder sees the new mode while part of their
 * balance still spends by the old one. This is what lets a screen say so and send them to the
 * sheet, which finishes the change.
 *
 * Null while Base has not answered, or could not be read: only a mode Base really reported is
 * worth a warning. The read is the sheet's own (same query key), so it is not made twice.
 *
 * The two modes come from two reads that a finished switch refetches separately, so for a moment
 * one is new and the other is not, which looks exactly like a half-finished switch. The answer
 * is therefore only taken while neither read is in flight, and the last such answer is kept
 * until then: no false warning right after a switch that worked, and a real one does not blink
 * on every refetch.
 *
 * Only those two reads count: other reads share their key prefix (credit positions, loan sales)
 * and poll or retry on their own, and must not hold a settled answer back.
 *
 * A kept answer belongs to the account and the Base module it was read for, and is dropped when
 * another account is selected or the module changes. An armed switch always wins over it, as it
 * does in the sheet.
 */
export const useUnfinishedSpendModeSwitch = (): UnfinishedSwitch | null => {
  const {
    mode,
    pendingMode,
    canChangeMode,
    isFetching: isReadingFuse,
  } = useCardSpendRegistration();
  const {
    mode: baseMode,
    isFetching: isReadingBase,
    moduleAddress,
  } = useBaseSpendMode({ enabled: canChangeMode });
  const { user } = useUser();
  const selectedUserId = useUserStore(state => state.users.find(u => u.selected)?.userId);
  // What the two reads are keyed by. The Base module comes from the backend's deployment answer,
  // so it can change under the same account, and the Base read then starts over for the new one.
  const account = `${selectedUserId ?? ''}:${user?.safeAddress ?? ''}:${moduleAddress ?? ''}`;

  const settled = useRef<{ account: string; answer: UnfinishedSwitch | null } | null>(null);
  const kept = settled.current?.account === account ? settled.current.answer : null;

  let answer: UnfinishedSwitch | null;
  if (pendingMode) {
    answer = null;
  } else if (isReadingFuse || isReadingBase) {
    answer = kept;
  } else {
    answer =
      canChangeMode && isSpendModeSwitchUnfinished(mode, baseMode, pendingMode)
        ? { mode, baseMode }
        : null;
  }
  // Kept only from renders React committed, and only once both reads settled or a switch is armed:
  // a render React discards (an interrupted update, say) must not leave its answer behind.
  const shouldKeep = !!pendingMode || (!isReadingFuse && !isReadingBase);
  useEffect(() => {
    if (shouldKeep) settled.current = { account, answer };
  }, [shouldKeep, account, answer]);

  return answer;
};

export default useUnfinishedSpendModeSwitch;
