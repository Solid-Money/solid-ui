import {
  captureGiftUrl,
  forgetCapturedGift,
  getCapturedGift,
  parseGiftUrl,
  stripGiftSecret,
  subscribeCapturedGift,
} from '@/lib/gifts/incomingLink';

const SECRET = 'a1'.repeat(32);
const LINK = `https://app.solid.xyz/gift/285#${SECRET}`;

describe('parseGiftUrl', () => {
  it('reads the gift a link opens', () => {
    expect(parseGiftUrl(LINK)).toEqual({ index: 285, secret: SECRET });
    expect(parseGiftUrl(`/gift/285#${SECRET}`)).toEqual({ index: 285, secret: SECRET });
  });

  it('puts up with what sharing does to a link', () => {
    const gift = { index: 285, secret: SECRET };
    expect(parseGiftUrl(`https://app.solid.xyz/gift/285/#${SECRET}`)).toEqual(gift);
    expect(parseGiftUrl(`https://app.solid.xyz/gift/285?utm_source=x#${SECRET}`)).toEqual(gift);
    expect(parseGiftUrl(`https://app.solid.xyz/gift/285#0x${SECRET.toUpperCase()}`)).toEqual(gift);
  });

  it('refuses a link that was cut short or runs on', () => {
    expect(parseGiftUrl(LINK.slice(0, -1))).toBeNull();
    expect(parseGiftUrl(`${LINK}a`)).toBeNull();
    expect(parseGiftUrl('https://app.solid.xyz/gift/285')).toBeNull();
    expect(parseGiftUrl(`https://app.solid.xyz/invite/285#${SECRET}`)).toBeNull();
  });
});

describe('stripGiftSecret', () => {
  it('leaves nothing after the #, even of a link cut short', () => {
    expect(stripGiftSecret(LINK)).toBe('https://app.solid.xyz/gift/285');
    expect(stripGiftSecret(LINK.slice(0, -20))).toBe('https://app.solid.xyz/gift/285');
    expect(stripGiftSecret(`Open ${LINK} now`)).toBe('Open https://app.solid.xyz/gift/285 now');
  });

  it('leaves other URLs alone', () => {
    expect(stripGiftSecret('https://app.solid.xyz/earn#top')).toBe(
      'https://app.solid.xyz/earn#top',
    );
  });
});

describe('captureGiftUrl', () => {
  it('keeps the gift, tells listeners, and answers the URL without its secret', () => {
    const listener = jest.fn();
    const unsubscribe = subscribeCapturedGift(listener);

    expect(captureGiftUrl(LINK)).toBe('https://app.solid.xyz/gift/285');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(getCapturedGift(285)).toEqual({ index: 285, secret: SECRET });
    expect(getCapturedGift(286)).toBeNull();

    forgetCapturedGift(285);
    expect(getCapturedGift(285)).toBeNull();
    unsubscribe();
  });
});
