/// <reference types="jest" />
import { WIREX_ACTION_TOKEN_TTL_MS } from '@/lib/utils/wirexCardReveal';
import {
  offerWirexRevealGrant,
  prepareWirexReveal,
  resetWirexRevealSetupForTests,
  revokeWirexRevealGrant,
  wirexRevealCredentials,
} from '@/lib/wirexRevealCredentials';

import type { WirexSdkRevealGrant } from '@/lib/wirexRevealSdk.types';

const WALLET = '0xaB2c32046543b71c84B0C816BeE7831ADC603C89';
const NOW = Date.parse('2026-08-12T00:00:00.000Z');

const grantFor = (
  overrides: Partial<WirexSdkRevealGrant['session']> = {},
): WirexSdkRevealGrant => ({
  session: {
    accessToken: 'wirex-user-token',
    apiBaseUrl: 'https://api-baas.wirexapp.tech',
    chainId: '8453',
    cardId: 'card-id',
    walletAddress: WALLET,
    actionType: 'GetCardDetails',
    messageTemplate:
      'By signing this I confirm that I am executing action GetCardDetails at {nonce}',
    sdk: { webEnvironment: 'uat', testMode: true, clientId: null },
    ...overrides,
  },
  actionToken: 'action-token-1',
  mintedAtMs: NOW,
  getAccessToken: jest.fn().mockResolvedValue('fresh-user-token'),
});

const fakeReveal = () => ({
  configure: jest.fn().mockResolvedValue(undefined),
  setIdentity: jest.fn(),
});

beforeEach(() => {
  jest.useFakeTimers().setSystemTime(NOW);
  resetWirexRevealSetupForTests();
});

afterEach(() => {
  jest.useRealTimers();
});

/**
 * The provider Wirex's native SDK asks for tokens. The user confirms once, when
 * they tap "Show details"; these pin that the SDK can never turn into a second
 * prompt, and never outlives the reveal it was given.
 */
describe('wirexRevealCredentials', () => {
  it('answers from the reveal in progress', async () => {
    const grant = grantFor();
    offerWirexRevealGrant(grant);

    await expect(wirexRevealCredentials.getAccessToken()).resolves.toBe('fresh-user-token');
    await expect(wirexRevealCredentials.getActionToken('cardData')).resolves.toBe('action-token-1');
    expect(wirexRevealCredentials.userWallet).toBe(WALLET);
    // Exactly one identity header: Wirex answers 400 to both.
    expect(wirexRevealCredentials.userEmail).toBeUndefined();
  });

  it('declines once the action token is spent, rather than prompting again', async () => {
    offerWirexRevealGrant(grantFor());
    jest.setSystemTime(NOW + WIREX_ACTION_TOKEN_TTL_MS);

    await expect(wirexRevealCredentials.getActionToken('cardData')).rejects.toMatchObject({
      code: 'declined',
    });
  });

  it('declines with no reveal in progress', async () => {
    await expect(wirexRevealCredentials.getActionToken('pin')).rejects.toMatchObject({
      code: 'declined',
    });
    await expect(wirexRevealCredentials.getAccessToken()).rejects.toThrow(
      'No Wirex card reveal in progress',
    );
  });

  it('stops answering once its view revokes the grant', async () => {
    const grant = grantFor();
    offerWirexRevealGrant(grant);
    revokeWirexRevealGrant(grant);

    await expect(wirexRevealCredentials.getActionToken('cardData')).rejects.toMatchObject({
      code: 'declined',
    });
    expect(wirexRevealCredentials.userWallet).toBeUndefined();
  });

  it('leaves a newer grant alone when an older one is revoked', async () => {
    const older = grantFor();
    const newer = { ...grantFor(), actionToken: 'action-token-2' };
    offerWirexRevealGrant(older);
    offerWirexRevealGrant(newer);
    revokeWirexRevealGrant(older);

    await expect(wirexRevealCredentials.getActionToken('cardData')).resolves.toBe('action-token-2');
  });
});

describe('prepareWirexReveal', () => {
  it('configures once per environment and chain', async () => {
    const reveal = fakeReveal();

    await prepareWirexReveal(reveal, grantFor(), 'warn');
    await prepareWirexReveal(reveal, grantFor(), 'warn');

    expect(reveal.configure).toHaveBeenCalledTimes(1);
    expect(reveal.configure).toHaveBeenCalledWith({
      testMode: true,
      chainId: '8453',
      credentials: wirexRevealCredentials,
      logging: 'warn',
    });
    expect(reveal.setIdentity).not.toHaveBeenCalled();
  });

  it('configures again for another environment', async () => {
    const reveal = fakeReveal();

    await prepareWirexReveal(reveal, grantFor());
    await prepareWirexReveal(
      reveal,
      grantFor({ sdk: { webEnvironment: 'prod', testMode: false, clientId: null } }),
    );

    expect(reveal.configure).toHaveBeenCalledTimes(2);
    expect(reveal.configure).toHaveBeenLastCalledWith(expect.objectContaining({ testMode: false }));
  });

  it("pushes another account's wallet without configuring again", async () => {
    const reveal = fakeReveal();
    const other = '0x0000000000000000000000000000000000000001';

    await prepareWirexReveal(reveal, grantFor());
    await prepareWirexReveal(reveal, grantFor({ walletAddress: other }));

    expect(reveal.configure).toHaveBeenCalledTimes(1);
    expect(reveal.setIdentity).toHaveBeenCalledWith(undefined, other);
  });

  it('tries the setup again after it failed', async () => {
    const reveal = fakeReveal();
    reveal.configure.mockRejectedValueOnce(new Error('native failure'));

    await expect(prepareWirexReveal(reveal, grantFor())).rejects.toThrow('native failure');
    await prepareWirexReveal(reveal, grantFor());

    expect(reveal.configure).toHaveBeenCalledTimes(2);
  });

  it('offers the grant before the SDK can ask for it', async () => {
    const reveal = fakeReveal();
    reveal.configure.mockImplementation(async () => {
      await expect(wirexRevealCredentials.getActionToken('cardData')).resolves.toBe(
        'action-token-1',
      );
    });

    await prepareWirexReveal(reveal, grantFor());
    expect(reveal.configure).toHaveBeenCalled();
  });
});
