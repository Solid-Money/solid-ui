import { getWirexQuestionnaire, submitWirexQuestionnaire } from '@/lib/api';

jest.mock('@/constants/rewards', () => ({ MOCK_REWARDS_USER_DATA: {}, MOCK_TIER_BENEFITS: {} }));
jest.mock('@/store/useUserStore', () => ({ useUserStore: { getState: () => ({ users: [] }) } }));
jest.mock('@sentry/react-native', () => ({
  addBreadcrumb: jest.fn(),
  captureException: jest.fn(),
  captureMessage: jest.fn(),
}));
jest.mock('axios', () => {
  const instance = {
    post: jest.fn(),
    get: jest.fn(),
    interceptors: { request: { use: jest.fn() }, response: { use: jest.fn() } },
  };
  const axios = { ...instance, create: () => instance };
  return { __esModule: true, default: axios, ...axios };
});

const originalFetch = global.fetch;
const mockFetch = jest.fn();
beforeEach(() => {
  mockFetch.mockReset();
  global.fetch = mockFetch;
});
afterEach(() => {
  global.fetch = originalFetch;
});

const respond = (status: number, body: unknown) => {
  const response = {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => null },
    json: async () => body,
    text: async () => JSON.stringify(body),
    clone: () => response,
  };
  mockFetch.mockResolvedValue(response);
};

const item = {
  id: 'status',
  title: '',
  description: '',
  placeholder: '',
  type: 'select',
  required: true,
  condition: null,
  options: [{ value: 'Employed', title: 'Employed' }],
};

const served = (sections: unknown) => ({
  questionnaire: { id: 'onboarding_survey_baas_v1', title: '', sections },
  state: 'required',
  deadline: null,
  title: 'Answer a few questions',
  body: '',
  dismissible: true,
  textMaxLength: 1000,
});

const section = (items: unknown) => ({
  id: 'employment',
  title: '',
  description: '',
  condition: null,
  items,
});

/**
 * The questionnaire comes from the network, so the client checks every level
 * the screen reads before it renders: a bad entry fails the load instead.
 */
describe('getWirexQuestionnaire', () => {
  it('returns a well-formed questionnaire', async () => {
    const body = served([section([item])]);
    respond(200, body);
    await expect(getWirexQuestionnaire()).resolves.toEqual(body);
  });

  it('returns null when the user is not asked', async () => {
    respond(404, {});
    await expect(getWirexQuestionnaire()).resolves.toBeNull();
  });

  it.each([
    ['no sections', { questionnaire: {} }],
    ['an empty section', served([null])],
    ['a section with no id', served([{ ...section([item]), id: 1 }])],
    ['an empty item', served([section([null])])],
    ['an item with no type', served([section([{ ...item, type: undefined }])])],
    ['an item with no options list', served([section([{ ...item, options: undefined }])])],
    ['an empty option', served([section([{ ...item, options: [null] }])])],
  ])('refuses a questionnaire with %s', async (_, body) => {
    respond(200, body);
    await expect(getWirexQuestionnaire()).rejects.toThrow('Could not load the questions.');
  });
});

describe('submitWirexQuestionnaire', () => {
  it('keeps only well-formed per-question errors', async () => {
    const good = { sectionId: 'employment', itemId: 'status', message: 'Not an option' };
    respond(400, {
      message: 'Some answers were refused',
      code: 'WIREX_QUESTIONNAIRE_INVALID',
      errors: [null, { sectionId: 'employment' }, good],
    });
    await expect(
      submitWirexQuestionnaire({ questionnaireId: 'onboarding_survey_baas_v1', answers: {} }),
    ).rejects.toMatchObject({ answerErrors: [good] });
  });
});
