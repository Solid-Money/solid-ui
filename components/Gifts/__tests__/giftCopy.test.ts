import { bonusTeaser, giftRowCopy, senderBonusLine } from '@/components/Gifts/giftCopy';

import type { GiftConfig, SentGift } from '@/lib/gifts/types';

const BONUS: GiftConfig['bonus'] = {
  enabled: true,
  paidTo: 'both',
  bonusUsd: 5,
  senderBonusUsd: 5,
  minPacketUsd: 10,
  purchaseWindowDays: 30,
};
const NOW = new Date('2026-12-25T12:00:00');
const GIFT: SentGift = {
  id: '1',
  depositIndex: 285,
  symbol: 'USDC',
  amountUsd: 25,
  theme: 'christmas',
  message: 'Merry Christmas',
  status: 'claimed',
  createdAt: '2026-12-20T12:00:00',
  claimedAt: '2026-12-21T12:00:00',
};
const withBonus = (status: NonNullable<SentGift['senderBonus']>['status']): SentGift => ({
  ...GIFT,
  senderBonus: { status, bonusUsd: 5, expiresAt: '2027-01-20T12:00:00' },
});

describe('the bonus, said to the sender', () => {
  it('follows who is paid', () => {
    expect(senderBonusLine(BONUS, false)).toContain('you both get $5 in FUSE');
    expect(senderBonusLine({ ...BONUS, senderBonusUsd: 3 }, false)).toContain('you get $3');
    expect(senderBonusLine({ ...BONUS, paidTo: 'recipient' }, true)).toMatch(
      /^they get \$5 in FUSE .*within 30 days/,
    );
    expect(bonusTeaser(BONUS)).toEqual({ amount: '$5', isBoth: true });
    expect(bonusTeaser({ ...BONUS, paidTo: 'recipient' })?.isBoth).toBe(false);
  });

  it('says nothing while bonuses are off', () => {
    expect(senderBonusLine({ ...BONUS, enabled: false }, true)).toBeNull();
    expect(bonusTeaser({ ...BONUS, bonusUsd: 0 })).toBeNull();
  });
});

describe('giftRowCopy', () => {
  it('names where each gift stands', () => {
    const label = (status: SentGift['status']) => giftRowCopy({ ...GIFT, status }, NOW).chip.label;
    expect(label('active')).toBe('Waiting');
    expect(label('claimed')).toBe('Opened');
    expect(label('opened')).toBe('Opened');
    expect(label('reclaimed')).toBe('Taken back');
  });

  it('follows the sender’s bonus through to its payment', () => {
    expect(giftRowCopy(GIFT, NOW).note).toBeUndefined();
    expect(giftRowCopy(withBonus('credited'), NOW).note?.text).toContain('26 days left');
    expect(giftRowCopy(withBonus('paying'), NOW).note?.text).toContain('on its way');
    expect(giftRowCopy(withBonus('paid'), NOW).note).toEqual({
      text: '+$5.00 in FUSE paid',
      isGood: true,
    });
    expect(giftRowCopy(withBonus('expired'), NOW).note?.isGood).toBe(false);
    expect(giftRowCopy({ ...GIFT, bonusRefusal: 'existing_user' }, NOW).note?.text).toContain(
      'already had a Solid account',
    );
  });
});
