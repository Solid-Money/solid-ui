import React from 'react';

import { DEPOSIT_MODAL } from '@/constants/modals';
import { useBuyCryptoKycRoute } from '@/hooks/useBuyCryptoKycRoute';
import { KycProvider } from '@/lib/types';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

const mockPush = jest.fn();
const mockResolve = jest.fn();
const mockSetKycFlow = jest.fn();
const mockSetKycProvider = jest.fn();

jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/components/BuyCrypto/Transfi/BuyCryptoNavigation', () => ({
  useBuyCryptoNavigation: () => jest.fn(),
  useBuyCryptoKycFlow: () => 'transfi_onramp',
}));
jest.mock('@/lib/kycProviderRouting', () => ({
  resolveKycProvider: (...args: unknown[]) => mockResolve(...args),
}));
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
jest.mock('@/constants/path', () => ({ path: { KYC: '/kyc', SUMSUB_KYC: '/sumsub-kyc' } }));
jest.mock('@/store/useKycStore', () => ({
  useKycStore: (select: (state: unknown) => unknown) =>
    select({ setKycFlow: mockSetKycFlow, setKycProvider: mockSetKycProvider }),
}));

/**
 * Route to verification with `isActive`, the screen closing while the
 * country is looked up if `close`.
 */
const route = async (close: boolean, closedBefore = false) => {
  let answer: (value: { kycProvider: KycProvider; countryCode?: string }) => void = () => undefined;
  mockResolve.mockReturnValue(new Promise(resolve => (answer = resolve)));
  const navigate = jest.fn();
  let active = !closedBefore;
  const routes: ((fallback?: KycProvider) => Promise<void>)[] = [];
  const Probe = () => {
    routes.push(useBuyCryptoKycRoute(navigate, 'transfi_cashout', () => active));
    return null;
  };
  let root: any;
  await act(async () => {
    root = create(<Probe />);
  });
  let routed: Promise<void> | undefined;
  act(() => {
    routed = routes[routes.length - 1]?.();
  });
  if (close) active = false;
  await act(async () => {
    answer({ kycProvider: KycProvider.SUMSUB, countryCode: 'BR' });
    await routed;
  });
  await act(async () => {
    root.unmount();
  });
  return navigate;
};

describe('useBuyCryptoKycRoute', () => {
  beforeEach(() => jest.clearAllMocks());

  it('sends the user to verification while the screen is still open', async () => {
    const navigate = await route(false);
    expect(navigate).toHaveBeenCalledWith(DEPOSIT_MODAL.CLOSE);
    expect(mockPush).toHaveBeenCalledWith('/sumsub-kyc');
  });

  it('sends no one anywhere when the screen closed during the country lookup', async () => {
    const navigate = await route(true);
    expect(navigate).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
    expect(mockSetKycProvider).not.toHaveBeenCalled();
  });

  it('does nothing at all for a screen that has already closed', async () => {
    const navigate = await route(false, true);
    expect(mockResolve).not.toHaveBeenCalled();
    expect(mockSetKycFlow).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
  });
});
