import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { SEND_MODAL } from '@/constants/modals';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { qrPayConfigQuery, useDecodeQrPayCode } from '@/hooks/useQrPay';
import { track } from '@/lib/analytics';
import { QR_PAY_RAIL_NAMES } from '@/lib/qr/emvco';
import {
  asTransfiError,
  isQrPayCodeError,
  QR_PAY_RAILS_LINE,
  TRANSFI_ERROR_CODE,
  TransfiError,
  transfiErrorTitle,
} from '@/lib/transfiErrors';
import { useQrPayStore } from '@/store/useQrPayStore';
import { useSendStore } from '@/store/useSendStore';

import type { QRMerchantPayment } from '@/lib/qr/types';
import type { QrPayConfig } from '@/lib/types';

/** Why a code wasn't accepted, as the sheet over the camera says it. */
export interface QrPayCodeProblem {
  title: string;
  body: string;
  /** "Scan again" for a code that can't be paid; "Try again" re-reads this one. */
  primary: 'scan_again' | 'try_again';
}

export type QrPayReaderState =
  | { kind: 'scanning' }
  | { kind: 'reading' }
  /** A TransFi sandbox code names no currency; QA picks which rail it is for. */
  | { kind: 'choose_currency'; code: QRMerchantPayment; currencies: string[] }
  | { kind: 'problem'; problem: QrPayCodeProblem; code: QRMerchantPayment };

const UNSUPPORTED: QrPayCodeProblem = {
  title: 'This code isn’t supported yet',
  body: `Scan to Pay works with ${QR_PAY_RAILS_LINE} codes. Nothing was charged.`,
  primary: 'scan_again',
};

const NETWORK: QrPayCodeProblem = {
  title: 'We couldn’t read this code',
  body: 'Check your connection and try again. Nothing was charged.',
  primary: 'try_again',
};

/** The sheet for a decode the server refused, or that never got an answer. */
const problemFor = (error: unknown): { problem: QrPayCodeProblem; reason: string } => {
  if (!(error instanceof TransfiError) || error.status === 0 || error.status >= 500) {
    return { problem: NETWORK, reason: 'network' };
  }
  const transfi = asTransfiError(error);
  if (isQrPayCodeError(transfi)) {
    return {
      problem: { title: transfiErrorTitle(transfi), body: transfi.message, primary: 'scan_again' },
      reason: transfi.code === TRANSFI_ERROR_CODE.QR_PAY_INVALID_QR ? 'invalid' : 'unsupported',
    };
  }
  return {
    problem: {
      title: transfiErrorTitle(transfi),
      body: transfi.message,
      primary: transfi.action === 'retry' ? 'try_again' : 'scan_again',
    },
    reason: transfi.code,
  };
};

/**
 * Reads a scanned merchant code into Scan to Pay: the checks the phone can
 * make on its own (an EMVCo code for a rail we serve), then the server's
 * decode, then the amount step — or Review, for a code that fixes its amount.
 *
 * One code at a time: while one is being read, or its problem is on screen,
 * the camera's further reads are ignored.
 */
export const useQrPayCodeReader = () => {
  const queryClient = useQueryClient();
  const setModal = useSendStore(state => state.setModal);
  const setDecode = useQrPayStore(state => state.setDecode);
  const decode = useDecodeQrPayCode();
  const [state, setState] = useState<QrPayReaderState>({ kind: 'scanning' });
  const busy = useRef(false);
  // Which read is current. Bumped when the scanner closes, so a decode that
  // comes back after that is dropped rather than reopening Amount or Review,
  // or overwriting a newer code.
  const current = useRef(0);
  useEffect(
    () => () => {
      current.current += 1;
    },
    [],
  );

  const reject = useCallback(
    (code: QRMerchantPayment, problem: QrPayCodeProblem, reason: string) => {
      track(TRACKING_EVENTS.QR_PAY_CODE_REJECTED, {
        reason,
        format: code.format,
        currency: code.currency,
      });
      setState({ kind: 'problem', problem, code });
    },
    [],
  );

  const runDecode = useCallback(
    async (code: QRMerchantPayment, currency?: string) => {
      const read = ++current.current;
      setState({ kind: 'reading' });
      try {
        const result = await decode.mutateAsync({ qrCode: code.raw, currency });
        if (read !== current.current) return;
        setDecode(result);
        track(TRACKING_EVENTS.QR_PAY_CODE_SCANNED, {
          format: code.format,
          rail: result.rail,
          currency: result.currency,
          is_dynamic: Boolean(result.fixedAmount),
        });
        setModal(
          result.fixedAmount ? SEND_MODAL.OPEN_QR_PAY_REVIEW : SEND_MODAL.OPEN_QR_PAY_AMOUNT,
        );
        setState({ kind: 'scanning' });
      } catch (error) {
        if (read !== current.current) return;
        const { problem, reason } = problemFor(error);
        reject(code, problem, reason);
      } finally {
        if (read === current.current) busy.current = false;
      }
    },
    [decode, reject, setDecode, setModal],
  );

  const readCode = useCallback(
    async (code: QRMerchantPayment) => {
      if (busy.current) return;
      busy.current = true;
      const read = current.current;
      setState({ kind: 'reading' });

      let config: QrPayConfig | undefined;
      try {
        config = await queryClient.ensureQueryData(qrPayConfigQuery);
      } catch {
        // The server decides without it: the decode refuses what isn't open.
      }
      // Closed while the config loaded.
      if (read !== current.current) return;
      const open = config?.currencies.map(entry => entry.currency.toUpperCase());

      if (code.format === 'emvco') {
        // Caught here, before any request: an EMVCo code for a rail no
        // TransFi QR payout serves, or for one Scan to Pay isn't open in yet.
        if (!code.currency) {
          busy.current = false;
          return reject(code, UNSUPPORTED, 'unsupported_rail');
        }
        if (open && !open.includes(code.currency)) {
          busy.current = false;
          return reject(
            code,
            {
              ...UNSUPPORTED,
              body: `Scan to Pay doesn’t take ${QR_PAY_RAIL_NAMES[code.currency] ?? code.currency} codes yet. Nothing was charged.`,
            },
            'rail_not_open',
          );
        }
        return runDecode(code);
      }

      // A sandbox code: the currency is a hint only the server can use.
      if (open && open.length > 1) {
        busy.current = false;
        setState({ kind: 'choose_currency', code, currencies: open });
        return;
      }
      return runDecode(code, open?.[0]);
    },
    [queryClient, reject, runDecode],
  );

  /** A sandbox code's currency, picked. */
  const chooseCurrency = useCallback(
    (currency: string) => {
      if (state.kind !== 'choose_currency' || busy.current) return;
      busy.current = true;
      void runDecode(state.code, currency);
    },
    [runDecode, state],
  );

  /** "Try again": the same code, read again. */
  const retry = useCallback(() => {
    if (state.kind !== 'problem') return;
    const { code } = state;
    setState({ kind: 'scanning' });
    void readCode(code);
  }, [readCode, state]);

  /** Back to the camera. */
  const scanAgain = useCallback(() => {
    busy.current = false;
    setState({ kind: 'scanning' });
  }, []);

  /** The scanner is closing: whatever is being read is dropped. */
  const cancel = useCallback(() => {
    current.current += 1;
    busy.current = false;
  }, []);

  return { state, readCode, chooseCurrency, retry, scanAgain, cancel };
};
