import { useSubmitWirexQuestionnaire } from '@/hooks/useWirexQuestionnaire';
import { submitWirexQuestionnaire } from '@/lib/api';
import { UserCopyError } from '@/lib/errors';

/**
 * The answers go out with the token of the account they were entered for:
 * an account switch while the request waits on a token refresh stops it.
 *
 * Mocks are named `mock*` because jest.mock factories are hoisted above every
 * other binding and may only close over identifiers with that prefix.
 */
let mockSelected = 'account-a';
let mockDuringRefresh: () => void = () => {};
let mockBeforeRetry: () => void = () => {};

jest.mock('@tanstack/react-query', () => ({
  useMutation: (options: unknown) => options,
  useQuery: jest.fn(),
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
}));
jest.mock('@/store/useUserStore', () => ({
  useUserStore: {
    getState: () => ({ users: [{ selected: true, userId: mockSelected }] }),
  },
}));
jest.mock('@/hooks/useCardStatus', () => ({ CARD_STATUS_QUERY_KEY: 'cardStatus' }));
jest.mock('@/lib/api', () => ({
  getWirexQuestionnaire: jest.fn(),
  submitWirexQuestionnaire: jest.fn().mockResolvedValue({ state: 'processing' }),
}));
jest.mock('@/lib/errors', () => {
  class UserCopyError extends Error {}
  return { UserCopyError };
});
// Like the real wrapper: refresh first, then on a 401 refresh again and retry once.
jest.mock('@/lib/utils', () => ({
  withRefreshToken: async (call: () => Promise<unknown>) => {
    mockDuringRefresh();
    try {
      return await call();
    } catch (error) {
      if ((error as { status?: number }).status !== 401) throw error;
      mockBeforeRetry();
      return call();
    }
  },
}));

const body = { questionnaireId: 'onboarding_survey_baas_v1', answers: { a: { b: ['c'] } } };

const useSendAnswers = () =>
  (
    useSubmitWirexQuestionnaire() as unknown as {
      mutationFn: (value: typeof body) => Promise<unknown>;
    }
  ).mutationFn;

beforeEach(() => {
  jest.clearAllMocks();
  mockSelected = 'account-a';
  mockDuringRefresh = () => {};
  mockBeforeRetry = () => {};
});

it('sends the answers for the account that is still selected', async () => {
  await expect(useSendAnswers()(body)).resolves.toEqual({ state: 'processing' });
  expect(submitWirexQuestionnaire).toHaveBeenCalledWith(body);
});

it('does not send them once another account is selected', async () => {
  const send = useSendAnswers();
  mockDuringRefresh = () => {
    mockSelected = 'account-b';
  };
  await expect(send(body)).rejects.toBeInstanceOf(UserCopyError);
  expect(submitWirexQuestionnaire).not.toHaveBeenCalled();
});

it('does not retry them once another account is selected after a 401', async () => {
  jest
    .mocked(submitWirexQuestionnaire)
    .mockRejectedValueOnce(Object.assign(new Error(), { status: 401 }));
  mockBeforeRetry = () => {
    mockSelected = 'account-b';
  };
  await expect(useSendAnswers()(body)).rejects.toBeInstanceOf(UserCopyError);
  expect(submitWirexQuestionnaire).toHaveBeenCalledTimes(1);
});
