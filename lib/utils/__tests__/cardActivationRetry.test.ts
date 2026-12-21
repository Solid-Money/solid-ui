/// <reference types="jest" />
import { format } from 'date-fns';

import {
  blocksCardActivation,
  describeAutomaticRetry,
  isActivationFailureRetryable,
} from '@/lib/utils/cardActivationRetry';

import type { CardActivationFailure } from '@/lib/types';

const NOW = new Date('2026-12-21T12:00:00.000Z');

const nameError = (overrides: Partial<CardActivationFailure> = {}): CardActivationFailure => ({
  code: 'MISSING_VERIFIED_NAME',
  reason: 'We could not read your full name from your identity check.',
  terminal: true,
  ...overrides,
});

describe('isActivationFailureRetryable', () => {
  it('retries an issuer outage even when the stored row calls it terminal', () => {
    expect(isActivationFailureRetryable(nameError({ code: 'ISSUER_DECLINED' }))).toBe(true);
  });

  it('does not retry a terminal name error', () => {
    expect(isActivationFailureRetryable(nameError())).toBe(false);
    expect(blocksCardActivation(nameError())).toBe(true);
  });
});

describe('describeAutomaticRetry', () => {
  it('says when activation reopens by itself', () => {
    const retryAt = '2026-12-23T14:05:00.000Z';
    const line = describeAutomaticRetry(nameError({ retryAt }), NOW);
    expect(line).toBe(
      `We’ll reopen card activation automatically on ${format(
        new Date(retryAt),
        "MMM d 'at' h:mm a",
      )} so you can try again.`,
    );
  });

  it('says it is being checked once the time has passed', () => {
    expect(describeAutomaticRetry(nameError({ retryAt: '2026-12-21T11:00:00.000Z' }), NOW)).toBe(
      'We’re checking this again now — this page updates itself.',
    );
  });

  it('says nothing when the server named no time, or one it cannot read', () => {
    expect(describeAutomaticRetry(nameError(), NOW)).toBeNull();
    expect(describeAutomaticRetry(nameError({ retryAt: null }), NOW)).toBeNull();
    expect(describeAutomaticRetry(nameError({ retryAt: 'soon' }), NOW)).toBeNull();
    expect(describeAutomaticRetry(undefined, NOW)).toBeNull();
  });

  it('says nothing for a failure the screen already offers a retry for', () => {
    expect(
      describeAutomaticRetry(
        nameError({ terminal: false, retryAt: '2026-12-23T14:05:00.000Z' }),
        NOW,
      ),
    ).toBeNull();
  });
});
