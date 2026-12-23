import {
  captureWalletTopUpReturn,
  isWalletTopUpReturnUrl,
  parseWalletTopUpReturn,
  resetWalletTopUpReturnForTests,
  subscribeWalletTopUpReturn,
  takeWalletTopUpReturn,
  WALLET_TOPUP_RETURN_URL,
} from '@/lib/walletTopUpReturn';

/**
 * The link Wirex's Google Pay checkout page sends Android users back with.
 */

beforeEach(() => resetWalletTopUpReturnForTests());

describe('isWalletTopUpReturnUrl', () => {
  it.each([
    WALLET_TOPUP_RETURN_URL,
    `${WALLET_TOPUP_RETURN_URL}?estimation_id=est-1&outcome=completed`,
    `${WALLET_TOPUP_RETURN_URL}#x`,
    `${WALLET_TOPUP_RETURN_URL}/`,
  ])('accepts %s', url => expect(isWalletTopUpReturnUrl(url)).toBe(true));

  it.each([
    `${WALLET_TOPUP_RETURN_URL}-other`,
    'https://app.solid.xyz.evil.example/wallet-return',
    'https://app.solid.xyz/rewards',
    'solid://wallet-return',
  ])('refuses %s, which only looks like it', url =>
    expect(isWalletTopUpReturnUrl(url)).toBe(false),
  );
});

describe('parseWalletTopUpReturn', () => {
  it('reads the estimation and what the page says happened', () => {
    expect(
      parseWalletTopUpReturn(`${WALLET_TOPUP_RETURN_URL}?estimation_id=est%2D1&outcome=pending`),
    ).toEqual({ estimationId: 'est-1', outcome: 'pending' });
  });

  it('drops an outcome outside Wirex list, and anything in the fragment', () => {
    expect(
      parseWalletTopUpReturn(
        `${WALLET_TOPUP_RETURN_URL}?estimation_id=est-1&outcome=paid#outcome=completed`,
      ),
    ).toEqual({ estimationId: 'est-1' });
  });

  it('reads nothing from the bare link', () => {
    expect(parseWalletTopUpReturn(WALLET_TOPUP_RETURN_URL)).toEqual({});
  });
});

describe('the kept return link', () => {
  const link = `${WALLET_TOPUP_RETURN_URL}?estimation_id=est-1&outcome=completed`;

  it('is offered to whoever listens, and kept for the screen that asks later', () => {
    const listener = jest.fn();
    const unsubscribe = subscribeWalletTopUpReturn(listener);
    captureWalletTopUpReturn(link);
    unsubscribe();

    expect(listener).toHaveBeenCalledWith({ estimationId: 'est-1', outcome: 'completed' });
    expect(takeWalletTopUpReturn('est-1')).toEqual({ estimationId: 'est-1', outcome: 'completed' });
  });

  it('is read once', () => {
    captureWalletTopUpReturn(link);
    takeWalletTopUpReturn('est-1');

    expect(takeWalletTopUpReturn('est-1')).toBeNull();
  });

  it('is not handed to another top-up', () => {
    captureWalletTopUpReturn(link);

    expect(takeWalletTopUpReturn('est-2')).toBeNull();
    expect(takeWalletTopUpReturn('est-1')).not.toBeNull();
  });

  it('stops reaching a listener that unsubscribed', () => {
    const listener = jest.fn();
    subscribeWalletTopUpReturn(listener)();
    captureWalletTopUpReturn(link);

    expect(listener).not.toHaveBeenCalled();
  });
});
