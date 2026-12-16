/**
 * The device check the iOS and Android apps fall back on when App Check gives
 * no token: a Cloudflare Turnstile challenge on the web app's device-check page
 * (scripts/device-check-page.js), opened in a WebView by DeviceCheckHost. The
 * token goes out as `X-Turnstile-Token`, which the backend verifies as it does
 * the web app's.
 *
 * Some phones can never get an App Check token — Play Integrity missing (no
 * Google Play services, an old Play Store) or refusing the device, App Attest
 * failing — and with the backend enforcing, they would otherwise be refused
 * sign-up and recovery codes. Most people never see the check; the few
 * Cloudflare wants to double-check tick a box.
 *
 * One challenge at a time (each token is single-use, so each request solves its
 * own). Never throws: with no host mounted, no web app URL, or a failed or
 * abandoned challenge, the result is `null` and the request goes without a
 * token, as it did before.
 */
import { EXPO_PUBLIC_BASE_URL } from '@/lib/config';

// Loaded only when a failure is reported, as lib/botProtection.ts does: this
// module is imported by lib/api.ts, and loading telemetry at the top would
// close an import cycle through the error queue.
type ReportErrorModule = typeof import('@/lib/telemetry/reportError');

/** The page's path on the web app (Vercel serves dist/device-check.html there). */
export const DEVICE_CHECK_PATH = '/device-check';

/** Most challenges pass invisibly in 1–3 s; past this, the request goes without. */
export const CHALLENGE_TIMEOUT_MS = 30_000;
/** Once Cloudflare asks the person to tick the box, give them time to do it. */
export const INTERACTIVE_TIMEOUT_MS = 120_000;

/** Longer than this isn't a Turnstile token (they are up to 2048 characters). */
const MAX_TOKEN_LENGTH = 4096;

export type DeviceCheckChallenge = {
  id: number;
  url: string;
  /** Whether Cloudflare is asking the person to tick the box. */
  interactive: boolean;
};

/** Why a challenge gave no token; `code` on the Errors page is `device_check_<reason>`. */
export type DeviceCheckFailure =
  | 'unavailable' // no host mounted or no web app URL
  | 'failed' // the widget reported an error (its code is in the message)
  | 'timeout'
  | 'cancelled'; // the person closed the check

type Listener = (challenge: DeviceCheckChallenge | null) => void;

type Challenge = DeviceCheckChallenge & {
  settle: (token: string | null) => void;
  /** Restarts the challenge's timeout with `ms`. */
  arm: (ms: number) => void;
};

let listener: Listener | null = null;
let current: Challenge | null = null;
let queue: Promise<unknown> = Promise.resolve();
let nextId = 1;
const reportedFailures = new Set<string>();

/** The device-check page on the web app this build talks to, or `null` without one. */
export function deviceCheckUrl(): string | null {
  const base = EXPO_PUBLIC_BASE_URL.trim().replace(/\/+$/, '');
  return /^https:\/\//.test(base) ? `${base}${DEVICE_CHECK_PATH}` : null;
}

const reportFailure = (reason: DeviceCheckFailure, detail?: string) => {
  try {
    const key = `${reason}|${detail ?? ''}`;
    if (reportedFailures.has(key)) return;
    reportedFailures.add(key);
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const telemetry: ReportErrorModule = require('@/lib/telemetry/reportError');
    telemetry.reportError({
      kind: 'flow',
      flow: 'app',
      step: `device_check_${reason}`,
      code: `device_check_${reason}`,
      severity: 'warning',
      message:
        `Device check fallback gave no token (${reason}).` + (detail ? ` Error: ${detail}` : ''),
    });
  } catch {
    // Reporting must never break the request it describes.
  }
};

const publish = () => {
  if (!listener) return;
  listener(current ? { id: current.id, url: current.url, interactive: current.interactive } : null);
};

function solve(url: string): Promise<string | null> {
  return new Promise(resolve => {
    const id = nextId++;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const settle = (token: string | null) => {
      if (current?.id !== id) return;
      clearTimeout(timer);
      current = null;
      publish();
      resolve(token);
    };
    const arm = (ms: number) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        reportFailure('timeout');
        settle(null);
      }, ms);
    };
    current = { id, url, interactive: false, settle, arm };
    arm(CHALLENGE_TIMEOUT_MS);
    publish();
  });
}

/**
 * A Turnstile token from the device-check page, or `null`. Waits for any
 * challenge already showing.
 */
export function requestDeviceCheckToken(): Promise<string | null> {
  const url = deviceCheckUrl();
  if (!listener || !url) {
    reportFailure('unavailable', !url ? 'no web app URL' : 'no host mounted');
    return Promise.resolve(null);
  }
  const run = queue
    .then(() => {
      // The host may have gone while this waited its turn: with nobody to
      // show the page, the challenge could only time out.
      if (!listener) {
        reportFailure('unavailable', 'no host mounted');
        return null;
      }
      return solve(url);
    })
    .catch(() => null);
  queue = run;
  return run;
}

/** DeviceCheckHost subscribes here; there is one host, mounted at the root. */
export function subscribeDeviceCheck(next: Listener): () => void {
  listener = next;
  publish();
  return () => {
    if (listener !== next) return;
    listener = null;
    // A challenge nobody can show can't finish.
    current?.settle(null);
  };
}

/** What the device-check page posted, for challenge `id`. */
export function handleDeviceCheckMessage(id: number, data: string) {
  if (current?.id !== id) return;
  let message: { type?: unknown; token?: unknown; code?: unknown };
  try {
    message = JSON.parse(data);
  } catch {
    return;
  }
  if (!message || typeof message !== 'object') return;

  switch (message.type) {
    case 'token':
      if (
        typeof message.token === 'string' &&
        message.token.length > 0 &&
        message.token.length <= MAX_TOKEN_LENGTH
      ) {
        current.settle(message.token);
      }
      return;
    case 'interactive':
      current.interactive = true;
      current.arm(INTERACTIVE_TIMEOUT_MS);
      publish();
      return;
    case 'interactive-done':
      current.interactive = false;
      publish();
      return;
    case 'error': {
      const code = typeof message.code === 'string' ? message.code.slice(0, 40) : 'unknown';
      reportFailure('failed', code);
      current.settle(null);
      return;
    }
    default:
  }
}

/** The WebView could not load the page (offline, the page missing). */
export function handleDeviceCheckLoadError(id: number, description: string) {
  if (current?.id !== id) return;
  reportFailure('failed', `load: ${description.slice(0, 80)}`);
  current.settle(null);
}

/** The person closed the check. */
export function cancelDeviceCheck(id: number) {
  if (current?.id !== id) return;
  reportFailure('cancelled');
  current.settle(null);
}

/** Test seam: forget the host, the challenge in flight and what was reported. */
export function resetDeviceCheckForTests() {
  listener = null;
  current = null;
  queue = Promise.resolve();
  nextId = 1;
  reportedFailures.clear();
}
