import React from 'react';

import { DEPOSIT_MODAL } from '@/constants/modals';
import { useBuyCryptoEntry } from '@/hooks/useBuyCryptoEntry';
import { getTransfiStatus } from '@/lib/api';
import { TRANSFI_ERROR_CODE } from '@/lib/transfiErrors';
import { useTransfiStore } from '@/store/useTransfiStore';

import type { TransfiStatusResponse } from '@/lib/types';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

const mockRouteToKyc = jest.fn();

jest.mock('@/lib/api', () => ({ getTransfiStatus: jest.fn() }));
jest.mock('@/lib/config', () => ({ EXPO_PUBLIC_TRANSFI_SKIP_KYC: false }));
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
jest.mock('@/lib/utils', () => ({ withRefreshToken: (fn: () => unknown) => fn() }));
jest.mock('@/hooks/useBuyCryptoKycRoute', () => ({
  useBuyCryptoKycRoute: () => mockRouteToKyc,
}));
jest.mock('@/store/useDepositStore', () => ({
  useDepositStore: (select: (state: { setModal: jest.Mock }) => unknown) =>
    select({ setModal: jest.fn() }),
}));

const mockStatus = getTransfiStatus as jest.MockedFunction<typeof getTransfiStatus>;

/** Press the entry once with `status` coming back, and report where it went. */
const press = async (status: TransfiStatusResponse, kycFlow?: 'transfi_cashout') => {
  mockStatus.mockResolvedValue(status);
  const navigate = jest.fn();
  const handles: (() => Promise<void>)[] = [];
  const Probe = () => {
    handles.push(useBuyCryptoEntry(navigate, kycFlow).handleBuyCryptoPress);
    return null;
  };
  let root: any;
  await act(async () => {
    root = create(<Probe />);
  });
  await act(async () => {
    await handles[handles.length - 1]?.();
  });
  await act(async () => {
    root.unmount();
  });
  return navigate;
};

describe('useBuyCryptoEntry', () => {
  beforeEach(() => {
    mockRouteToKyc.mockReset();
    useTransfiStore.getState().setError(null);
  });

  it('routes a share-ready user to the consent screen', async () => {
    const navigate = await press({ status: 'can_share' });

    expect(navigate).toHaveBeenCalledWith(DEPOSIT_MODAL.OPEN_BUY_CRYPTO_KYC_CONSENT);
    expect(useTransfiStore.getState().error).toBeNull();
  });

  it('says the country isn’t served instead of asking for consent', async () => {
    const navigate = await press({ status: 'can_share', unsupportedCountry: 'RU' });

    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith(DEPOSIT_MODAL.OPEN_BUY_CRYPTO_ERROR);
    const error = useTransfiStore.getState().error;
    expect(error?.code).toBe(TRANSFI_ERROR_CODE.COUNTRY_NOT_ALLOWED);
    expect(error?.action).toBe('none');
    expect(error?.message).toContain('Russia');
  });

  it('spares an unverified user a verification that would only be refused', async () => {
    const navigate = await press({
      status: 'needs_kyc',
      kycProvider: 'didit' as TransfiStatusResponse['kycProvider'],
      unsupportedCountry: 'BY',
    });

    expect(mockRouteToKyc).not.toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(DEPOSIT_MODAL.OPEN_BUY_CRYPTO_ERROR);
  });

  it('words it for cash-out in the cash-out flow', async () => {
    await press({ status: 'can_share', unsupportedCountry: 'UA' }, 'transfi_cashout');

    expect(useTransfiStore.getState().error?.message).toBe(
      'Cashing out to local currency isn’t available in Ukraine yet.',
    );
  });

  describe('when the screen that pressed can close meanwhile', () => {
    /** Press with `isActive`, closing the screen while the status check is out if `close`. */
    const pressWhile = async (status: TransfiStatusResponse, close: boolean) => {
      let answer: (value: TransfiStatusResponse) => void = () => undefined;
      mockStatus.mockReturnValue(new Promise(resolve => (answer = resolve)));
      const navigate = jest.fn();
      let active = true;
      const handles: (() => Promise<void>)[] = [];
      const Probe = () => {
        handles.push(
          useBuyCryptoEntry(navigate, 'transfi_cashout', () => active).handleBuyCryptoPress,
        );
        return null;
      };
      let root: any;
      await act(async () => {
        root = create(<Probe />);
      });
      let pressed: Promise<void> | undefined;
      act(() => {
        pressed = handles[handles.length - 1]?.();
      });
      if (close) active = false;
      await act(async () => {
        answer(status);
        await pressed;
      });
      await act(async () => {
        root.unmount();
      });
      return navigate;
    };

    it('goes nowhere when the status comes back after it closed', async () => {
      let navigate = await pressWhile({ status: 'ready' }, true);
      expect(navigate).not.toHaveBeenCalled();

      navigate = await pressWhile({ status: 'needs_kyc' }, true);
      expect(navigate).not.toHaveBeenCalled();
      expect(mockRouteToKyc).not.toHaveBeenCalled();

      await pressWhile({ status: 'can_share', unsupportedCountry: 'RU' }, true);
      expect(useTransfiStore.getState().error).toBeNull();
    });

    it('carries on as usual while it is still open', async () => {
      const navigate = await pressWhile({ status: 'ready' }, false);
      expect(navigate).toHaveBeenCalledWith(DEPOSIT_MODAL.OPEN_BUY_CRYPTO_AMOUNT);

      await pressWhile({ status: 'needs_kyc' }, false);
      expect(mockRouteToKyc).toHaveBeenCalled();
    });
  });
});
