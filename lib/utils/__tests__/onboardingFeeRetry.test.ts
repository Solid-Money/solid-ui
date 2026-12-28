import { OnboardingFeeProduct } from '@/lib/types';
import {
  clearPendingPayment,
  describePaymentError,
  describePaymentFailure,
  getPendingPayment,
  setPendingPayment,
} from '@/lib/utils/onboardingFeeRetry';

const CARD = OnboardingFeeProduct.RAIN_CARD;
const VIRTUAL_ACCOUNT = OnboardingFeeProduct.RAIN_VIRTUAL_ACCOUNT;

const PAYMENT = { transactionHash: `0x${'a'.repeat(64)}`, chainId: 122 };

const ALICE = `0x${'1'.repeat(40)}`;
const BOB = `0x${'2'.repeat(40)}`;

/** A rejection shaped like the one the API client throws. */
const httpError = (status: number, message?: string): Response =>
  new Response(message ? JSON.stringify({ message }) : 'not json', {
    status,
    headers: { 'content-type': 'application/json' },
  });

afterEach(() => {
  for (const account of [ALICE, BOB]) {
    clearPendingPayment(account, CARD);
    clearPendingPayment(account, VIRTUAL_ACCOUNT);
  }
});

describe('pending payments', () => {
  it('remembers a payment so a retry confirms it instead of resending', () => {
    setPendingPayment(ALICE, CARD, PAYMENT);

    expect(getPendingPayment(ALICE, CARD)).toEqual(PAYMENT);
  });

  it('keeps the card fee and the virtual-account fee apart', () => {
    // Both are $10 to the same treasury, so a single shared slot would let one
    // payment settle both products.
    setPendingPayment(ALICE, CARD, PAYMENT);

    expect(getPendingPayment(ALICE, VIRTUAL_ACCOUNT)).toBeUndefined();
  });

  it("never offers one account another account's payment", () => {
    // A session can switch accounts. The next account must not be asked to
    // confirm a payment it did not make — the server refuses it, and that
    // refusal would drop the first account's record.
    setPendingPayment(ALICE, CARD, PAYMENT);

    expect(getPendingPayment(BOB, CARD)).toBeUndefined();

    clearPendingPayment(BOB, CARD);
    expect(getPendingPayment(ALICE, CARD)).toEqual(PAYMENT);
  });

  it('matches the same Safe whatever the address case', () => {
    // Hex letters, so the checksummed and lowercase forms really differ.
    const lower = `0x${'abcdef'.repeat(6)}abcd`;
    const checksummed = `0x${lower.slice(2).toUpperCase()}`;
    expect(checksummed).not.toBe(lower);

    setPendingPayment(checksummed, CARD, PAYMENT);
    expect(getPendingPayment(lower, CARD)).toEqual(PAYMENT);

    clearPendingPayment(lower, CARD);
    expect(getPendingPayment(checksummed, CARD)).toBeUndefined();
  });

  it('forgets a payment once it is credited', () => {
    setPendingPayment(ALICE, CARD, PAYMENT);
    clearPendingPayment(ALICE, CARD);

    expect(getPendingPayment(ALICE, CARD)).toBeUndefined();
  });

  it('has nothing pending before anything is paid', () => {
    expect(getPendingPayment(ALICE, CARD)).toBeUndefined();
  });
});

describe('describePaymentFailure', () => {
  it('keeps the payment pending when the server errors', async () => {
    // The money moved; the server failed to say so. Dropping it here is what
    // charges the user a second time.
    const { retryable } = await describePaymentFailure(httpError(503));

    expect(retryable).toBe(true);
  });

  it.each([408, 429])('keeps it pending on %i', async status => {
    const { retryable } = await describePaymentFailure(httpError(status));

    expect(retryable).toBe(true);
  });

  it('drops the payment when the server rejects it', async () => {
    // A 400 is a decision, not an outage. Retrying it forever would strand the
    // user on a transaction that will never be accepted.
    const { retryable } = await describePaymentFailure(
      httpError(400, 'That transaction did not pay the setup fee'),
    );

    expect(retryable).toBe(false);
  });

  it('keeps it pending when the request never reached the server', async () => {
    const { retryable } = await describePaymentFailure(new Error('Network request failed'));

    expect(retryable).toBe(true);
  });

  it('surfaces the server’s own reason', async () => {
    const { message } = await describePaymentFailure(
      httpError(409, 'That payment has already been used'),
    );

    expect(message).toBe('That payment has already been used');
  });
});

describe('describePaymentError', () => {
  it('falls back to a generic line when the body is unreadable', async () => {
    await expect(describePaymentError(httpError(500))).resolves.toBe(
      'Something went wrong paying the setup fee. Please try again.',
    );
  });

  it('says nothing when the user cancelled the signing prompt', async () => {
    await expect(describePaymentError(new Error('User cancelled the request'))).resolves.toBe('');
  });
});
