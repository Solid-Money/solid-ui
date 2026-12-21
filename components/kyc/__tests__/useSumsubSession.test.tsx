import React, { useEffect } from 'react';
import Toast from 'react-native-toast-message';
import { useFocusEffect } from 'expo-router';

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
    // Statuses the activate page renders as its own Wirex step (checking,
    // declined, more documents). The pending page sends these to activate
    // too, and keeps an awaiting_* user waiting rather than showing them the
    // step that is theirs to do, so they must not be routed to pending.
    [KycStatus.PAUSED, '/card/activate?kycStatus=paused', 'Verification submitted'],
    [KycStatus.OFFBOARDED, '/card/activate?kycStatus=offboarded', 'Verification submitted'],
    [
      KycStatus.AWAITING_QUESTIONNAIRE,
      '/card/activate?kycStatus=awaiting_questionnaire',
      'Verification submitted',
    ],
    [KycStatus.AWAITING_UBO, '/card/activate?kycStatus=awaiting_ubo', 'Verification submitted'],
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

  describe('when the user leaves before the status read returns', () => {
    /** A status read that resolves only when the test says so. */
    const deferStatus = () => {
      let resolve!: (value: unknown) => void;
      jest.mocked(getSumsubVerificationStatus).mockReturnValueOnce(
        new Promise(done => {
          resolve = done;
        }) as never,
      );
      return (kycStatus: KycStatus) => resolve({ kycStatus });
    };

    const mount = async () => {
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
      return { handle, tree };
    };

    afterEach(() => {
      jest.mocked(useFocusEffect).mockReset();
    });

    it('does not move a user who pressed Continue, and keeps the destination', async () => {
      const respond = deferStatus();
      const { handle, tree } = await mount();

      await act(async () => {
        handle.current!.onVerificationComplete();
      });
      // Continue while the status is still being read: the fallback page.
      act(() => handle.current!.retryRedirect());
      expect(mockRouter.replace).toHaveBeenCalledTimes(1);
      expect(mockRouter.replace).toHaveBeenLastCalledWith('/card/activate');

      await act(async () => {
        respond(KycStatus.UNDER_REVIEW);
      });

      expect(mockRouter.replace).toHaveBeenCalledTimes(1);
      expect(handle.current!.session).toEqual({
        phase: 'completed',
        outcome: 'submitted',
        destination: '/card/pending',
        handoff: expect.any(Number),
      });
      // Nor is a toast shown on the page they moved to.
      expect(Toast.show).not.toHaveBeenCalled();
      act(() => tree.unmount());
    });

    it('never fills a newer hand-off with an older read', async () => {
      const respondFirst = deferStatus();
      const respondSecond = deferStatus();
      const { handle, tree } = await mount();

      // The first completion's read stalls; the user leaves, comes back and
      // completes again, and that read is pending too.
      await act(async () => {
        handle.current!.onVerificationComplete();
      });
      act(() => handle.current!.retryRedirect());
      await act(async () => {
        handle.current!.onVerificationComplete();
      });
      mockRouter.replace.mockClear();

      await act(async () => {
        respondFirst(KycStatus.APPROVED);
      });

      // The older answer neither moves the user nor becomes the newer
      // hand-off's destination, so the focus retry cannot act on it.
      expect(mockRouter.replace).not.toHaveBeenCalled();
      expect(Toast.show).not.toHaveBeenCalled();
      expect(handle.current!.session).toEqual({
        phase: 'completed',
        outcome: 'submitted',
        handoff: expect.any(Number),
      });

      await act(async () => {
        respondSecond(KycStatus.UNDER_REVIEW);
      });

      expect(mockRouter.replace).toHaveBeenCalledTimes(1);
      expect(mockRouter.replace).toHaveBeenCalledWith('/card/pending');
      expect(Toast.show).toHaveBeenCalledWith(
        expect.objectContaining({ text1: 'Verification submitted' }),
      );
      act(() => tree.unmount());
    });

    it('lets only the latest of two overlapping completions tell the user and route', async () => {
      const respondFirst = deferStatus();
      const respondSecond = deferStatus();
      const { handle, tree } = await mount();

      // A second completion (a status poll already in flight, say) starts
      // while the first one's read is pending, and the user stays put.
      await act(async () => {
        handle.current!.onVerificationComplete();
      });
      await act(async () => {
        handle.current!.onVerificationComplete();
      });

      await act(async () => {
        respondFirst(KycStatus.APPROVED);
      });

      // The superseded completion shows nothing and moves no one.
      expect(mockRouter.replace).not.toHaveBeenCalled();
      expect(Toast.show).not.toHaveBeenCalled();

      await act(async () => {
        respondSecond(KycStatus.UNDER_REVIEW);
      });

      expect(mockRouter.replace).toHaveBeenCalledTimes(1);
      expect(mockRouter.replace).toHaveBeenCalledWith('/card/pending');
      expect(Toast.show).toHaveBeenCalledTimes(1);
      expect(Toast.show).toHaveBeenCalledWith(
        expect.objectContaining({ text1: 'Verification submitted' }),
      );
      act(() => tree.unmount());
    });

    it('does not navigate once the hand-off has lost focus', async () => {
      // Focus is the hand-off being on screen; its cleanup is the blur.
      jest
        .mocked(useFocusEffect)
        .mockImplementation(effect => React.useEffect(() => effect(), [effect]));
      const respond = deferStatus();
      const { handle, tree } = await mount();

      await act(async () => {
        handle.current!.onVerificationComplete();
      });
      act(() => tree.unmount());

      await act(async () => {
        respond(KycStatus.APPROVED);
      });

      expect(mockRouter.replace).not.toHaveBeenCalled();
      expect(Toast.show).not.toHaveBeenCalled();
    });

    it('still routes a user who stayed on the hand-off', async () => {
      jest
        .mocked(useFocusEffect)
        .mockImplementation(effect => React.useEffect(() => effect(), [effect]));
      const respond = deferStatus();
      const { handle, tree } = await mount();

      await act(async () => {
        handle.current!.onVerificationComplete();
      });
      await act(async () => {
        respond(KycStatus.APPROVED);
      });

      expect(mockRouter.replace).toHaveBeenCalledWith('/card/activate');
      expect(Toast.show).toHaveBeenCalledWith(
        expect.objectContaining({ text1: 'Identity verified' }),
      );
      act(() => tree.unmount());
    });
  });
});
