/// <reference types="jest" />

import { cardSplitNoticeText } from '@/lib/utils/cardSplitNotice';

const dollars = (usd: number) => `$${usd.toFixed(2)}`;

/** T-496: $110.56 on Fuse and $9.17 on Base. Available to spend is $110.56. */
describe('cardSplitNoticeText', () => {
  const split = {
    stranded: { amount: '9.17', currency: 'usd' as const },
    largest_network: 'Fuse',
    other_networks: [{ network: 'Base', amount: '9.17', currency: 'usd' as const }],
  };

  it('says where the rest is and why it is not in the figure', () => {
    expect(cardSplitNoticeText(split, dollars)).toBe(
      "$9.17 more is on Base. A card payment is paid from one network, so it isn't included in Available to spend.",
    );
  });

  it('formats the amount in the display currency it is given', () => {
    expect(cardSplitNoticeText(split, usd => `€${(usd / 1.1).toFixed(2)}`)).toMatch(/^€8\.34 more/);
  });

  it('names every other network', () => {
    expect(
      cardSplitNoticeText(
        {
          ...split,
          other_networks: [
            { network: 'Base', amount: '5', currency: 'usd' },
            { network: 'Arbitrum', amount: '4.17', currency: 'usd' },
          ],
        },
        dollars,
      ),
    ).toContain('more is on Base and Arbitrum.');
  });

  it('says nothing without a split, or with one it cannot read', () => {
    expect(cardSplitNoticeText(undefined, dollars)).toBeNull();
    expect(
      cardSplitNoticeText({ ...split, stranded: { amount: 'x', currency: 'usd' } }, dollars),
    ).toBeNull();
    expect(cardSplitNoticeText({ ...split, other_networks: [] }, dollars)).toBeNull();
  });
});
