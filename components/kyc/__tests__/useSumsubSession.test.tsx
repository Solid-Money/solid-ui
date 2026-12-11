import React, { useEffect } from 'react';
import Toast from 'react-native-toast-message';

import { useSumsubSession } from '@/components/kyc/useSumsubSession';
import { createSumsubSession, getSumsubVerificationStatus } from '@/lib/api';
import { KycStatus } from '@/lib/types';

import type { SumsubSessionState } from '@/components/kyc/useSumsubSession';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');
const mockRouter = { replace: jest.fn(), canGoBack: jest.fn(), back: jest.fn() };
const mockQueryClient = { invalidateQueries: jest.fn() };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({}),
  useFocusEffect: jest.fn(),
}));
jest.mock('@tanstack/react-query', () => ({
  ...jest.requireActual('@tanstack/react-query'),
  useQueryClient: () => mockQueryClient,
}));
jest.mock('react-native-toast-message', () => ({
  __esModule: true,
  default: { show: jest.fn() },
}));
jest.mock('@/hooks/useCardStatus', () => ({ CARD_STATUS_QUERY_KEY: 'cardStatus' }));
jest.mock('@/hooks/useTransfi', () => ({ TRANSFI_STATUS_KEY: 'transfiStatus' }));
jest.mock('@/hooks/useWirexBankAccounts', () => ({ WIREX_BANK_OVERVIEW_KEY: 'wirexBankOverview' }));
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
jest.mock('@/lib/api', () => ({
  createSumsubSession: jest.fn(),
  getSumsubVerificationStatus: jest.fn(),
}));
jest.mock('@/lib/errors', () => ({
  isSafeServerMessage: jest.requireActual('@/lib/errors/classify').isSafeServerMessage,
  getUserErrorMessage: jest.fn(),
  showErrorToast: jest.fn(),
}));
jest.mock('@/lib/transfiKycFlow', () => ({
  isTransfiKycFlow: () => false,
  resumeTransfiKycFlow: jest.fn(),
}));
jest.mock('@/lib/utils', () => ({ withRefreshToken: (run: () => unknown) => run() }));
jest.mock('@/store/useKycStore', () => ({
  useKycStore: (select: (state: { kycFlow: string }) => unknown) => select({ kycFlow: 'card' }),
}));
jest.mock('@/store/useCountryStore', () => ({
  useCountryStore: { getState: () => ({ countryInfo: null }) },
}));
jest.mock('@/store/useDepositStore', () => ({
  useDepositStore: { getState: () => ({ setModal: jest.fn() }) },
}));
jest.mock('@/store/useUserStore', () => ({
  useUserStore: { getState: () => ({ users: [{ selected: true, userId: 'test-user' }] }) },
}));

const fallback = 'Identity verification is temporarily unavailable. Please try again shortly.';

it.each([
  ['Please try again in a few minutes.', 'Please try again in a few minutes.'],
  ['Sumsub request failed at https://provider.test/private', fallback],
  ['{"statusCode":503,"token":"private"}', fallback],
  ['TypeError: cannot read verification session', fallback],
  [undefined, fallback],
  [503, fallback],
  [{ detail: 'private' }, fallback],
])('shows safe unavailable copy for %p', async (message, expected) => {
  jest.mocked(createSumsubSession).mockRejectedValueOnce({ status: 503, message });
  const seen: SumsubSessionState[] = [];
  const Probe = () => {
    const { session } = useSumsubSession();
    useEffect(() => {
      seen.push(session);
    }, [session]);
    return null;
  };
  let tree: any;
  await act(async () => {
    tree = create(<Probe />);
  });
  expect(seen[seen.length - 1]).toEqual({ phase: 'unavailable', message: expected });
  act(() => tree.unmount());
});

describe('when the widget reports a completed check', () => {
  // Sumsub hands a returning user their earlier, already-approved check, and
  // sends no new result for it — so the widget's "approved" is not the card's
  // status. The hand-off routes on what the backend recorded instead.
  const complete = async () => {
    jest.mocked(createSumsubSession).mockResolvedValueOnce({
      token: 'token',
      levelName: 'Wirex',
    } as never);
    const handle: { current?: ReturnType<typeof useSumsubSession> } = {};
    const Probe = () => {
      const api = useSumsubSession();
      useEffect(() => {
        handle.current = api;
      }, [api]);
      return null;
    };
    let tree: any;
    await act(async () => {
      tree = create(<Probe />);
    });
    mockRouter.replace.mockClear();
    jest.mocked(Toast.show).mockClear();
    await act(async () => {
      handle.current!.onVerificationComplete();
    });
    act(() => tree.unmount());
  };

  it.each([
    [KycStatus.APPROVED, '/card/activate', 'Identity verified'],
    [KycStatus.UNDER_REVIEW, '/card/pending', 'Verification submitted'],
    [KycStatus.NOT_STARTED, '/card/pending', 'Verification submitted'],
    [KycStatus.INCOMPLETE, '/card/activate?kycStatus=incomplete', 'Verification submitted'],
    [KycStatus.REJECTED, '/card/activate?kycStatus=rejected', 'Verification declined'],
  ])('routes a recorded %s to %s', async (recorded, destination, title) => {
    jest.mocked(getSumsubVerificationStatus).mockResolvedValueOnce({
      kycStatus: recorded,
    } as never);

    await complete();

    expect(mockRouter.replace).toHaveBeenCalledWith(destination);
    expect(Toast.show).toHaveBeenCalledWith(expect.objectContaining({ text1: title }));
  });

  it('falls back to under review when the status cannot be read', async () => {
    jest.mocked(getSumsubVerificationStatus).mockRejectedValueOnce(new Error('offline'));

    await complete();

    expect(mockRouter.replace).toHaveBeenCalledWith('/card/pending');
  });
});
