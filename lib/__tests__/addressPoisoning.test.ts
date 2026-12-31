import {
  DEFAULT_ADDRESS_POISONING_APP_CONFIG,
  findImitatedAddress,
  formatAddress,
  isIndexerActivity,
  isLookalikeAddress,
  isPoisonedActivity,
  isZeroAmount,
  judgeRecipient,
  parseAddressPoisoningConfig,
  splitAddressForReview,
} from '@/lib/addressPoisoning';
import { isAppMadeSend, isTrustedRecentSend, knownRecipientAddresses } from '@/lib/sendRecipients';
import { ActivityEvent, TransactionStatus, TransactionType } from '@/lib/types';

// The pair from a real loss: the user paid REAL, a poisoner's zero-value
// transferFrom put FAKE in the history, and the next send went to FAKE.
const REAL = '0xb1e1f7807d802989eae36df7d919e119c1d47a81';
const FAKE = '0xb1e1e80b3c3c1ab6fbc6e7f1256bfe776fa97a81';
const OTHER = '0x1234567890abcdef1234567890abcdef12345678';

const USDC_BASE = '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913';
const FAKE_USDC = '0x1111111111111111111111111111111111111111';
const LISTED = new Set([`8453:${USDC_BASE}`]);

const config = DEFAULT_ADDRESS_POISONING_APP_CONFIG;

function activity(overrides: Partial<ActivityEvent> = {}): ActivityEvent {
  return {
    clientTxId: 'app-send-1',
    title: 'Send',
    timestamp: '100',
    type: TransactionType.SEND,
    status: TransactionStatus.SUCCESS,
    amount: '230',
    symbol: 'USDC',
    chainId: 8453,
    toAddress: REAL,
    metadata: { tokenAddress: USDC_BASE },
    ...overrides,
  };
}

describe('parseAddressPoisoningConfig', () => {
  it('falls back to the defaults for a missing or malformed answer', () => {
    expect(parseAddressPoisoningConfig(undefined)).toEqual(config);
    expect(parseAddressPoisoningConfig('nope')).toEqual(config);
  });

  it('takes valid fields and keeps the default for anything out of range or of the wrong type', () => {
    const parsed = parseAddressPoisoningConfig({
      lookalikePrefixLength: 4,
      lookalikeSuffixLength: 99,
      appAddressStartChars: '12',
      appRecentFromAppSendsOnly: false,
      appNewRecipientWarning: 'yes',
    });
    expect(parsed.lookalikePrefixLength).toBe(4);
    expect(parsed.lookalikeSuffixLength).toBe(config.lookalikeSuffixLength);
    expect(parsed.appAddressStartChars).toBe(config.appAddressStartChars);
    expect(parsed.appRecentFromAppSendsOnly).toBe(false);
    expect(parsed.appNewRecipientWarning).toBe(true);
  });

  it('never asks for a confirmation when the warning is off', () => {
    const parsed = parseAddressPoisoningConfig({
      appLookalikeWarning: false,
      appLookalikeRequiresConfirmation: true,
    });
    expect(parsed.appLookalikeRequiresConfirmation).toBe(false);
  });
});

describe('lookalike addresses', () => {
  it('catches the real pair at the default 3 + 4 and at 4 + 4', () => {
    expect(isLookalikeAddress(FAKE, REAL, 3, 4)).toBe(true);
    expect(isLookalikeAddress(FAKE, REAL, 4, 4)).toBe(true);
    expect(isLookalikeAddress(FAKE.toUpperCase().replace('0X', '0x'), REAL, 3, 4)).toBe(true);
  });

  it('is never a lookalike of itself, of a different address, or of a non-address', () => {
    expect(isLookalikeAddress(REAL, REAL, 3, 4)).toBe(false);
    expect(isLookalikeAddress(OTHER, REAL, 3, 4)).toBe(false);
    expect(isLookalikeAddress('vitalik.eth', REAL, 3, 4)).toBe(false);
    // Five shared leading characters are asked for; the pair shares four.
    expect(isLookalikeAddress(FAKE, REAL, 5, 4)).toBe(false);
  });

  it('names the address imitated, and a known recipient imitates nothing', () => {
    expect(findImitatedAddress(FAKE, [OTHER, REAL], 3, 4)).toBe(REAL);
    expect(findImitatedAddress(FAKE, [OTHER], 3, 4)).toBeNull();
    expect(findImitatedAddress(FAKE, [REAL, FAKE], 3, 4)).toBeNull();
  });
});

describe('address display', () => {
  it('shows the configured characters on each side', () => {
    expect(formatAddress(REAL, config)).toBe('0xb1e1f780…c1d47a81');
    expect(formatAddress(REAL, { appAddressStartChars: 6, appAddressEndChars: 4 })).toBe(
      '0xb1e1…7a81',
    );
    expect(formatAddress('0xabc', config)).toBe('0xabc');
  });

  it('splits an address around the middle a lookalike gets wrong', () => {
    const { start, middle, end } = splitAddressForReview(REAL, config);
    expect(start + middle + end).toBe(REAL);
    expect(start).toBe('0xb1e1f780');
    expect(end).toBe('c1d47a81');
  });
});

describe('activity rows', () => {
  it('tells indexer rows from sends the app made', () => {
    expect(isIndexerActivity(activity({ clientTxId: 'webhook_0xabc_1' }))).toBe(true);
    expect(isIndexerActivity(activity({ clientTxId: 'blockscout_0xabc_1' }))).toBe(true);
    expect(isIndexerActivity(activity({ metadata: { source: 'webhook' } }))).toBe(true);
    expect(isIndexerActivity(activity())).toBe(false);
  });

  it('reads zero only when every digit is 0', () => {
    expect(['0', '0.0', '000', '.0', 0].every(isZeroAmount)).toBe(true);
    expect(['', 'abc', '0.0001', '1', undefined, null].some(isZeroAmount)).toBe(false);
  });

  it('hides indexer zero-value transfers and fake-token sends, and nothing the app made', () => {
    const zeroIn = activity({
      clientTxId: 'webhook_1',
      type: TransactionType.RECEIVE,
      amount: '0',
    });
    const zeroOut = activity({ clientTxId: 'webhook_2', amount: '0', toAddress: FAKE });
    const fakeUsdcSend = activity({
      clientTxId: 'blockscout_3',
      toAddress: FAKE,
      metadata: { tokenAddress: FAKE_USDC },
    });
    const realIndexedSend = activity({ clientTxId: 'webhook_4' });
    const appZeroSend = activity({ amount: '0' });

    expect(isPoisonedActivity(zeroIn, LISTED, config)).toBe(true);
    expect(isPoisonedActivity(zeroOut, LISTED, config)).toBe(true);
    expect(isPoisonedActivity(fakeUsdcSend, LISTED, config)).toBe(true);
    expect(isPoisonedActivity(realIndexedSend, LISTED, config)).toBe(false);
    expect(isPoisonedActivity(appZeroSend, LISTED, config)).toBe(false);
    // No list to judge by (it failed to load): never hide on the token.
    expect(isPoisonedActivity(fakeUsdcSend, null, config)).toBe(false);
  });

  it('follows the dashboard switches', () => {
    const off = { ...config, filterZeroValueTransfers: false, filterUnlistedSends: false };
    const zeroOut = activity({ clientTxId: 'webhook_2', amount: '0' });
    const fakeUsdcSend = activity({
      clientTxId: 'webhook_3',
      metadata: { tokenAddress: FAKE_USDC },
    });
    expect(isPoisonedActivity(zeroOut, LISTED, off)).toBe(false);
    expect(isPoisonedActivity(fakeUsdcSend, LISTED, off)).toBe(false);
  });

  it('counts only sends the app made toward Recent, unless switched off', () => {
    const appSend = activity();
    const indexedSend = activity({ clientTxId: 'webhook_9', toAddress: FAKE, amount: '0' });
    expect(isAppMadeSend(appSend)).toBe(true);
    expect(isAppMadeSend(indexedSend)).toBe(false);
    expect(isAppMadeSend(activity({ deleted: true }))).toBe(false);
    expect(isTrustedRecentSend(indexedSend, config)).toBe(false);
    expect(isTrustedRecentSend(indexedSend, { appRecentFromAppSendsOnly: false })).toBe(true);
  });
});

describe('recipient check', () => {
  const known = knownRecipientAddresses(
    [activity(), activity({ clientTxId: 'webhook_1', toAddress: FAKE, amount: '0' })],
    [{ walletAddress: OTHER.toUpperCase().replace('0X', '0x') }],
  );

  it('knows contacts and app-made sends, not indexer rows', () => {
    expect([...known].sort()).toEqual([OTHER, REAL].sort());
  });

  it('warns and asks to confirm for a lookalike', () => {
    expect(judgeRecipient(FAKE, known, config)).toEqual({
      isKnown: false,
      imitates: REAL,
      showLookalikeWarning: true,
      requiresConfirmation: true,
      showNewRecipientNote: false,
    });
  });

  it('notes a new recipient, and says nothing about a known one', () => {
    const fresh = '0x9999999999999999999999999999999999999999';
    expect(judgeRecipient(fresh, known, config)).toMatchObject({
      isKnown: false,
      imitates: null,
      showNewRecipientNote: true,
    });
    expect(judgeRecipient(REAL, known, config)).toMatchObject({
      isKnown: true,
      showLookalikeWarning: false,
      showNewRecipientNote: false,
    });
  });

  it('follows the dashboard switches', () => {
    expect(
      judgeRecipient(FAKE, known, { ...config, appLookalikeRequiresConfirmation: false }),
    ).toMatchObject({ showLookalikeWarning: true, requiresConfirmation: false });
    expect(
      judgeRecipient(FAKE, known, {
        ...config,
        appLookalikeWarning: false,
        appLookalikeRequiresConfirmation: false,
      }),
    ).toMatchObject({ imitates: REAL, showLookalikeWarning: false, requiresConfirmation: false });
    // A stricter threshold the pair does not meet.
    expect(judgeRecipient(FAKE, known, { ...config, lookalikePrefixLength: 5 })).toMatchObject({
      imitates: null,
      showNewRecipientNote: true,
    });
  });
});
