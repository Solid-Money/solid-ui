import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';

import { RadioSelectedIcon, RadioUnselectedIcon } from '@/components/Card/MainCurrency/icons';
import PageLayout from '@/components/PageLayout';
import { SelectField } from '@/components/Send/Cashout/CashoutDetailsForm';
import { BackButton } from '@/components/ui/back-button';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import Input from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { path } from '@/constants/path';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { useSubmitWirexQuestionnaire, useWirexQuestionnaire } from '@/hooks/useWirexQuestionnaire';
import { track } from '@/lib/analytics';
import { WirexQuestionnaireError } from '@/lib/api';
import { getAsset } from '@/lib/assets';
import { showError } from '@/lib/errors';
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

import type {
  WirexQuestionnaireAnswers,
  WirexQuestionnaireItem,
  WirexQuestionnaireSection,
} from '@/lib/types';

/**
 * Wirex's KYC questionnaire, for a cardholder Wirex needs it from (opened from
 * the card-screen notice or a reminder push). The questions are the ones the
 * backend serves (imported on the admin dashboard), drawn with the app's own
 * controls: radio rows for a single choice, the cash-out dropdown for a long
 * list, checkboxes for multiple choice, and text fields. A question with a
 * condition appears once an earlier answer meets it.
 *
 * Answers are sent once, and kept by the backend if Wirex is down, so a send
 * never has to be repeated by the user.
 */
export function WirexQuestionnaireScreen() {
  const router = useRouter();
  const { data, isLoading, isError, refetch } = useWirexQuestionnaire();
  const submit = useSubmitWirexQuestionnaire();
  const [answers, setAnswers] = useState<WirexQuestionnaireAnswers>({});
  const [showErrors, setShowErrors] = useState(false);
  const [refused, setRefused] = useState<Record<string, string>>({});
  const [sentState, setSentState] = useState<'submitted' | 'processing' | null>(null);

  const definition = data?.questionnaire;
  const state = sentState ?? data?.state;

  useEffect(() => {
    if (!definition || data?.state !== 'required') return;
    track(TRACKING_EVENTS.WIREX_QUESTIONNAIRE_VIEWED, { questionnaire_id: definition.id });
  }, [definition, data?.state]);

  const sections = useMemo(
    () => (definition ? visibleSections(definition, answers) : []),
    [definition, answers],
  );
  const errors = useMemo(
    () => (definition && data ? answerErrors(definition, answers, data.textMaxLength) : {}),
    [definition, data, answers],
  );
  const progress = definition ? answeredCount(definition, answers) : { answered: 0, total: 0 };

  const goToCard = () => router.replace(path.CARD_INFO);

  const edit = (next: WirexQuestionnaireAnswers) => {
    // The sent answers are fixed once the request is out: an edit now would be lost.
    if (submit.isPending || !definition) return;
    setAnswers(next);
    // Keep a refusal only for a question still on screen whose answer is unchanged.
    setRefused(current => {
      const onScreen = new Set<string>();
      for (const section of visibleSections(definition, next)) {
        for (const item of section.items) {
          const same =
            JSON.stringify(answers[section.id]?.[item.id] ?? []) ===
            JSON.stringify(next[section.id]?.[item.id] ?? []);
          if (same) onScreen.add(answerKey(section.id, item.id));
        }
      }
      return Object.fromEntries(Object.entries(current).filter(([key]) => onScreen.has(key)));
    });
  };

  const send = () => {
    if (!definition) return;
    if (Object.keys(errors).length > 0) {
      setShowErrors(true);
      return;
    }
    submit.mutate(
      { questionnaireId: definition.id, answers: visibleAnswers(definition, answers) },
      {
        onSuccess: result => {
          track(TRACKING_EVENTS.WIREX_QUESTIONNAIRE_SUBMITTED, {
            questionnaire_id: definition.id,
            state: result.state,
          });
          setSentState(result.state);
        },
        onError: error => {
          const code = error instanceof WirexQuestionnaireError ? error.code : undefined;
          track(TRACKING_EVENTS.WIREX_QUESTIONNAIRE_SUBMIT_FAILED, {
            questionnaire_id: definition.id,
            code: code ?? 'unknown',
          });
          if (error instanceof WirexQuestionnaireError && error.answerErrors.length > 0) {
            setRefused(serverErrors(error.answerErrors));
            setShowErrors(true);
            return;
          }
          if (code === 'WIREX_QUESTIONNAIRE_CHANGED') {
            // The questions changed since this screen loaded: load the new ones.
            // Refusals were for the old questions, so they go with the answers.
            setAnswers({});
            setRefused({});
            setShowErrors(false);
            void refetch();
          }
          void showError(error, {
            title: 'Answers not sent',
            tags: { type: 'wirex_questionnaire_submit' },
          });
        },
      },
    );
  };

  const header = (
    <View style={styles.header}>
      <BackButton onPress={goToCard} />
      <Text className="flex-1 text-[20px] font-semibold text-white" numberOfLines={1}>
        Card questions
      </Text>
    </View>
  );

  if (isLoading) {
    return (
      <PageLayout desktopOnly scrollable={false}>
        <View className="mx-auto w-full max-w-lg flex-1 px-6 pt-4">
          {header}
          <View style={styles.centered}>
            <ActivityIndicator color="#FFFFFF" />
          </View>
        </View>
      </PageLayout>
    );
  }

  if (isError || !data || !definition || state === 'submitted' || state === 'processing') {
    const done = state === 'submitted' || state === 'processing';
    // A sent answer outranks a failed refetch afterwards.
    const failed = isError && !done;
    const title = failed
      ? 'We couldn’t load the questions'
      : done
        ? 'Thanks, that’s everything'
        : 'Nothing to answer right now';
    const body = failed
      ? 'Check your connection and try again.'
      : state === 'submitted'
        ? 'Your answers are with Wirex. Your card keeps working as usual.'
        : state === 'processing'
          ? 'We’re sending your answers to Wirex. There’s nothing more you need to do.'
          : 'There are no questions for you at the moment.';
    return (
      <PageLayout desktopOnly scrollable={false}>
        <View className="mx-auto w-full max-w-lg flex-1 px-6">
          <View style={styles.doneContent}>
            {done ? (
              <Image
                source={getAsset('images/card-withdraw-success.svg')}
                style={styles.success}
                contentFit="contain"
              />
            ) : null}
            <Text className="text-center text-[26px] font-semibold leading-[32px] text-white">
              {title}
            </Text>
            <Text className="text-center text-[16px] leading-[22px] text-white/70">{body}</Text>
          </View>
          <View className="pb-6 pt-3">
            {failed ? (
              <Button
                variant="brand"
                className="mb-2 h-[54px] rounded-full"
                onPress={() => void refetch()}
              >
                <Text className="text-[17px] font-semibold text-black">Try again</Text>
              </Button>
            ) : null}
            <Button onPress={goToCard} className="h-[54px] rounded-full bg-white">
              <Text className="text-[17px] font-semibold text-black">Done</Text>
            </Button>
          </View>
        </View>
      </PageLayout>
    );
  }

  const shownErrors = showErrors ? { ...errors, ...refused } : refused;
  const hasErrors = Object.keys(shownErrors).length > 0;

  return (
    <PageLayout desktopOnly scrollable={false}>
      <KeyboardAvoidingView
        className="mx-auto w-full max-w-lg flex-1 px-6 pt-4"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {header}

        <ScrollView
          className="flex-1"
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.intro}>
            <Text className="text-[22px] font-semibold leading-[28px] text-white">
              {data.title}
            </Text>
            <Text className="text-[15px] leading-[21px] text-white/70">{data.body}</Text>
          </View>

          {sections.map(section => (
            <SectionBlock
              key={section.id}
              section={section}
              answers={answers}
              errors={shownErrors}
              textMaxLength={data.textMaxLength}
              onChange={edit}
            />
          ))}
        </ScrollView>

        <View className="pb-6 pt-3">
          {hasErrors ? (
            <Text className="pb-2 text-center text-sm text-red-400">
              Please check the questions marked in red.
            </Text>
          ) : (
            <Text className="pb-2 text-center text-[13px] text-white/50">
              {progress.answered} of {progress.total} answered
            </Text>
          )}
          <Button
            variant="brand"
            className="h-[54px] rounded-full"
            disabled={submit.isPending}
            onPress={send}
          >
            {submit.isPending ? (
              <ActivityIndicator color="#000000" />
            ) : (
              <Text className="text-[17px] font-semibold text-black">Send answers</Text>
            )}
          </Button>
        </View>
      </KeyboardAvoidingView>
    </PageLayout>
  );
}

function SectionBlock({
  section,
  answers,
  errors,
  textMaxLength,
  onChange,
}: {
  section: WirexQuestionnaireSection;
  answers: WirexQuestionnaireAnswers;
  errors: Record<string, string>;
  textMaxLength: number;
  onChange: (answers: WirexQuestionnaireAnswers) => void;
}) {
  // A one-question section titled like its question shows the title once.
  const showTitle = !!section.title && !(section.items.length === 1 && !section.items[0].title);
  return (
    <View style={styles.section}>
      {showTitle ? (
        <Text className="text-[15px] font-medium text-white/60">{section.title}</Text>
      ) : null}
      {section.description ? (
        <Text className="text-[13px] text-white/50">{section.description}</Text>
      ) : null}
      {section.items.map(item => (
        <Question
          key={item.id}
          sectionTitle={section.title}
          item={item}
          values={answers[section.id]?.[item.id] ?? []}
          error={errors[answerKey(section.id, item.id)]}
          textMaxLength={textMaxLength}
          onChoose={value => onChange(chooseOption(answers, section.id, item, value))}
          onType={text => onChange(typeAnswer(answers, section.id, item.id, text))}
        />
      ))}
    </View>
  );
}

function Question({
  sectionTitle,
  item,
  values,
  error,
  textMaxLength,
  onChoose,
  onType,
}: {
  sectionTitle: string;
  item: WirexQuestionnaireItem;
  values: string[];
  error?: string;
  textMaxLength: number;
  onChoose: (value: string) => void;
  onType: (text: string) => void;
}) {
  const label = item.title || sectionTitle || item.id;
  return (
    <View style={styles.question}>
      <View style={styles.questionTitle}>
        <Text className="flex-1 text-[17px] font-medium text-white">{label}</Text>
        {!item.required ? <Text className="text-[13px] text-white/40">Optional</Text> : null}
      </View>
      {item.description ? (
        <Text className="text-[13px] text-white/50">{item.description}</Text>
      ) : null}

      {item.type === 'text' || item.type === 'textArea' ? (
        <Input
          accessibilityLabel={label}
          value={values[0] ?? ''}
          onChangeText={onType}
          placeholder={item.placeholder || undefined}
          multiline={item.type === 'textArea'}
          maxLength={textMaxLength}
          className={item.type === 'textArea' ? 'h-28 py-3' : undefined}
          style={item.type === 'textArea' ? styles.textArea : undefined}
          error={Boolean(error)}
        />
      ) : item.type === 'selectDropdown' ? (
        <SelectField
          field={{
            label,
            options: item.options.map(option => ({ value: option.value, label: option.title })),
          }}
          value={values[0]}
          onChange={onChoose}
          error={Boolean(error)}
        />
      ) : (
        <View style={[styles.options, error ? styles.optionsError : null]}>
          {item.options.map((option, index) => {
            const selected = values.includes(option.value);
            const multiple = item.type === 'multiSelect';
            return (
              <View key={option.value}>
                {index > 0 ? <View style={styles.divider} /> : null}
                <Pressable
                  accessibilityRole={multiple ? 'checkbox' : 'radio'}
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={option.title}
                  onPress={() => onChoose(option.value)}
                  style={styles.option}
                >
                  <Text className="flex-1 text-[16px] text-white">{option.title}</Text>
                  {multiple ? (
                    <Checkbox checked={selected} onCheckedChange={() => onChoose(option.value)} />
                  ) : selected ? (
                    <RadioSelectedIcon />
                  ) : (
                    <RadioUnselectedIcon />
                  )}
                </Pressable>
              </View>
            );
          })}
        </View>
      )}

      {error ? <Text className="text-sm text-red-400">{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { gap: 28, paddingTop: 24, paddingBottom: 24 },
  intro: { gap: 8 },
  section: { gap: 12 },
  question: { gap: 10 },
  questionTitle: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  options: {
    backgroundColor: '#1C1C1C',
    borderRadius: 23,
    borderWidth: 1,
    borderColor: 'transparent',
    paddingHorizontal: 16,
    paddingVertical: 4,
  },
  optionsError: { borderColor: '#EF4444' },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  divider: { height: 1, backgroundColor: 'rgba(255,255,255,0.08)' },
  textArea: { textAlignVertical: 'top' },
  doneContent: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
  success: { width: 88, height: 88 },
});

export default WirexQuestionnaireScreen;
