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

  it('accepts a questionnaire whose optional text is left out', async () => {
    const bare = {
      id: 'status',
      type: 'select',
      required: false,
      options: [{ value: 'Employed' }],
    };
    const body = { ...served([{ id: 'employment', items: [bare] }]), deadline: '2027-03-12' };
    respond(200, body);
    await expect(getWirexQuestionnaire()).resolves.toEqual(body);
  });

  it('accepts complete conditions on sections and questions', async () => {
    const shown = {
      sectionId: 'employment',
      itemId: 'status',
      operator: 'notEquals',
      value: 'Retired',
    };
    const body = served([
      section([item, { ...item, id: 'role', required: false, condition: shown }]),
      { ...section([item]), id: 'income', condition: { ...shown, operator: 'equals' } },
    ]);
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
    ['an item with no required flag', served([section([{ ...item, required: undefined }])])],
    [
      'a question condition with no operator',
      served([
        section([
          { ...item, condition: { sectionId: 'employment', itemId: 'status', value: 'Employed' } },
        ]),
      ]),
    ],
    [
      'a section condition written as text',
      served([{ ...section([item]), condition: 'employment.status = Employed' }]),
    ],
    ['an empty option', served([section([{ ...item, options: [null] }])])],
    ['a questionnaire with no id', { ...served([]), questionnaire: { sections: [] } }],
    ['an object as the title', { ...served([]), title: { text: 'Questions' } }],
    ['an object as the body', { ...served([]), body: ['Answer'] }],
    ['an unknown state', { ...served([]), state: 'done' }],
    ['a deadline that is not text', { ...served([]), deadline: 20270312 }],
    ['no dismissible flag', { ...served([]), dismissible: 'yes' }],
    ['no text limit', { ...served([]), textMaxLength: '1000' }],
    ['an object as a section title', served([{ ...section([item]), title: {} }])],
    ['an object as a question title', served([section([{ ...item, title: { en: 'x' } }])])],
    ['an object as a placeholder', served([section([{ ...item, placeholder: {} }])])],
    [
      'an object as an option title',
      served([section([{ ...item, options: [{ value: 'Employed', title: {} }] }])]),
    ],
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
