import React from 'react';

import WirexQuestionnaireNotice from '@/components/Card/WirexQuestionnaire/WirexQuestionnaireNotice';
import { WirexQuestionnaireScreen } from '@/components/Card/WirexQuestionnaire/WirexQuestionnaireScreen';
import { path } from '@/constants/path';
import { useWirexQuestionnaireStore } from '@/store/useWirexQuestionnaireStore';

import type { WirexQuestionnaireForUser, WirexQuestionnaireStatus } from '@/lib/types';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

/**
 * The questionnaire as a cardholder meets it: the card-screen notice, and the
 * screen that asks the questions the backend serves — conditional questions
 * appearing as they are earned, missing answers caught before the send, and
 * the server's refusals put under their questions.
 *
 * Mocks are named `mock*` because jest.mock factories are hoisted above every
 * other binding and may only close over identifiers with that prefix.
 */
const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockMutate = jest.fn();
const mockRefetch = jest.fn();
const mockShowError = jest.fn();
const mockQuery: { data: WirexQuestionnaireForUser | null | undefined; isLoading: boolean } = {
  data: undefined,
  isLoading: false,
};

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
}));
jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('lucide-react-native', () => ({ ClipboardList: () => null }));
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
jest.mock('@/lib/assets', () => ({ getAsset: () => null }));
jest.mock('@/lib/errors', () => ({ showError: (...args: unknown[]) => mockShowError(...args) }));
jest.mock('@/store/useUserStore', () => ({
  useUserStore: (select: (state: unknown) => unknown) =>
    select({ users: [{ userId: 'user-1', selected: true }] }),
}));
jest.mock('@/lib/api', () => {
  class ApiError extends Error {
    status: number;
    code?: string;

    constructor(status: number, message: string, code?: string) {
      super(message);
      this.status = status;
      this.code = code;
    }
  }
  class WirexQuestionnaireError extends ApiError {
    answerErrors: { sectionId: string; itemId: string; message: string }[];

    constructor(
      base: ApiError,
      answerErrors: { sectionId: string; itemId: string; message: string }[],
    ) {
      super(base.status, base.message, base.code);
      this.answerErrors = answerErrors;
    }
  }
  return { ApiError, WirexQuestionnaireError };
});
jest.mock('@/hooks/useWirexQuestionnaire', () => ({
  useWirexQuestionnaire: () => ({ ...mockQuery, isError: false, refetch: mockRefetch }),
  useSubmitWirexQuestionnaire: () => ({ mutate: mockMutate, isPending: false }),
}));
jest.mock('@/components/PageLayout', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@/components/ui/back-button', () => ({ BackButton: () => null }));
jest.mock('@/components/Card/MainCurrency/icons', () => ({
  RadioSelectedIcon: () => null,
  RadioUnselectedIcon: () => null,
}));
jest.mock('@/components/ui/text', () => ({
  Text: ({ children }: { children?: React.ReactNode }) =>
    jest.requireActual<typeof React>('react').createElement('Text', null, children),
}));
jest.mock('@/components/ui/button', () => ({
  Button: (props: Record<string, unknown>) =>
    jest
      .requireActual<typeof React>('react')
      .createElement('Button', props, props.children as React.ReactNode),
}));
jest.mock('@/components/ui/input', () => ({
  __esModule: true,
  default: (props: Record<string, unknown>) =>
    jest.requireActual<typeof React>('react').createElement('Input', props),
}));
jest.mock('@/components/ui/checkbox', () => ({
  Checkbox: (props: Record<string, unknown>) =>
    jest.requireActual<typeof React>('react').createElement('Checkbox', props),
}));
jest.mock('@/components/Send/Cashout/CashoutDetailsForm', () => ({
  SelectField: (props: Record<string, unknown>) =>
    jest.requireActual<typeof React>('react').createElement('SelectField', props),
}));
jest.mock('@/components/Card/RainSunset/RainClosingCardNotice', () => ({
  NOTICE_AMBER: '#F2B544',
  cardNoticeStyles: { notice: {}, heading: {}, icon: {}, titles: {}, buttons: {} },
  NoticeButton: (props: Record<string, unknown>) =>
    jest.requireActual<typeof React>('react').createElement('NoticeButton', props),
}));

const option = (value: string) => ({ value, title: value });

const questionnaire: WirexQuestionnaireForUser = {
  questionnaire: {
    id: 'onboarding_survey_baas_v1',
    title: '',
    sections: [
      {
        id: 'employment',
        title: 'Employment status',
        description: '',
        condition: null,
        items: [
          {
            id: 'status',
            title: '',
            description: '',
            placeholder: '',
            type: 'select',
            required: true,
            condition: null,
            options: [option('Employed'), option('Retired')],
          },
        ],
      },
      {
        id: 'work',
        title: 'Your work',
        description: '',
        condition: {
          sectionId: 'employment',
          itemId: 'status',
          operator: 'equals',
          value: 'Employed',
        },
        items: [
          {
            id: 'industry',
            title: 'Industry',
            description: '',
            placeholder: '',
            type: 'selectDropdown',
            required: true,
            condition: null,
            options: [option('Retail')],
          },
        ],
      },
    ],
  },
  state: 'required',
  deadline: '2027-03-12',
  title: 'Answer a few questions',
  body: 'Wirex needs this by 12 March 2027.',
  dismissible: true,
  textMaxLength: 1000,
};

type Node = {
  type: unknown;
  props: Record<string, any>;
  children: (Node | string)[];
  findAll: (predicate: (node: Node) => boolean) => Node[];
};

const textOf = (node: Node | string): string =>
  typeof node === 'string' ? node : node.children.map(textOf).join('');

const allText = (root: Node) =>
  root
    .findAll(node => node.type === 'Text')
    .map(textOf)
    .join(' | ');

const pressRadio = async (root: Node, label: string) => {
  const target = root.findAll(
    node => node.props.accessibilityRole === 'radio' && node.props.accessibilityLabel === label,
  )[0];
  await act(async () => target.props.onPress());
};

const pressSend = async (root: Node) => {
  const button = root.findAll(
    node => node.type === 'Button' && textOf(node).includes('Send answers'),
  )[0];
  await act(async () => button.props.onPress());
};

const renderScreen = async () => {
  let renderer: any;
  await act(async () => {
    renderer = create(<WirexQuestionnaireScreen />);
  });
  return renderer.root as Node;
};

beforeEach(() => {
  jest.clearAllMocks();
  mockQuery.data = questionnaire;
  mockQuery.isLoading = false;
  useWirexQuestionnaireStore.setState({ dismissedIds: [] });
});

describe('WirexQuestionnaireScreen', () => {
  it('shows a conditional section once its answer is given', async () => {
    const root = await renderScreen();
    expect(allText(root)).toContain('Answer a few questions');
    expect(root.findAll(node => node.type === 'SelectField')).toHaveLength(0);

    await pressRadio(root, 'Employed');
    expect(root.findAll(node => node.type === 'SelectField')).toHaveLength(1);

    await pressRadio(root, 'Retired');
    expect(root.findAll(node => node.type === 'SelectField')).toHaveLength(0);
  });

  it('catches a missing answer before sending', async () => {
    const root = await renderScreen();
    await pressSend(root);
    expect(mockMutate).not.toHaveBeenCalled();
    expect(allText(root)).toContain('Please answer this question');
  });

  it('sends only the answers on screen, then thanks the user', async () => {
    const root = await renderScreen();
    await pressRadio(root, 'Employed');
    const select = root.findAll(node => node.type === 'SelectField')[0];
    await act(async () => select.props.onChange('Retail'));
    await pressRadio(root, 'Retired');
    await pressSend(root);

    expect(mockMutate).toHaveBeenCalledTimes(1);
    const [body, callbacks] = mockMutate.mock.calls[0];
    expect(body).toEqual({
      questionnaireId: 'onboarding_survey_baas_v1',
      answers: { employment: { status: ['Retired'] } },
    });
    await act(async () => callbacks.onSuccess({ state: 'processing' }));
    expect(allText(root)).toContain('Thanks, that’s everything');
  });

  it('puts the server’s refusal under its question', async () => {
    const { ApiError, WirexQuestionnaireError } = jest.requireMock('@/lib/api');
    const root = await renderScreen();
    await pressRadio(root, 'Retired');
    await pressSend(root);
    const [, callbacks] = mockMutate.mock.calls[0];
    await act(async () =>
      callbacks.onError(
        new WirexQuestionnaireError(
          new ApiError(400, 'Not an option', 'WIREX_QUESTIONNAIRE_INVALID'),
          [{ sectionId: 'employment', itemId: 'status', message: 'Not an option: Retired' }],
        ),
      ),
    );
    expect(allText(root)).toContain('Not an option: Retired');
    expect(mockShowError).not.toHaveBeenCalled();
  });

  it('drops the refusals when the questions change', async () => {
    const { ApiError, WirexQuestionnaireError } = jest.requireMock('@/lib/api');
    const root = await renderScreen();
    await pressRadio(root, 'Retired');
    await pressSend(root);
    const [, refusal] = mockMutate.mock.calls[0];
    await act(async () =>
      refusal.onError(
        new WirexQuestionnaireError(
          new ApiError(400, 'Not an option', 'WIREX_QUESTIONNAIRE_INVALID'),
          [{ sectionId: 'employment', itemId: 'status', message: 'Not an option: Retired' }],
        ),
      ),
    );
    expect(allText(root)).toContain('Not an option: Retired');

    await pressSend(root);
    const [, changed] = mockMutate.mock.calls[1];
    await act(async () =>
      changed.onError(
        new WirexQuestionnaireError(
          new ApiError(409, 'The questions changed', 'WIREX_QUESTIONNAIRE_CHANGED'),
          [],
        ),
      ),
    );
    expect(mockRefetch).toHaveBeenCalledTimes(1);
    expect(allText(root)).not.toContain('Not an option: Retired');
    expect(allText(root)).not.toContain('Please check the questions marked in red.');
  });

  it('says there is nothing to answer when the user is not asked', async () => {
    mockQuery.data = null;
    const root = await renderScreen();
    expect(allText(root)).toContain('Nothing to answer right now');
  });
});

describe('WirexQuestionnaireNotice', () => {
  const status: WirexQuestionnaireStatus = {
    questionnaireId: 'onboarding_survey_baas_v1',
    state: 'required',
    deadline: '2027-03-12',
    title: 'Answer a few questions',
    body: 'Wirex needs this by 12 March 2027.',
    dismissible: true,
  };

  const renderNotice = async (value: WirexQuestionnaireStatus) => {
    let renderer: any;
    await act(async () => {
      renderer = create(<WirexQuestionnaireNotice status={value} />);
    });
    return renderer;
  };

  const buttons = (root: Node) =>
    root.findAll(node => node.type === 'NoticeButton').map(node => node.props);

  it('opens the questions', async () => {
    const renderer = await renderNotice(status);
    const answer = buttons(renderer.root).find(props => props.label === 'Answer now');
    await act(async () => answer?.onPress());
    expect(mockPush).toHaveBeenCalledWith(path.CARD_QUESTIONNAIRE);
  });

  it('closes for the session when it may, and only then', async () => {
    const renderer = await renderNotice(status);
    const later = buttons(renderer.root).find(props => props.label === 'Later');
    await act(async () => later?.onPress());
    expect(renderer.toJSON()).toBeNull();

    // The first notice is still mounted; its store update is a render too.
    await act(async () => useWirexQuestionnaireStore.setState({ dismissedIds: [] }));
    const strict = await renderNotice({ ...status, dismissible: false });
    expect(buttons(strict.root).map(props => props.label)).toEqual(['Answer now']);
  });

  it('shows nothing while the answers are on their way', async () => {
    const renderer = await renderNotice({ ...status, state: 'processing' });
    expect(renderer.toJSON()).toBeNull();
  });
});
