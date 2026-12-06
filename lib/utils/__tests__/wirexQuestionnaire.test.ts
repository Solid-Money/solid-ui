import {
  answeredCount,
  answerErrors,
  answerKey,
  chooseOption,
  serverErrors,
  typeAnswer,
  visibleAnswers,
  visibleSections,
} from '@/lib/utils/wirexQuestionnaire';

import type { WirexQuestionnaireDefinition, WirexQuestionnaireItem } from '@/lib/types';

const option = (value: string) => ({ value, title: value });

const item = (overrides: Partial<WirexQuestionnaireItem>): WirexQuestionnaireItem => ({
  id: 'item',
  title: '',
  description: '',
  placeholder: '',
  type: 'select',
  required: true,
  condition: null,
  options: [],
  ...overrides,
});

/** A cut-down version of Wirex's questionnaire: a choice that opens a section. */
const definition: WirexQuestionnaireDefinition = {
  id: 'onboarding_survey_baas_v1',
  title: '',
  sections: [
    {
      id: 'use',
      title: 'How you plan to use the app',
      description: '',
      condition: null,
      items: [
        item({
          id: 'use',
          type: 'multiSelect',
          options: [option('Card purchases'), option('Savings')],
        }),
      ],
    },
    {
      id: 'employment',
      title: 'Employment',
      description: '',
      condition: null,
      items: [
        item({
          id: 'status',
          options: [option('Employed'), option('Unemployed')],
        }),
      ],
    },
    {
      id: 'work',
      title: 'Your work',
      description: '',
      condition: {
        sectionId: 'employment',
        itemId: 'status',
        operator: 'notEquals',
        value: 'Unemployed',
      },
      items: [
        item({ id: 'industry', type: 'selectDropdown', options: [option('Retail')] }),
        item({ id: 'role', type: 'text', required: false }),
      ],
    },
  ],
};

const employment = definition.sections[1].items[0];

describe('visibility', () => {
  it('opens a section once an earlier answer meets its condition', () => {
    expect(visibleSections(definition, {}).map(s => s.id)).toEqual(['use', 'employment', 'work']);
    const unemployed = chooseOption({}, 'employment', employment, 'Unemployed');
    expect(visibleSections(definition, unemployed).map(s => s.id)).toEqual(['use', 'employment']);
  });

  it('drops the answers of questions no longer on screen', () => {
    let answers = chooseOption({}, 'employment', employment, 'Employed');
    answers = chooseOption(answers, 'work', definition.sections[2].items[0], 'Retail');
    answers = chooseOption(answers, 'employment', employment, 'Unemployed');
    expect(visibleAnswers(definition, answers)).toEqual({
      employment: { status: ['Unemployed'] },
    });
  });
});

describe('answers', () => {
  it('replaces a single choice and toggles a multiple one', () => {
    const use = definition.sections[0].items[0];
    let answers = chooseOption({}, 'use', use, 'Savings');
    answers = chooseOption(answers, 'use', use, 'Card purchases');
    expect(answers.use.use).toEqual(['Savings', 'Card purchases']);
    expect(chooseOption(answers, 'use', use, 'Savings').use.use).toEqual(['Card purchases']);

    const switched = chooseOption(
      chooseOption({}, 'employment', employment, 'Employed'),
      'employment',
      employment,
      'Unemployed',
    );
    expect(switched.employment.status).toEqual(['Unemployed']);
  });

  it('sends trimmed text and leaves blank text out', () => {
    const typed = typeAnswer({}, 'work', 'role', '  Engineer ');
    expect(visibleAnswers(definition, typed)).toEqual({ work: { role: ['Engineer'] } });
    expect(visibleAnswers(definition, typeAnswer({}, 'work', 'role', '   '))).toEqual({});
  });
});

describe('answerErrors', () => {
  it('asks for every required question on screen', () => {
    expect(Object.keys(answerErrors(definition, {}, 100))).toEqual([
      answerKey('use', 'use'),
      answerKey('employment', 'status'),
      answerKey('work', 'industry'),
    ]);
  });

  it('does not ask for questions a condition hides', () => {
    let answers = chooseOption({}, 'use', definition.sections[0].items[0], 'Savings');
    answers = chooseOption(answers, 'employment', employment, 'Unemployed');
    expect(answerErrors(definition, answers, 100)).toEqual({});
  });

  it('holds typed answers to the limit', () => {
    let answers = chooseOption({}, 'use', definition.sections[0].items[0], 'Savings');
    answers = chooseOption(answers, 'employment', employment, 'Employed');
    answers = chooseOption(answers, 'work', definition.sections[2].items[0], 'Retail');
    answers = typeAnswer(answers, 'work', 'role', 'x'.repeat(11));
    expect(answerErrors(definition, answers, 10)).toEqual({
      [answerKey('work', 'role')]: 'Please keep this under 10 characters',
    });
  });

  it('maps the server refusals to their questions', () => {
    expect(
      serverErrors([{ sectionId: 'work', itemId: 'industry', message: 'Not an option: X' }]),
    ).toEqual({ [answerKey('work', 'industry')]: 'Not an option: X' });
  });
});

describe('answeredCount', () => {
  it('counts the questions on screen', () => {
    const answers = chooseOption({}, 'employment', employment, 'Unemployed');
    expect(answeredCount(definition, answers)).toEqual({ answered: 1, total: 2 });
    expect(answeredCount(definition, {})).toEqual({ answered: 0, total: 4 });
  });
});
