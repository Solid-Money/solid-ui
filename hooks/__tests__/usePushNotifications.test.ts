import { path } from '@/constants/path';
import { TRACKING_EVENTS } from '@/constants/tracking-events';

// The hook pulls in expo-notifications, firebase messaging and the API client
// at import time. None of that is involved in routing or attribution, which is
// what these tests are about.
jest.mock('expo-notifications', () => ({
  addNotificationResponseReceivedListener: jest.fn(),
  getLastNotificationResponse: jest.fn(),
}));
jest.mock('@react-native-firebase/messaging', () => () => ({ onTokenRefresh: jest.fn() }));
jest.mock('@/lib/api', () => ({ registerPushToken: jest.fn() }));
jest.mock('@/lib/registerForPushNotifications', () => ({
  registerForPushNotificationsAsync: jest.fn(),
  pushDeviceInfo: jest.fn(() => ({})),
}));
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));
// Both zustand stores the hook imports persist through MMKV, whose native
// module does not exist in this environment. The in-memory stub is enough:
// these tests are about which screen a push opens.
// Sentry ships ESM the jest-expo preset does not transform, and the attribution
// store imports it at module scope.
jest.mock('@sentry/react-native', () => ({
  addBreadcrumb: jest.fn(),
  captureException: jest.fn(),
  captureMessage: jest.fn(),
}));
jest.mock('@/lib/mmvkStorage', () => ({
  __esModule: true,
  default: () => {
    const store = new Map<string, string>();
    return {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    };
  },
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { __testing } = require('@/hooks/usePushNotifications');
const { getNotificationRoute, routeForLink, handleNotificationResponse, resetHandledResponses } =
  __testing;

const BASE = 'https://app.solid.xyz';
const link = (p: string) => `${BASE}${p}`;

describe('routeForLink', () => {
  it.each([
    ['/', path.HOME],
    ['/card', path.CARD_INFO],
    ['/card/activate', path.CARD_ACTIVATE],
    ['/card/main-currency', path.CARD_MAIN_CURRENCY],
    ['/savings', path.SAVINGS],
    ['/activity', path.ACTIVITY],
    ['/referral', path.REFERRAL],
    ['/rewards', path.REWARDS],
    ['/rewards/benefits', path.REWARDS_BENEFITS],
    ['/rewards/ai-api', path.AI_API],
    ['/rewards/refer', path.REFER],
    ['/rewards/refer/invites', path.REFER_INVITES],
    ['/savings/fuse', path.SAVINGS_FUSE],
    ['/earn', path.EARN],
    ['/support', path.SUPPORT],
  ])('maps %s to its screen', (p, expected) => {
    expect(routeForLink(link(p))).toEqual(expected);
  });

  describe('paths whose query picks the destination', () => {
    const ID = '000000000000000000000001';

    it('opens the savings vault a link names', () => {
      expect(routeForLink(link('/savings?vault=eur&utm_medium=push'))).toEqual({
        pathname: '/savings',
        params: { vault: 'eur' },
      });
    });

    it('opens the savings screen for a vault it does not know', () => {
      expect(routeForLink(link('/savings?vault=doge'))).toEqual(path.SAVINGS);
    });

    describe('an AI API limit push', () => {
      const KEY_ID = '65f1a2b3c4d5e6f7a8b9c0d1';

      it('opens that key’s limit, passing on only the key and the view', () => {
        expect(
          routeForLink(
            link(
              `/rewards/ai-api?key=${KEY_ID}&view=limit&utm_source=ai_api_limit_warning&utm_medium=push&utm_campaign=ai_api`,
            ),
          ),
        ).toEqual({ pathname: '/rewards/ai-api', params: { key: KEY_ID, view: 'limit' } });
      });

      it('opens the key without a view it does not know', () => {
        expect(routeForLink(link(`/rewards/ai-api?key=${KEY_ID}&view=delete`))).toEqual({
          pathname: '/rewards/ai-api',
          params: { key: KEY_ID },
        });
      });

      it.each([
        ['a key that is not an id', '/rewards/ai-api?key=../../card&view=limit'],
        ['a key one character short', `/rewards/ai-api?key=${KEY_ID.slice(1)}&view=limit`],
        ['a view without a key', '/rewards/ai-api?view=limit'],
      ])('opens the AI API screen alone for %s', (_label, p) => {
        expect(routeForLink(link(p))).toEqual(path.AI_API);
      });
    });

    it('opens What’s New on the page a campaign chose, passing on only those params', () => {
      expect(
        routeForLink(link(`/?whatsNew=${ID}&whatsNewStep=2&utm_source=x_a&utm_campaign=x`)),
      ).toEqual({ pathname: '/', params: { whatsNew: ID, whatsNewStep: '2' } });
    });

    it.each([
      ['/?deposit=open', { deposit: 'open' }],
      ['/?deposit=cash', { deposit: 'cash' }],
      ['/?spendMode=open', { spendMode: 'open' }],
    ])('opens %s over Home', (p, params) => {
      expect(routeForLink(link(p))).toEqual({ pathname: '/', params });
    });

    it('opens plain Home for Home params it cannot read', () => {
      expect(routeForLink(link('/?deposit=crypto&screen=card-info'))).toEqual(path.HOME);
      expect(routeForLink(link('/?whatsNew=not-an-id'))).toEqual(path.HOME);
    });
  });

  it('ignores the campaign query', () => {
    expect(
      routeForLink(link('/card?utm_source=card_not_used_1&utm_medium=push&utm_campaign=x')),
    ).toEqual(path.CARD_INFO);
  });

  it('tolerates a trailing slash, as the Brevo CTAs write it', () => {
    expect(routeForLink(link('/rewards/?utm_source=rewards_idle'))).toEqual(path.REWARDS);
  });

  it('treats ?referral=open as the referral sheet, not the rewards screen', () => {
    expect(routeForLink(link('/rewards?referral=open&utm_medium=push'))).toEqual(
      path.REFERRAL_PROGRAM,
    );
  });

  it('opens any other in-app path the way a Universal Link would', () => {
    // An admin can point an automated nudge at a screen this map does not
    // list; it opens without an app release, keeping its own params but not
    // the campaign's.
    expect(routeForLink(link('/coins'))).toEqual('/coins');
    expect(routeForLink(link('/deposit?method=bank&utm_source=deposit_sepa'))).toEqual({
      pathname: '/deposit',
      params: { method: 'bank' },
    });
  });

  it('refuses the screens a push must never open by path', () => {
    expect(routeForLink(link('/settings/delete-account'))).toBeUndefined();
    expect(routeForLink(link('/signup'))).toBeUndefined();
    expect(routeForLink(link('/recovery'))).toBeUndefined();
    expect(routeForLink(link('/card/3ds/abc'))).toBeUndefined();
  });

  it('returns nothing for a link it cannot read, rather than guessing', () => {
    expect(routeForLink(link('/a b'))).toBeUndefined();
    expect(routeForLink('not a url')).toBeUndefined();
    expect(routeForLink(undefined)).toBeUndefined();
  });

  it('refuses a long path with a bad character at once, without backtracking', () => {
    const started = Date.now();
    expect(routeForLink(link(`/${'a'.repeat(5000)} b`))).toBeUndefined();
    expect(routeForLink(link(`/x/${'a'.repeat(5000)}/`))).toEqual(`/x/${'a'.repeat(5000)}`);
    expect(Date.now() - started).toBeLessThan(500);
  });

  describe('host allowlist', () => {
    it('accepts the hosts that serve our Universal Links', () => {
      expect(routeForLink('https://app.solid.xyz/card')).toEqual(path.CARD_INFO);
      expect(routeForLink('https://solid.xyz/rewards')).toEqual(path.REWARDS);
    });

    it.each([
      ['a foreign host', 'https://malicious.com/card'],
      // The ones a substring check would wave through.
      ['a lookalike suffix', 'https://app.solid.xyz.evil.com/card'],
      ['a lookalike prefix', 'https://notapp.solid.xyz/card'],
      ['our host in the userinfo', 'https://app.solid.xyz@evil.com/card'],
      ['our host in the path', 'https://evil.com/app.solid.xyz/card'],
      ['our host in the query', 'https://evil.com/card?x=app.solid.xyz'],
    ])('refuses to route %s', (_label, url) => {
      expect(routeForLink(url)).toBeUndefined();
    });

    it('refuses a non-http scheme pointed at a known host', () => {
      // The backend only ever emits https; a custom-scheme link reaching here
      // did not come from it.
      expect(routeForLink('javascript://app.solid.xyz/card')).toBeUndefined();
    });
  });
});

describe('getNotificationRoute', () => {
  describe('a card closed for going unused', () => {
    it('opens the card screen by its link', () => {
      expect(
        getNotificationRoute({
          type: 'card-closed-dormant',
          link: link('/card?utm_source=card_closed_dormant&utm_medium=push'),
        }),
      ).toEqual(path.CARD_INFO);
    });

    it('still opens the card screen when the link cannot be read', () => {
      expect(
        getNotificationRoute({ type: 'card-closed-dormant', link: 'https://example.com/card' }),
      ).toEqual(path.CARD_INFO);
    });
  });

  describe('pushes carrying a deep link', () => {
    it('sends a lifecycle push where its link points, not home', () => {
      // The regression this whole change exists for: every lifecycle type used
      // to fall through to `default` and open the home screen.
      expect(
        getNotificationRoute({
          type: 'kyc-approved',
          link: link('/card?utm_source=id_verified_your_card_is_ready&utm_medium=push'),
        }),
      ).toEqual(path.CARD_INFO);

      expect(
        getNotificationRoute({
          type: 'deposit-nurture',
          stage: '1',
          link: link('/savings?utm_source=you_are_officially_earning&utm_medium=push'),
        }),
      ).toEqual(path.SAVINGS);

      expect(
        getNotificationRoute({
          type: 'first-payment',
          link: link('/activity?utm_source=first_payment_done&utm_medium=push'),
        }),
      ).toEqual(path.ACTIVITY);
    });

    it('follows the link for a referral push that asks for a card', () => {
      expect(
        getNotificationRoute({
          type: 'referral-signup',
          link: link('/card?utm_source=referral_signup&utm_medium=push'),
        }),
      ).toEqual(path.CARD_INFO);
    });

    it('opens Main currency for the EURC-arrived push, which links the card for older builds', () => {
      expect(
        getNotificationRoute({
          type: 'deposit-completed',
          fix: 'turn_on_euro',
          link: link('/card?utm_source=eurc_arrived_euro_spending_off&utm_medium=push'),
        }),
      ).toEqual(path.CARD_MAIN_CURRENCY);
    });

    it('opens the bank deposit the push is about, ahead of its Activity link', () => {
      expect(
        getNotificationRoute({
          type: 'deposit-completed',
          nudge_key: 'deposit-completed-bank',
          clientTxId: 'wirex_bank_deposit_ea6fbc2c-b8da-4a7b-99d1-6a2220352d02',
          link: link('/activity?utm_source=deposit_completed_bank&utm_medium=push'),
        }),
      ).toEqual('/activity/wirex_bank_deposit_ea6fbc2c-b8da-4a7b-99d1-6a2220352d02');
    });

    it('opens the Apple Pay / Google Pay top-up the push is about, ahead of its Activity link', () => {
      expect(
        getNotificationRoute({
          type: 'deposit-completed',
          nudge_key: 'deposit-completed-topup',
          clientTxId: 'wirex_wallet_topup_3f2b9c1e-7d4a-4c8e-9b1f-0a2d6e5c4b3a',
          link: link('/activity?utm_source=deposit_completed_topup&utm_medium=push'),
        }),
      ).toEqual('/activity/wirex_wallet_topup_3f2b9c1e-7d4a-4c8e-9b1f-0a2d6e5c4b3a');
    });

    it('sends the EURC-arrived variant of a bank deposit push to Main currency', () => {
      expect(
        getNotificationRoute({
          type: 'deposit-completed',
          fix: 'turn_on_euro',
          clientTxId: 'wirex_bank_deposit_ea6fbc2c-b8da-4a7b-99d1-6a2220352d02',
          link: link('/card?utm_source=eurc_arrived_euro_spending_off&utm_medium=push'),
        }),
      ).toEqual(path.CARD_MAIN_CURRENCY);
    });

    it.each([
      ['an on-chain receive', 'blockscout_8453_0xabc_incoming'],
      ['a malformed bank deposit id', 'wirex_bank_deposit_../settings'],
      ['a malformed top-up id', 'wirex_wallet_topup_../settings'],
      ['another Wirex row', 'wirex_wallet_withdrawal_ea6fbc2c'],
    ])('follows the link for a deposit push on %s', (_label, clientTxId) => {
      expect(
        getNotificationRoute({
          type: 'deposit-completed',
          clientTxId,
          link: link('/activity?utm_source=deposit_completed_wallet&utm_medium=push'),
        }),
      ).toEqual(path.ACTIVITY);
    });

    it('keeps a decline push with the same fix on its receipt', () => {
      expect(
        getNotificationRoute({
          type: 'card-transaction',
          transactionId: 'tx-1',
          fix: 'turn_on_euro',
        }),
      ).not.toEqual(path.CARD_MAIN_CURRENCY);
    });

    it('still opens the referral sheet where that is what the link says', () => {
      expect(
        getNotificationRoute({
          type: 'referral-qualified-referrer',
          link: link('/rewards?referral=open&utm_medium=push'),
        }),
      ).toEqual(path.REFERRAL_PROGRAM);
    });

    it('sends a portal campaign push where its variant points', () => {
      expect(
        getNotificationRoute({
          type: 'campaign-euro_yield_nov-b',
          link: link('/?deposit=cash&utm_source=euro_yield_nov_b&utm_medium=push'),
        }),
      ).toEqual({ pathname: '/', params: { deposit: 'cash' } });

      expect(
        getNotificationRoute({
          type: 'campaign-test',
          link: link('/savings?vault=eur&utm_source=test_a&utm_medium=push'),
        }),
      ).toEqual({ pathname: '/savings', params: { vault: 'eur' } });
    });

    it('opens the limit of the key an AI API limit push is about', () => {
      const keyId = '65f1a2b3c4d5e6f7a8b9c0d1';
      expect(
        getNotificationRoute({
          type: 'ai_api_limit_warning',
          keyId,
          link: link(
            `/rewards/ai-api?key=${keyId}&view=limit&utm_source=ai_api_limit_warning&utm_medium=push`,
          ),
        }),
      ).toEqual({ pathname: '/rewards/ai-api', params: { key: keyId, view: 'limit' } });
    });
  });

  describe('transaction pushes, which have no link', () => {
    it('opens the transaction a spend push is about', () => {
      const route = getNotificationRoute({
        type: 'card-transaction',
        status: 'approved',
        transactionId: 'tx_1',
        utm_medium: 'push',
      });
      // The activity detail route, with the `card-` prefix that tells a card row
      // from a wallet one.
      expect(route).toBe('/activity/card-tx_1');
    });

    it('falls back to the card when a decline has no transaction', () => {
      expect(getNotificationRoute({ type: 'card-transaction', status: 'declined' })).toEqual(
        path.CARD_INFO,
      );
    });

    it('takes the transaction id over any link on a 3DS challenge', () => {
      const route = getNotificationRoute({
        type: 'card-3ds',
        transactionId: 'tx_3ds',
        link: link('/'),
      });
      expect(JSON.stringify(route)).toContain('tx_3ds');
    });
  });

  describe('pushes sent before links existed', () => {
    it.each([
      ['referral-inactive', path.REFERRAL_PROGRAM],
      ['rewards-subscription-saved', path.REWARDS_BENEFITS],
      ['rewards-using-card', path.CARD_INFO],
      ['rewards-fuse-vault', path.SAVINGS_FUSE],
      ['rewards-tier-reached', path.REWARDS],
      ['ai_api_limit_reached', path.AI_API],
      ['ai_api_paused', path.AI_API],
      ['tier_balance_unlocked', path.REWARDS_BENEFITS],
      ['tier_balance_grace_started', path.REWARDS_BENEFITS],
      ['tier_balance_grace_cleared', path.REWARDS_BENEFITS],
      ['tier_balance_ended', path.REWARDS_BENEFITS],
      ['tier_refund', path.ACTIVITY],
    ])('still routes %s on its type', (type, expected) => {
      expect(getNotificationRoute({ type })).toEqual(expected);
    });

    it('opens the tier benefits for a Hold in Earn push, whatever form its link takes', () => {
      expect(
        getNotificationRoute({
          type: 'tier_balance_grace_started',
          link: link('/rewards/benefits'),
        }),
      ).toEqual(path.REWARDS_BENEFITS);
      // The bare path the backend may send: unreadable as a URL, so the type decides.
      expect(
        getNotificationRoute({ type: 'tier_balance_grace_started', link: '/rewards/benefits' }),
      ).toEqual(path.REWARDS_BENEFITS);
    });

    it('opens Activity for a membership refund, whatever form its link takes', () => {
      expect(getNotificationRoute({ type: 'tier_refund', link: link('/activity') })).toEqual(
        path.ACTIVITY,
      );
      expect(getNotificationRoute({ type: 'tier_refund', link: '/activity' })).toEqual(
        path.ACTIVITY,
      );
    });

    it('opens the support chat for a support reply, whatever its link', () => {
      expect(getNotificationRoute({ type: 'support_message' })).toEqual(path.SUPPORT);
      expect(getNotificationRoute({ type: 'support_message', link: 'solid://support' })).toEqual(
        path.SUPPORT,
      );
      expect(getNotificationRoute({ type: 'support_message', link: link('/support') })).toEqual(
        path.SUPPORT,
      );
    });

    it('falls back to home for an unrecognised type', () => {
      expect(getNotificationRoute({ type: 'something-new' })).toEqual(path.HOME);
      expect(getNotificationRoute(undefined)).toEqual(path.HOME);
    });

    it('uses the type when the link is unreadable', () => {
      expect(getNotificationRoute({ type: 'rewards-idle', link: 'garbage' })).toEqual(path.REWARDS);
    });

    it('ignores a link from a host we do not serve, rather than following it', () => {
      // Falls through to the type switch, which is the pre-link behaviour.
      expect(
        getNotificationRoute({ type: 'rewards-idle', link: 'https://malicious.com/card' }),
      ).toEqual(path.REWARDS);
      // A lifecycle type has no branch there, so it lands on home — the safe
      // default, not the screen the foreign path asked for.
      expect(
        getNotificationRoute({ type: 'kyc-approved', link: 'https://malicious.com/card' }),
      ).toEqual(path.HOME);
    });
  });
});

/** The shape expo-notifications hands a tap handler, reduced to what we read. */
const responseFor = (identifier: string, data: Record<string, string>) => ({
  notification: { request: { identifier, content: { data } } },
});

/**
 * The same tap on iOS, for a push sent through FCM: `content.data` is null and
 * the data keys sit in the APNs payload on `trigger.payload`.
 */
const iosResponseFor = (identifier: string, data: Record<string, string>) => ({
  notification: {
    request: {
      identifier,
      content: { data: null },
      trigger: {
        type: 'push',
        payload: { aps: { sound: 'default' }, 'gcm.message_id': '1', ...data },
      },
    },
  },
});

describe('handleNotificationResponse', () => {
  beforeEach(() => resetHandledResponses());

  const spend = { type: 'card-transaction', status: 'approved', transactionId: 'tx_1' };

  it('routes a tap to the screen its payload names', () => {
    const navigate = jest.fn();

    handleNotificationResponse(responseFor('n1', spend), navigate);

    expect(navigate).toHaveBeenCalledWith('/activity/card-tx_1');
  });

  describe('on iOS', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { track } = require('@/lib/analytics');

    beforeEach(() => track.mockClear());

    it('opens the transaction a spend push is about, not home', () => {
      const navigate = jest.fn();

      handleNotificationResponse(iosResponseFor('n1', spend), navigate);

      expect(navigate).toHaveBeenCalledWith('/activity/card-tx_1');
    });

    it('follows the deep link a lifecycle push carries', () => {
      const navigate = jest.fn();

      handleNotificationResponse(
        iosResponseFor('n1', {
          type: 'kyc-approved',
          link: link('/card?utm_source=id_verified_your_card_is_ready&utm_medium=push'),
        }),
        navigate,
      );

      expect(navigate).toHaveBeenCalledWith(path.CARD_INFO);
    });

    it('records the automated nudge and version the push came from', () => {
      handleNotificationResponse(
        iosResponseFor('n-nudge', {
          type: 'no-deposit-reminder',
          stage: '1',
          nudge_key: 'no-deposit-reminder-1',
          nudge_version: '3',
          utm_source: 'reminder_1',
          utm_medium: 'push',
          utm_campaign: 'solid_engagement',
          link: link('/?utm_source=reminder_1'),
        }),
        jest.fn(),
      );

      expect(track).toHaveBeenCalledWith(
        TRACKING_EVENTS.PUSH_NOTIFICATION_OPENED,
        expect.objectContaining({
          notification_type: 'no-deposit-reminder',
          nudge_key: 'no-deposit-reminder-1',
          nudge_version: '3',
        }),
      );
    });

    it('records the open with its type and campaign', () => {
      handleNotificationResponse(
        iosResponseFor('n1', {
          ...spend,
          utm_source: 'card_approved',
          utm_medium: 'push',
          utm_campaign: 'solid_transactional',
        }),
        jest.fn(),
      );

      expect(track).toHaveBeenCalledWith(
        TRACKING_EVENTS.PUSH_NOTIFICATION_OPENED,
        expect.objectContaining({
          notification_type: 'card-transaction',
          utm_source: 'card_approved',
          utm_medium: 'push',
          utm_campaign: 'solid_transactional',
          status: 'approved',
        }),
      );
    });
  });

  it('acts on one tap once, however many times it is delivered', () => {
    // The live listener and the replayed launch response both see a tap that
    // arrives while the app is running. Routing twice is a flicker at best.
    const navigate = jest.fn();

    handleNotificationResponse(responseFor('n1', spend), navigate);
    handleNotificationResponse(responseFor('n1', spend), navigate);

    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it('still routes a different tap on the same kind of push', () => {
    const navigate = jest.fn();

    handleNotificationResponse(responseFor('n1', spend), navigate);
    handleNotificationResponse(responseFor('n2', { ...spend, transactionId: 'tx_2' }), navigate);

    expect(navigate).toHaveBeenNthCalledWith(1, '/activity/card-tx_1');
    expect(navigate).toHaveBeenNthCalledWith(2, '/activity/card-tx_2');
  });

  it('routes a response with no id rather than dropping the tap', () => {
    const navigate = jest.fn();

    handleNotificationResponse(responseFor('', spend), navigate);

    expect(navigate).toHaveBeenCalledWith('/activity/card-tx_1');
  });

  it('lets a tap be retried when the navigation it asked for threw', () => {
    // Marking it handled on the way in is what stops a double route; keeping it
    // marked after a failed one would turn a recoverable miss into a lost tap.
    const failing = jest.fn(() => {
      throw new Error('Attempted to navigate before mounting the Root Layout component.');
    });
    const navigate = jest.fn();

    handleNotificationResponse(responseFor('n1', spend), failing);
    handleNotificationResponse(responseFor('n1', spend), navigate);

    expect(navigate).toHaveBeenCalledWith('/activity/card-tx_1');
  });

  it('forgets the oldest ids rather than growing without bound', () => {
    const navigate = jest.fn();

    // 50 is the cap; the 51st entry evicts the first, which can then route
    // again. Nothing can replay a tap that old, so that is the cheap trade.
    for (let i = 0; i < 51; i++) {
      handleNotificationResponse(responseFor(`n${i}`, spend), navigate);
    }
    navigate.mockClear();

    handleNotificationResponse(responseFor('n0', spend), navigate);
    handleNotificationResponse(responseFor('n50', spend), navigate);

    expect(navigate).toHaveBeenCalledTimes(1);
  });
});
