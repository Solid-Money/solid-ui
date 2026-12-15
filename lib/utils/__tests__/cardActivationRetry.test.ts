import {
  blocksCardActivation,
  isActivationFailureRetryable,
  isOtherProviderCardRefusal,
  OTHER_PROVIDER_CARD_CODE,
} from '@/lib/utils/cardActivationRetry';

describe('isOtherProviderCardRefusal', () => {
  it('recognises the coded refusal', () => {
    const error = Object.assign(new Error('Your account already has a card'), {
      status: 409,
      code: OTHER_PROVIDER_CARD_CODE,
    });
    expect(isOtherProviderCardRefusal(error)).toBe(true);
  });

  it.each([
    ['another 409', Object.assign(new Error('x'), { status: 409, code: 'RAIN_BALANCE_REMAINING' })],
    ['an uncoded error', new Error('You already have a rain card.')],
    ['nothing', undefined],
    ['a string', 'OTHER_PROVIDER_CARD'],
  ])('ignores %s', (_, error) => {
    expect(isOtherProviderCardRefusal(error)).toBe(false);
  });
});

describe('the recorded OTHER_PROVIDER_CARD failure', () => {
  const failure = {
    code: OTHER_PROVIDER_CARD_CODE,
    reason: 'Your account already has a card from another card issuer.',
    terminal: true,
  };

  it('offers no retry, since another tap is refused the same way', () => {
    expect(isActivationFailureRetryable(failure)).toBe(false);
    expect(blocksCardActivation(failure)).toBe(true);
  });
});
