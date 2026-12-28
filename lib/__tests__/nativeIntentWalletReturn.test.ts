import { redirectSystemPath } from '@/app/+native-intent';
import {
  resetWalletTopUpReturnForTests,
  takeWalletTopUpReturn,
  WALLET_TOPUP_RETURN_URL,
} from '@/lib/walletTopUpReturn';

/**
 * The Google Pay checkout's return link opens no screen: the top-up screen that
 * launched the checkout is still open underneath, and reads the link from there.
 */

jest.mock('@/lib/gifts/incomingLink', () => ({ captureGiftUrl: (path: string) => path }));

beforeEach(() => resetWalletTopUpReturnForTests());

const link = `${WALLET_TOPUP_RETURN_URL}?estimation_id=est-1&outcome=completed`;

it('keeps the return link for the top-up screen and leaves the router where it is', () => {
  expect(redirectSystemPath({ path: link, initial: false })).toBe('');
  expect(takeWalletTopUpReturn('est-1')).toEqual({ estimationId: 'est-1', outcome: 'completed' });
});

it('opens home when the link started the app', () => {
  expect(redirectSystemPath({ path: link, initial: true })).toBe('/');
});
