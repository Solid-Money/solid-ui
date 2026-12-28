import { z } from 'zod';

import { COUNTRIES } from '@/constants/countries';

import type { BusinessPreorderCompany } from '@/lib/types/business-preorder';

/**
 * The company form's rules, the same as the accounts service applies
 * (`SaveBusinessPreorderDetailsDto`), so the form says what is wrong before
 * a request is refused for it.
 */
const COMPANY_NAME = /^[A-Za-z0-9&.,'’\-/() :+#]{2,100}$/;
const REGISTRATION_NUMBER = /^[A-Z0-9-]{6,15}$/;
const WEBSITE = /^https?:\/\/[^\s/$.?#][^\s]*\.[^\s]{2,}$/i;
const COUNTRY_CODES = new Set(COUNTRIES.map(country => country.code));

export const USE_CASE_MAX_LENGTH = 1000;

export type CompanyField = keyof BusinessPreorderCompany;

export type CompanyFormValues = Record<CompanyField, string>;

export const EMPTY_COMPANY: CompanyFormValues = {
  name: '',
  countryCode: '',
  registrationNumber: '',
  website: '',
  contactName: '',
  contactEmail: '',
  monthlyVolume: '',
  useCase: '',
};

/** What each field becomes before it is checked and sent. */
export function normalizeCompany(values: CompanyFormValues): CompanyFormValues {
  const oneLine = (value: string) => value.trim().replace(/\s+/g, ' ');
  return {
    name: oneLine(values.name),
    countryCode: values.countryCode.trim().toUpperCase(),
    registrationNumber: values.registrationNumber.replace(/\s+/g, '').toUpperCase(),
    website: values.website.trim(),
    contactName: oneLine(values.contactName),
    contactEmail: values.contactEmail.trim().toLowerCase(),
    monthlyVolume: values.monthlyVolume.trim(),
    useCase: values.useCase.trim(),
  };
}

/** Why a field's (normalized) value cannot be sent; undefined when it can. Empty is allowed here. */
export function companyFieldError(
  field: CompanyField,
  value: string,
  volumeOptions: string[],
): string | undefined {
  if (!value) return undefined;
  switch (field) {
    case 'name':
      return COMPANY_NAME.test(value)
        ? undefined
        : "Use 2 to 100 letters, numbers, spaces or & . , ' - / ( ) : + #";
    case 'countryCode':
      return COUNTRY_CODES.has(value) ? undefined : 'Choose the country of registration';
    case 'registrationNumber':
      return REGISTRATION_NUMBER.test(value) ? undefined : 'Use 6 to 15 letters, numbers or dashes';
    case 'website':
      return value.length <= 200 && WEBSITE.test(value)
        ? undefined
        : 'Enter the full address, starting with https://';
    case 'contactName':
      return value.length <= 100 ? undefined : 'Keep it under 100 characters';
    case 'contactEmail':
      return z.email().safeParse(value).success ? undefined : 'Enter an email address';
    case 'monthlyVolume':
      return volumeOptions.includes(value) ? undefined : 'Choose an expected monthly volume';
    case 'useCase':
      return value.length <= USE_CASE_MAX_LENGTH
        ? undefined
        : `Keep it under ${USE_CASE_MAX_LENGTH} characters`;
  }
}

/** Every field but the website must be filled in to send. */
export const REQUIRED_COMPANY_FIELDS: CompanyField[] = [
  'name',
  'countryCode',
  'registrationNumber',
  'contactName',
  'contactEmail',
  'monthlyVolume',
  'useCase',
];

/** The problems that stop the form being sent, per field. */
export function companyErrors(
  values: CompanyFormValues,
  volumeOptions: string[],
): Partial<Record<CompanyField, string>> {
  const normalized = normalizeCompany(values);
  const errors: Partial<Record<CompanyField, string>> = {};
  for (const field of Object.keys(normalized) as CompanyField[]) {
    const value = normalized[field];
    if (!value && REQUIRED_COMPANY_FIELDS.includes(field)) {
      errors[field] = 'Required';
      continue;
    }
    const error = companyFieldError(field, value, volumeOptions);
    if (error) errors[field] = error;
  }
  return errors;
}

/**
 * The fields of a draft that can be saved now: filled in and well formed.
 * A draft is saved as it is typed, so a half-typed field is left out rather
 * than refusing the whole save.
 */
export function draftCompany(
  values: CompanyFormValues,
  volumeOptions: string[],
): BusinessPreorderCompany {
  const normalized = normalizeCompany(values);
  const draft: BusinessPreorderCompany = {};
  for (const field of Object.keys(normalized) as CompanyField[]) {
    const value = normalized[field];
    if (value && !companyFieldError(field, value, volumeOptions)) draft[field] = value;
  }
  return draft;
}

/** The form's starting values from what is saved. */
export function companyFormValues(
  company: BusinessPreorderCompany | undefined,
  fallbackEmail?: string,
): CompanyFormValues {
  return {
    ...EMPTY_COMPANY,
    ...Object.fromEntries(
      Object.entries(company ?? {}).filter(([, value]) => typeof value === 'string'),
    ),
    contactEmail: company?.contactEmail ?? fallbackEmail ?? '',
  };
}
