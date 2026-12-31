import type {
  WirexQuestionnaireAnswerError,
  WirexQuestionnaireAnswers,
  WirexQuestionnaireCondition,
  WirexQuestionnaireDefinition,
  WirexQuestionnaireItem,
  WirexQuestionnaireSection,
} from '@/lib/types';

/**
 * Wirex's KYC questionnaire, as the app asks it. The rules mirror the
 * backend's (`wirex-questionnaire.util.ts`), which checks the answers again:
 * a section or question with a condition is shown only once an earlier answer
 * meets it, and only the answers to questions on screen are sent.
 */

/** The reminder push's `type`, as the backend sends it. */
export const WIREX_QUESTIONNAIRE_REMINDER_PUSH_TYPE = 'wirex_questionnaire_reminder';

/** "Section/item" key for per-question state. */
export const answerKey = (sectionId: string, itemId: string) => `${sectionId}/${itemId}`;

const isTyped = (item: WirexQuestionnaireItem) => item.type === 'text' || item.type === 'textArea';

/**
 * Whether a condition holds. Never while the question it looks at is hidden:
 * a hidden question has no answer, and `notEquals` must not read that as met.
 */
function conditionHolds(
  condition: WirexQuestionnaireCondition | null,
  answers: WirexQuestionnaireAnswers,
  shown: ReadonlySet<string>,
): boolean {
  if (!condition) return true;
  if (!shown.has(answerKey(condition.sectionId, condition.itemId))) return false;
  const has = (answers[condition.sectionId]?.[condition.itemId] ?? []).includes(condition.value);
  return condition.operator === 'equals' ? has : !has;
}

/** Answers with empty entries dropped: blank text, and lists left empty. */
function cleaned(
  definition: WirexQuestionnaireDefinition,
  answers: WirexQuestionnaireAnswers,
): WirexQuestionnaireAnswers {
  const out: WirexQuestionnaireAnswers = {};
  for (const section of definition.sections) {
    for (const item of section.items) {
      const raw = answers[section.id]?.[item.id] ?? [];
      const values = isTyped(item)
        ? raw.map(value => value.trim()).filter(Boolean)
        : [...new Set(raw.filter(value => value.trim() !== ''))];
      if (values.length === 0) continue;
      out[section.id] = { ...(out[section.id] ?? {}), [item.id]: values };
    }
  }
  return out;
}

/**
 * Which questions are on screen (by {@link answerKey}) and their answers, in
 * questionnaire order. A condition only looks at an earlier question, so one
 * pass is enough. A question in a hidden section is hidden, as is one whose
 * condition looks at a hidden question; a hidden question's answer is dropped.
 */
function resolveVisibility(
  definition: WirexQuestionnaireDefinition,
  answers: WirexQuestionnaireAnswers,
): { kept: WirexQuestionnaireAnswers; shown: Set<string> } {
  const source = cleaned(definition, answers);
  const kept: WirexQuestionnaireAnswers = {};
  const shown = new Set<string>();
  for (const section of definition.sections) {
    if (!conditionHolds(section.condition, kept, shown)) continue;
    for (const item of section.items) {
      if (!conditionHolds(item.condition, kept, shown)) continue;
      shown.add(answerKey(section.id, item.id));
      const values = source[section.id]?.[item.id];
      if (values === undefined) continue;
      kept[section.id] = { ...(kept[section.id] ?? {}), [item.id]: values };
    }
  }
  return { kept, shown };
}

/** The answers to questions on screen, in questionnaire order. */
export function visibleAnswers(
  definition: WirexQuestionnaireDefinition,
  answers: WirexQuestionnaireAnswers,
): WirexQuestionnaireAnswers {
  return resolveVisibility(definition, answers).kept;
}

/** The sections on screen, each with only its questions on screen. */
export function visibleSections(
  definition: WirexQuestionnaireDefinition,
  answers: WirexQuestionnaireAnswers,
): WirexQuestionnaireSection[] {
  const { shown } = resolveVisibility(definition, answers);
  return definition.sections.flatMap(section => {
    const items = section.items.filter(item => shown.has(answerKey(section.id, item.id)));
    return items.length > 0 ? [{ ...section, items }] : [];
  });
}

/** Pick an option: replaces the choice for a single choice, toggles it for multiple. */
export function chooseOption(
  answers: WirexQuestionnaireAnswers,
  sectionId: string,
  item: WirexQuestionnaireItem,
  value: string,
): WirexQuestionnaireAnswers {
  const current = answers[sectionId]?.[item.id] ?? [];
  const next =
    item.type === 'multiSelect'
      ? current.includes(value)
        ? current.filter(entry => entry !== value)
        : [...current, value]
      : [value];
  return { ...answers, [sectionId]: { ...(answers[sectionId] ?? {}), [item.id]: next } };
}

/** Type an answer. */
export function typeAnswer(
  answers: WirexQuestionnaireAnswers,
  sectionId: string,
  itemId: string,
  text: string,
): WirexQuestionnaireAnswers {
  return { ...answers, [sectionId]: { ...(answers[sectionId] ?? {}), [itemId]: [text] } };
}

/**
 * Why each question on screen cannot be sent yet, by {@link answerKey}: a
 * required one left empty, or typed text over the limit. The server's own
 * checks still apply; this only saves a round trip.
 */
export function answerErrors(
  definition: WirexQuestionnaireDefinition,
  answers: WirexQuestionnaireAnswers,
  textMaxLength: number,
): Record<string, string> {
  const kept = visibleAnswers(definition, answers);
  const errors: Record<string, string> = {};
  for (const section of visibleSections(definition, answers)) {
    for (const item of section.items) {
      const values = kept[section.id]?.[item.id] ?? [];
      const key = answerKey(section.id, item.id);
      if (values.length === 0) {
        if (item.required) errors[key] = 'Please answer this question';
      } else if (isTyped(item) && values[0].length > textMaxLength) {
        errors[key] = `Please keep this under ${textMaxLength} characters`;
      }
    }
  }
  return errors;
}

/** The server's refusals, by {@link answerKey}. */
export function serverErrors(errors: WirexQuestionnaireAnswerError[]): Record<string, string> {
  return Object.fromEntries(
    errors.map(error => [answerKey(error.sectionId, error.itemId), error.message]),
  );
}

/** How many questions on screen are answered, and how many there are. */
export function answeredCount(
  definition: WirexQuestionnaireDefinition,
  answers: WirexQuestionnaireAnswers,
): { answered: number; total: number } {
  const kept = visibleAnswers(definition, answers);
  let answered = 0;
  let total = 0;
  for (const section of visibleSections(definition, answers)) {
    for (const item of section.items) {
      total += 1;
      if ((kept[section.id]?.[item.id] ?? []).length > 0) answered += 1;
    }
  }
  return { answered, total };
}
