import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Redirect, router } from 'expo-router';

import { BusinessPreorderLayout } from '@/components/BusinessPreorder/BusinessPreorderLayout';
import { Footnote, PrimaryButton } from '@/components/BusinessPreorder/BusinessPreorderParts';
import { SelectField } from '@/components/Send/Cashout/CashoutDetailsForm';
import Input from '@/components/ui/input';
import { Text } from '@/components/ui/text';
import { COUNTRIES } from '@/constants/countries';
import { path } from '@/constants/path';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { useMyBusinessPreorder, useSaveBusinessPreorderDetails } from '@/hooks/useBusinessPreorder';
import useUser from '@/hooks/useUser';
import { track } from '@/lib/analytics';
import { normalizeErrorAsync } from '@/lib/errors';
import {
  companyErrors,
  type CompanyField,
  companyFieldError,
  type CompanyFormValues,
  companyFormValues,
  draftCompany,
  normalizeCompany,
  USE_CASE_MAX_LENGTH,
} from '@/lib/utils/businessPreorder';

import type { BusinessPreorderCompany, MyBusinessPreorder } from '@/lib/types/business-preorder';

/** How long typing pauses before a draft is saved. */
const DRAFT_DELAY_MS = 1200;

const COUNTRY_OPTIONS = COUNTRIES.map(country => ({ value: country.code, label: country.name }));

const Field = ({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) => (
  <View className="gap-2">
    <Text className="text-[15px] text-white/60">{label}</Text>
    {children}
    {error ? <Text className="text-sm text-red-400">{error}</Text> : null}
  </View>
);

const back = () => (router.canGoBack() ? router.back() : router.replace(path.BUSINESS_PREORDER));

/**
 * The company's details (Figma "3 · Company details"), in the formats the
 * card provider asks for at verification. Saved as a draft as they are typed,
 * until they are sent; after that, only Continue saves, so a pre-order whose
 * details were sent never holds half an edit.
 */
export default function BusinessPreorderCompanyScreen() {
  const { data, isLoading } = useMyBusinessPreorder();

  if (isLoading) {
    return (
      <BusinessPreorderLayout title="Your company">
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color="#94F27F" />
        </View>
      </BusinessPreorderLayout>
    );
  }

  if (!data?.preorder || data.preorder.status === 'refunded') {
    return <Redirect href={path.BUSINESS_PREORDER} />;
  }

  return <CompanyForm data={data} />;
}

function CompanyForm({ data }: { data: MyBusinessPreorder }) {
  const { user } = useUser();
  const preorder = data.preorder!;
  const options = data.monthlyVolumeOptions;
  const alreadySent = Boolean(preorder.detailsSubmittedAt);
  const save = useSaveBusinessPreorderDetails();

  const [values, setValues] = useState<CompanyFormValues>(() =>
    companyFormValues(preorder.company, user?.email),
  );
  const [touched, setTouched] = useState<Partial<Record<CompanyField, boolean>>>({});
  const [showAll, setShowAll] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [draftFailed, setDraftFailed] = useState(false);

  const errors = useMemo(() => companyErrors(values, options), [values, options]);
  const canSend = Object.keys(errors).length === 0;

  // A field's own format problem shows once it has been left; "Required"
  // only after Continue was pressed.
  const errorFor = (field: CompanyField) => {
    const normalized = normalizeCompany(values)[field];
    if (showAll) return errors[field];
    return touched[field] ? companyFieldError(field, normalized, options) : undefined;
  };

  const set = (field: CompanyField) => (value: string) => {
    setValues(current => ({ ...current, [field]: value }));
    setSubmitError(null);
  };
  const leave = (field: CompanyField) => () =>
    setTouched(current => ({ ...current, [field]: true }));

  // Drafts: what is well formed so far, a moment after typing stops. One
  // request at a time: when it lands, anything changed meanwhile is saved
  // next, so the saved draft always catches up with the screen. Leaving the
  // form saves what is still pending. Sending waits for the request in flight
  // and ends drafts (the server refuses a draft once the details are sent, too).
  const savedDraft = useRef(JSON.stringify(draftCompany(values, options)));
  const wantedDraft = useRef<{ serialized: string; draft: BusinessPreorderCompany } | null>(null);
  const draftInFlight = useRef<Promise<void> | null>(null);
  const sending = useRef(false);
  const sent = useRef(false);
  const { mutateAsync } = save;

  const saveDraft = useCallback(() => {
    const wanted = wantedDraft.current;
    if (alreadySent || sending.current || sent.current || draftInFlight.current) return;
    if (!wanted || wanted.serialized === savedDraft.current) return;
    const request = mutateAsync({ ...wanted.draft, submit: false })
      .then(
        () => {
          savedDraft.current = wanted.serialized;
          setDraftFailed(false);
          return true;
        },
        () => {
          setDraftFailed(true);
          return false;
        },
      )
      .then(saved => {
        draftInFlight.current = null;
        if (saved) saveDraft();
      });
    draftInFlight.current = request;
  }, [alreadySent, mutateAsync]);

  useEffect(() => {
    if (alreadySent) return;
    const draft = draftCompany(values, options);
    wantedDraft.current = { serialized: JSON.stringify(draft), draft };
    if (wantedDraft.current.serialized === savedDraft.current) return;
    const timer = setTimeout(saveDraft, DRAFT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [alreadySent, options, saveDraft, values]);

  // Back, or the screen closing for any other reason, saves the pending draft.
  useEffect(() => () => saveDraft(), [saveDraft]);

  const handleContinue = async () => {
    setShowAll(true);
    if (!canSend) return;
    sending.current = true;
    setSubmitError(null);
    try {
      await draftInFlight.current;
      const normalized = normalizeCompany(values);
      await mutateAsync({
        ...Object.fromEntries(Object.entries(normalized).filter(([, value]) => value !== '')),
        submit: true,
      });
      sent.current = true;
      // The server sends the first submission to Amplitude itself, so only an
      // edit goes there from here; Firebase and GTM get every one.
      track(
        TRACKING_EVENTS.BUSINESS_PREORDER_DETAILS_SUBMITTED,
        {
          country: normalized.countryCode,
          monthly_volume: normalized.monthlyVolume,
          has_website: Boolean(normalized.website),
          edit: alreadySent,
        },
        { amplitude: alreadySent },
      );
      back();
    } catch (error) {
      const { serverMessage } = await normalizeErrorAsync(error);
      setSubmitError(serverMessage ?? 'We couldn’t save your details. Please try again.');
    } finally {
      sending.current = false;
    }
  };

  const busy = save.isPending && sending.current;

  return (
    <BusinessPreorderLayout
      title="Your company"
      onBack={back}
      avoidKeyboard
      footer={
        <View className="gap-3 pt-3">
          <PrimaryButton label="Continue" onPress={handleContinue} loading={busy} />
          {submitError ? (
            <Footnote tone="error">{submitError}</Footnote>
          ) : showAll && !canSend ? (
            <Footnote tone="error">Fill in the fields marked above.</Footnote>
          ) : alreadySent ? (
            <Footnote>Your changes are saved when you press Continue.</Footnote>
          ) : draftFailed ? (
            <Footnote>We couldn’t save your draft. Your details are kept on this screen.</Footnote>
          ) : (
            <Footnote>Saved as you go. You can finish later.</Footnote>
          )}
        </View>
      }
    >
      <Text className="text-[15px] leading-[21px] text-white/60">
        We use these details to verify your company.
      </Text>

      <View className="gap-4">
        <Field label="Company name" error={errorFor('name')}>
          <Input
            accessibilityLabel="Company name"
            value={values.name}
            onChangeText={set('name')}
            onBlur={leave('name')}
            placeholder="Legal name of the company"
            autoCapitalize="words"
            maxLength={100}
            error={Boolean(errorFor('name'))}
          />
        </Field>

        <Field label="Country of registration" error={errorFor('countryCode')}>
          <SelectField
            field={{ label: 'Country of registration', options: COUNTRY_OPTIONS }}
            value={values.countryCode || undefined}
            onChange={value => {
              set('countryCode')(value);
              leave('countryCode')();
            }}
            error={Boolean(errorFor('countryCode'))}
          />
        </Field>

        <Field label="Registration number" error={errorFor('registrationNumber')}>
          <Input
            accessibilityLabel="Registration number"
            value={values.registrationNumber}
            onChangeText={set('registrationNumber')}
            onBlur={leave('registrationNumber')}
            placeholder="Company number"
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={20}
            error={Boolean(errorFor('registrationNumber'))}
          />
        </Field>

        <Field label="Website" error={errorFor('website')}>
          <Input
            accessibilityLabel="Website"
            value={values.website}
            onChangeText={set('website')}
            onBlur={leave('website')}
            placeholder="https://"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            maxLength={200}
            error={Boolean(errorFor('website'))}
          />
        </Field>

        <Field label="Contact person" error={errorFor('contactName')}>
          <Input
            accessibilityLabel="Contact person"
            value={values.contactName}
            onChangeText={set('contactName')}
            onBlur={leave('contactName')}
            placeholder="Full name"
            autoCapitalize="words"
            autoComplete="name"
            maxLength={100}
            error={Boolean(errorFor('contactName'))}
          />
        </Field>

        <Field label="Contact email" error={errorFor('contactEmail')}>
          <Input
            accessibilityLabel="Contact email"
            value={values.contactEmail}
            onChangeText={set('contactEmail')}
            onBlur={leave('contactEmail')}
            placeholder="name@company.com"
            autoCapitalize="none"
            autoComplete="email"
            autoCorrect={false}
            keyboardType="email-address"
            maxLength={200}
            error={Boolean(errorFor('contactEmail'))}
          />
        </Field>

        <Field label="Expected monthly volume" error={errorFor('monthlyVolume')}>
          <SelectField
            field={{
              label: 'Expected monthly volume',
              options: options.map(option => ({ value: option, label: option })),
            }}
            value={values.monthlyVolume || undefined}
            onChange={value => {
              set('monthlyVolume')(value);
              leave('monthlyVolume')();
            }}
            error={Boolean(errorFor('monthlyVolume'))}
          />
        </Field>

        <Field label="What will you use the account for?" error={errorFor('useCase')}>
          <Input
            accessibilityLabel="What will you use the account for?"
            value={values.useCase}
            onChangeText={set('useCase')}
            onBlur={leave('useCase')}
            placeholder="For example: paying contractors, holding treasury, team cards"
            multiline
            maxLength={USE_CASE_MAX_LENGTH}
            className="h-28 py-3"
            style={{ textAlignVertical: 'top' }}
            error={Boolean(errorFor('useCase'))}
          />
        </Field>
      </View>
    </BusinessPreorderLayout>
  );
}
