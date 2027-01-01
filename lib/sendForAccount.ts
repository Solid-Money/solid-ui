import { withRefreshToken } from '@/lib/utils';
import { useUserStore } from '@/store/useUserStore';

/** The user switched accounts before the request went out; nothing was sent. */
export class AccountChangedError extends Error {
  constructor() {
    super('The account changed before the request was sent');
    this.name = 'AccountChangedError';
  }
}

/** The account selected right now, read outside React. */
const selectedUserIdNow = () => useUserStore.getState().users.find(user => user.selected)?.userId;

/**
 * `request`, sent only while `account`, the one it was started for, is still
 * the selected account. The API helpers read the selected account's token as
 * each attempt goes out, and a token refresh repeats the attempt, so the check
 * runs inside every attempt, in the same tick as the token is read: a request
 * never goes out for one account with another account's token.
 *
 * On web the session cookie, not this tab's selection, says who is signed in,
 * and another tab can switch it; so `request` is given the account to name in
 * the request (`X-Expected-Account`), and the server refuses it for any other.
 */
export const sendForAccount = <T>(
  account: string | null | undefined,
  request: (account: string) => Promise<T>,
): Promise<T> =>
  withRefreshToken(() =>
    account && selectedUserIdNow() === account
      ? request(account)
      : Promise.reject(new AccountChangedError()),
  );
