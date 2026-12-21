/**
 * The device check the apps fall back on when App Check gives no token: one
 * Turnstile challenge at a time on the web app's device-check page, its token
 * returned to the request, and never a hung or broken request when the check
 * can't run or doesn't finish.
 */
import {
  cancelDeviceCheck,
  CHALLENGE_TIMEOUT_MS,
  type DeviceCheckChallenge,
  deviceCheckUrl,
  handleDeviceCheckLoadError,
  handleDeviceCheckMessage,
  INTERACTIVE_TIMEOUT_MS,
  requestDeviceCheckToken,
  resetDeviceCheckForTests,
  subscribeDeviceCheck,
} from '@/lib/deviceCheckFallback';
import { reportError } from '@/lib/telemetry/reportError';

let mockBaseUrl = 'https://app.solid.xyz';
jest.mock('@/lib/config', () => ({
  get EXPO_PUBLIC_BASE_URL() {
    return mockBaseUrl;
  },
}));
jest.mock('@/lib/telemetry/reportError', () => ({ reportError: jest.fn() }));

const mockReportError = reportError as jest.MockedFunction<typeof reportError>;

const message = (value: object) => JSON.stringify(value);

describe('deviceCheckFallback', () => {
  let shown: (DeviceCheckChallenge | null)[];
  let unsubscribe: () => void;
  const latest = () => shown[shown.length - 1];

  beforeEach(() => {
    jest.useRealTimers();
    resetDeviceCheckForTests();
    mockBaseUrl = 'https://app.solid.xyz';
    mockReportError.mockReset();
    shown = [];
    unsubscribe = subscribeDeviceCheck(challenge => shown.push(challenge));
  });

  // Ends any challenge a test left open, and with it its timeout.
  afterEach(() => unsubscribe());

  it('opens the web app’s device-check page and returns its token', async () => {
    const token = requestDeviceCheckToken();
    await Promise.resolve();

    expect(latest()).toEqual({
      id: 1,
      url: 'https://app.solid.xyz/device-check',
      interactive: false,
    });
    handleDeviceCheckMessage(1, message({ type: 'token', token: 'turnstile-token' }));

    await expect(token).resolves.toBe('turnstile-token');
    expect(latest()).toBeNull();
    expect(mockReportError).not.toHaveBeenCalled();
  });

  it('builds the page URL from the web app URL, https only', () => {
    mockBaseUrl = 'https://app-qa.solid.xyz/';
    expect(deviceCheckUrl()).toBe('https://app-qa.solid.xyz/device-check');
    mockBaseUrl = 'http://localhost:8081';
    expect(deviceCheckUrl()).toBeNull();
    mockBaseUrl = '';
    expect(deviceCheckUrl()).toBeNull();
  });

  it('gives no token, and says why, without a web app URL or a host', async () => {
    mockBaseUrl = '';
    await expect(requestDeviceCheckToken()).resolves.toBeNull();
    expect(mockReportError.mock.calls[0][0]).toMatchObject({
      code: 'device_check_unavailable',
      message: expect.stringContaining('no web app URL'),
    });

    mockBaseUrl = 'https://app.solid.xyz';
    unsubscribe();
    await expect(requestDeviceCheckToken()).resolves.toBeNull();
    expect(mockReportError.mock.calls[1][0].message).toContain('no host mounted');
    expect(shown.filter(Boolean)).toHaveLength(0);
  });

  it('gives no token when the challenge fails, reporting the widget’s code once', async () => {
    const first = requestDeviceCheckToken();
    await Promise.resolve();
    handleDeviceCheckMessage(1, message({ type: 'error', code: '110200' }));
    await expect(first).resolves.toBeNull();

    const second = requestDeviceCheckToken();
    await Promise.resolve();
    await Promise.resolve();
    handleDeviceCheckMessage(latest()!.id, message({ type: 'error', code: '110200' }));
    await expect(second).resolves.toBeNull();

    expect(mockReportError).toHaveBeenCalledTimes(1);
    expect(mockReportError.mock.calls[0][0]).toMatchObject({
      code: 'device_check_failed',
      message: expect.stringContaining('Error: 110200'),
    });
  });

  it('gives no token when the page fails to load', async () => {
    const token = requestDeviceCheckToken();
    await Promise.resolve();
    handleDeviceCheckLoadError(1, 'The Internet connection appears to be offline.');

    await expect(token).resolves.toBeNull();
    expect(mockReportError.mock.calls[0][0].message).toContain('load: The Internet connection');
  });

  it('ignores what isn’t a message from the current challenge', async () => {
    const token = requestDeviceCheckToken();
    await Promise.resolve();

    handleDeviceCheckMessage(2, message({ type: 'token', token: 'stale' }));
    handleDeviceCheckMessage(1, 'not json');
    handleDeviceCheckMessage(1, message({ type: 'token', token: '' }));
    handleDeviceCheckMessage(1, message({ type: 'token', token: 'x'.repeat(5000) }));
    handleDeviceCheckMessage(1, message({ type: 'token', token: 42 }));
    expect(latest()).not.toBeNull();

    handleDeviceCheckMessage(1, message({ type: 'token', token: 'real' }));
    await expect(token).resolves.toBe('real');
  });

  it('gives up after the timeout, and waits longer once the box is showing', async () => {
    jest.useFakeTimers();
    const quiet = requestDeviceCheckToken();
    await jest.advanceTimersByTimeAsync(CHALLENGE_TIMEOUT_MS);
    await expect(quiet).resolves.toBeNull();
    expect(mockReportError.mock.calls[0][0]).toMatchObject({ code: 'device_check_timeout' });

    const asked = requestDeviceCheckToken();
    await jest.advanceTimersByTimeAsync(1_000);
    const id = latest()!.id;
    handleDeviceCheckMessage(id, message({ type: 'interactive' }));
    expect(latest()).toMatchObject({ id, interactive: true });

    await jest.advanceTimersByTimeAsync(CHALLENGE_TIMEOUT_MS);
    expect(latest()).not.toBeNull();
    handleDeviceCheckMessage(id, message({ type: 'token', token: 'ticked' }));
    await expect(asked).resolves.toBe('ticked');

    const abandoned = requestDeviceCheckToken();
    await jest.advanceTimersByTimeAsync(0);
    handleDeviceCheckMessage(latest()!.id, message({ type: 'interactive' }));
    await jest.advanceTimersByTimeAsync(INTERACTIVE_TIMEOUT_MS);
    await expect(abandoned).resolves.toBeNull();
  });

  it('hides the box again when Cloudflare no longer needs it', async () => {
    requestDeviceCheckToken();
    await Promise.resolve();
    handleDeviceCheckMessage(1, message({ type: 'interactive' }));
    handleDeviceCheckMessage(1, message({ type: 'interactive-done' }));
    expect(latest()).toMatchObject({ id: 1, interactive: false });
  });

  it('runs one challenge at a time, each with a fresh page', async () => {
    const first = requestDeviceCheckToken();
    const second = requestDeviceCheckToken();
    await Promise.resolve();
    expect(latest()).toMatchObject({ id: 1 });

    handleDeviceCheckMessage(1, message({ type: 'token', token: 'one' }));
    await expect(first).resolves.toBe('one');
    await Promise.resolve();
    expect(latest()).toMatchObject({ id: 2 });

    handleDeviceCheckMessage(2, message({ type: 'token', token: 'two' }));
    await expect(second).resolves.toBe('two');
  });

  it('gives no token when the person closes the check', async () => {
    const token = requestDeviceCheckToken();
    await Promise.resolve();
    cancelDeviceCheck(1);

    await expect(token).resolves.toBeNull();
    expect(mockReportError.mock.calls[0][0]).toMatchObject({ code: 'device_check_cancelled' });
  });

  it('ends a challenge in flight when the host goes away', async () => {
    const token = requestDeviceCheckToken();
    await Promise.resolve();
    unsubscribe();

    await expect(token).resolves.toBeNull();
  });

  it('gives the requests still waiting no token at once when the host goes away', async () => {
    jest.useFakeTimers();
    const first = requestDeviceCheckToken();
    const second = requestDeviceCheckToken();
    const third = requestDeviceCheckToken();
    await Promise.resolve();
    unsubscribe();

    // No timer has run: none of them waited out a challenge nobody could show.
    await expect(Promise.all([first, second, third])).resolves.toEqual([null, null, null]);
    expect(jest.getTimerCount()).toBe(0);
    expect(mockReportError).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'device_check_unavailable' }),
    );
  });

  it('never lets a failing report break the request', async () => {
    mockReportError.mockImplementation(() => {
      throw new Error('reporting broke');
    });
    mockBaseUrl = '';
    await expect(requestDeviceCheckToken()).resolves.toBeNull();
  });
});
