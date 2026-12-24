import {
  companyErrors,
  companyFieldError,
  companyFormValues,
  draftCompany,
  EMPTY_COMPANY,
  normalizeCompany,
} from '@/lib/utils/businessPreorder';

const VOLUMES = ['Under $10k', '$10k–$50k'];

const complete = {
  name: 'Acme Labs Ltd.',
  countryCode: 'gb',
  registrationNumber: '12 34 5678',
  website: '',
  contactName: '  Jane   Doe ',
  contactEmail: 'Jane@Acme.com ',
  monthlyVolume: 'Under $10k',
  useCase: 'Paying contractors',
};

describe('business pre-order company form', () => {
  it('normalizes the way the server does', () => {
    expect(normalizeCompany(complete)).toEqual({
      ...complete,
      countryCode: 'GB',
      registrationNumber: '12345678',
      contactName: 'Jane Doe',
      contactEmail: 'jane@acme.com',
    });
  });

  it('accepts a complete form without a website', () => {
    expect(companyErrors(complete, VOLUMES)).toEqual({});
  });

  it('requires every field but the website', () => {
    expect(Object.keys(companyErrors(EMPTY_COMPANY, VOLUMES)).sort()).toEqual(
      [
        'contactEmail',
        'contactName',
        'countryCode',
        'monthlyVolume',
        'name',
        'registrationNumber',
        'useCase',
      ].sort(),
    );
  });

  it('checks formats', () => {
    expect(companyFieldError('website', 'acme.com', VOLUMES)).toBeDefined();
    expect(companyFieldError('website', 'https://acme.com', VOLUMES)).toBeUndefined();
    expect(companyFieldError('registrationNumber', 'AB12', VOLUMES)).toBeDefined();
    expect(companyFieldError('countryCode', 'XX', VOLUMES)).toBeDefined();
    expect(companyFieldError('contactEmail', 'jane@', VOLUMES)).toBeDefined();
    expect(companyFieldError('monthlyVolume', 'Lots', VOLUMES)).toBeDefined();
    expect(companyFieldError('name', 'A', VOLUMES)).toBeDefined();
  });

  it('drafts only the fields that are filled in and well formed', () => {
    expect(
      draftCompany(
        { ...EMPTY_COMPANY, name: 'Acme', website: 'acme', contactEmail: 'jane@' },
        VOLUMES,
      ),
    ).toEqual({ name: 'Acme' });
  });

  it('starts from what is saved, or the account email', () => {
    expect(companyFormValues(undefined, 'me@solid.xyz').contactEmail).toBe('me@solid.xyz');
    expect(
      companyFormValues({ name: 'Acme', contactEmail: 'ops@acme.com' }, 'me@solid.xyz'),
    ).toMatchObject({ name: 'Acme', contactEmail: 'ops@acme.com', website: '' });
  });
});
