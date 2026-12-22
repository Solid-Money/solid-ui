import React, { useCallback, useRef, useState } from 'react';

import { TotpVerificationModal } from '@/components/TotpVerificationModal';
import { getTotpStatus, verifyTotp } from '@/lib/api';
import { withRefreshToken } from '@/lib/utils';

/** The user closed the authenticator prompt. Worded so it reads as a cancel, not a failure. */
export const TOTP_CANCELLED = 'User cancelled TOTP verification';

/**
 * The authenticator check in front of money leaving the wallet, for flows that
 * don't go through `useSend`. Await `confirm()` before the passkey prompt: it
 * answers at once for accounts without an authenticator, and rejects if the
 * user closes the prompt. A wrong code keeps the prompt open.
 */
export function useTotpGate() {
  const [open, setOpen] = useState(false);
  const pending = useRef<{ resolve: () => void; reject: (error: Error) => void } | null>(null);

  const settle = useCallback((error?: Error) => {
    setOpen(false);
    const waiting = pending.current;
    pending.current = null;
    if (error) waiting?.reject(error);
    else waiting?.resolve();
  }, []);

  const confirm = useCallback(async () => {
    const status = await withRefreshToken(() => getTotpStatus());
    if (!status.verified) return;
    await new Promise<void>((resolve, reject) => {
      pending.current = { resolve, reject };
      setOpen(true);
    });
  }, []);

  const totpModal = React.createElement(TotpVerificationModal, {
    open,
    onOpenChange: (next: boolean) => {
      if (!next && pending.current) settle(new Error(TOTP_CANCELLED));
    },
    onVerify: async (code: string) => {
      await verifyTotp(code, 'transaction');
      settle();
    },
    onCancel: () => settle(new Error(TOTP_CANCELLED)),
  });

  return { confirm, totpModal };
}
