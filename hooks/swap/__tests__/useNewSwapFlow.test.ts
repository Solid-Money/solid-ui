import { useNewSwapFlow } from '@/hooks/swap/useNewSwapFlow';

let mockDevBuild = false;
let mockAccess = { hasFeature: false, ready: true, isError: false };

jest.mock('@/lib/config', () => ({
  get isDevFeatureEnabled() {
    return mockDevBuild;
  },
}));
jest.mock('@/hooks/useFeatureAccess', () => ({
  useFeatureAccess: (feature: string) =>
    feature === 'swap' ? mockAccess : { hasFeature: false, ready: true, isError: false },
}));

describe('useNewSwapFlow', () => {
  beforeEach(() => {
    mockDevBuild = false;
    mockAccess = { hasFeature: true, ready: true, isError: false };
  });

  it('gives a production user the new form once the server says so', () => {
    expect(useNewSwapFlow()).toBe(true);
  });

  it('gives the new form while the feature-access answer is still out', () => {
    mockAccess = { hasFeature: false, ready: false, isError: false };
    expect(useNewSwapFlow()).toBe(true);
  });

  it('gives the new form when the feature-access request fails', () => {
    mockAccess = { hasFeature: false, ready: true, isError: true };
    expect(useNewSwapFlow()).toBe(true);
  });

  it('keeps the current form only when the server answers no', () => {
    mockAccess = { hasFeature: false, ready: true, isError: false };
    expect(useNewSwapFlow()).toBe(false);
  });

  it('gives everyone on qa and preview builds the new one', () => {
    mockDevBuild = true;
    mockAccess = { hasFeature: false, ready: true, isError: false };
    expect(useNewSwapFlow()).toBe(true);
  });
});
