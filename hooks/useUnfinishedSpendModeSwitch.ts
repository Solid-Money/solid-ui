import { useRef } from 'react';
import { useIsFetching } from '@tanstack/react-query';

import { useBaseSpendMode } from '@/hooks/useCardCreditPositions';
import {
  CARD_SPEND_REGISTRATION_QUERY_KEY,
  useCardSpendRegistration,
} from '@/hooks/useCardSpendRegistration';

import type { SpendMode } from '@/components/Card/NewCardDetails/SpendMode/spendModes';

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
 */
export const useUnfinishedSpendModeSwitch = (): { mode: SpendMode; baseMode: SpendMode } | null => {
  const { mode, pendingMode, canChangeMode } = useCardSpendRegistration();
  const { mode: baseMode } = useBaseSpendMode({ enabled: canChangeMode });

  // Both reads sit under this key, as does everything a switch invalidates.
  const isReading = useIsFetching({ queryKey: [CARD_SPEND_REGISTRATION_QUERY_KEY] }) > 0;

  const settled = useRef<{ mode: SpendMode; baseMode: SpendMode } | null>(null);
  if (!isReading) {
    settled.current =
      canChangeMode && isSpendModeSwitchUnfinished(mode, baseMode, pendingMode)
        ? { mode, baseMode }
        : null;
  }

  return settled.current;
};

export default useUnfinishedSpendModeSwitch;
