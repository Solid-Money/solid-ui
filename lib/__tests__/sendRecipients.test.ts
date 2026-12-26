import { ADDRESSES } from '@/lib/config';
import { getRecentSendRecipients, isRecentSendActivity } from '@/lib/sendRecipients';
import { ActivityEvent, TransactionStatus, TransactionType } from '@/lib/types';

function send(
  address: string,
  timestamp: string,
  overrides: Partial<ActivityEvent> = {},
): ActivityEvent {
  return {
    clientTxId: `${address}-${timestamp}`,
    title: 'Send',
    timestamp,
    type: TransactionType.SEND,
    status: TransactionStatus.SUCCESS,
    amount: '1',
    symbol: 'USDC',
    toAddress: address,
    chainId: 1,
    ...overrides,
  };
}

describe('recent send recipients', () => {
  it('sorts by latest send, deduplicates casing and excludes failed or incoming transfers', () => {
    expect(
      getRecentSendRecipients(
        [
          send('0xAbC', '100'),
          send('0xdef', '300'),
          send('0xabc', '200'),
          send('0xfailed', '500', { status: TransactionStatus.FAILED }),
          send('0xincoming', '600', { type: TransactionType.RECEIVE }),
          send('', '700'),
        ],
        [],
      ).map(recipient => recipient.walletAddress),
    ).toEqual(['0xdef', '0xabc']);
  });

  it('matches saved contacts without case sensitivity and preserves unsaved recipients', () => {
    const dana = `0x${'ab'.repeat(20)}`;
    const unsaved = `0x${'de'.repeat(20)}`;
    expect(
      getRecentSendRecipients(
        [send(dana, '200'), send(unsaved, '100')],
        [
          {
            walletAddress: dana.toUpperCase().replace('0X', '0x'),
            name: 'Dana Lee',
            chainId: 8453,
          },
        ],
      ),
    ).toEqual([
      { walletAddress: dana, name: 'Dana Lee', chainId: 8453, saved: true, canSave: false },
      { walletAddress: unsaved, name: undefined, chainId: 1, saved: false, canSave: true },
    ]);
  });

  it('uses the receiving network for a cross-chain recipient', () => {
    expect(
      getRecentSendRecipients(
        [
          send('0xabc', '100', {
            type: TransactionType.CROSS_CHAIN_SEND,
            metadata: { dstChainId: 42161 },
          }),
        ],
        [],
      )[0].chainId,
    ).toBe(42161);
  });

  it('never offers a BridgePaymaster as a recipient, whatever the casing or chain', () => {
    // A bridge's Fuse leg is indexed as a plain send to the paymaster; it was
    // offered as the latest recipient and a Base send went to it.
    const recipients = getRecentSendRecipients(
      [
        send(ADDRESSES.fuse.bridgePaymasterAddress.toLowerCase(), '300', { chainId: 122 }),
        send(ADDRESSES.ethereum.bridgePaymasterAddress, '250', { chainId: 1 }),
        send('0xabc', '100'),
      ],
      [],
    );
    expect(recipients.map(recipient => recipient.walletAddress)).toEqual(['0xabc']);
  });
});

describe('isRecentSendActivity', () => {
  it('accepts a successful send to someone and rejects a paymaster leg', () => {
    expect(isRecentSendActivity(send('0xabc', '1'))).toBe(true);
    expect(isRecentSendActivity(send(ADDRESSES.fuse.bridgePaymasterAddress, '1'))).toBe(false);
  });
});

describe('recent recipients and address poisoning', () => {
  // A poisoner's zero-value transferFrom(victim, lookalike, 0) is indexed as
  // the victim's own send: it must not put the lookalike in Recent.
  const poisoned = send('0xb1e1e80b3c3c1ab6fbc6e7f1256bfe776fa97a81', '900', {
    clientTxId: 'webhook_0xpoison_3',
    amount: '0',
  });
  const indexedRealSend = send('0xindexed', '800', { clientTxId: 'blockscout_0xreal_1' });

  it('offers only sends the app made, by default', () => {
    expect(
      getRecentSendRecipients([poisoned, indexedRealSend, send('0xabc', '100')], []).map(
        recipient => recipient.walletAddress,
      ),
    ).toEqual(['0xabc']);
  });

  it('offers every successful send when the dashboard switches the rule off', () => {
    expect(
      getRecentSendRecipients([indexedRealSend, send('0xabc', '100')], [], {
        appRecentFromAppSendsOnly: false,
      }).map(recipient => recipient.walletAddress),
    ).toEqual(['0xindexed', '0xabc']);
  });

  it('offers to save only a recipient the app has paid, with the rule off', () => {
    const lookalike = '0xb1e1e80b3c3c1ab6fbc6e7f1256bfe776fa97a81';
    const paidByApp = `0x${'cd'.repeat(20)}`;
    // Paid by the app once, and also seen in an indexer row.
    const paidTwice = `0x${'ef'.repeat(20)}`;
    const recipients = getRecentSendRecipients(
      [
        poisoned,
        send(paidByApp, '700'),
        send(paidTwice, '600', { clientTxId: 'blockscout_0xboth_2' }),
        send(paidTwice, '500'),
      ],
      [],
      { appRecentFromAppSendsOnly: false },
    );
    expect(recipients.map(r => [r.walletAddress, r.canSave])).toEqual([
      [lookalike, false],
      [paidByApp, true],
      [paidTwice, true],
    ]);
  });
});
