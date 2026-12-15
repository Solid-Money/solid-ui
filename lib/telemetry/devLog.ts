/**
 * Diagnostics for developers, never shown to users.
 *
 * Code that notices something worth debugging — a balance that could not be read, a refresh
 * that failed in the background — reports it here instead of putting a message on screen. The
 * sink that actually sends it (GlitchTip and Amplitude, lib/telemetry/devLogSink) is installed
 * once at startup by the root layout, so this module imports no SDK: hooks and their tests can
 * use it freely, and before installation (or in a test) every call is a no-op.
 *
 * Nothing here throws: a diagnostic must never break the screen it describes.
 */

export type DevLogLevel = 'info' | 'warning' | 'error';

export type DevLogProperties = Record<string, string | number | boolean | null | undefined>;

export interface DevLogSink {
  /** An analytics event (Amplitude), for counting how often something happens and to whom. */
  event(name: string, properties: DevLogProperties): void;
  /**
   * An issue to look at (GlitchTip). `fingerprint` groups repeats of the same problem into one
   * issue; `tags` are searchable.
   */
  issue(
    message: string,
    options: {
      level: DevLogLevel;
      tags?: Record<string, string>;
      extra?: Record<string, unknown>;
      fingerprint?: string[];
    },
  ): void;
  /** Context attached to the next issue GlitchTip records (Sentry breadcrumb). */
  breadcrumb(category: string, message: string, data?: Record<string, unknown>): void;
}

let sink: DevLogSink | null = null;

/** Called once by the root layout. Passing null uninstalls (tests). */
export const installDevLogSink = (next: DevLogSink | null): void => {
  sink = next;
};

const safely = (send: (target: DevLogSink) => void) => {
  if (!sink) return;
  try {
    send(sink);
  } catch {
    // Diagnostics must never break the app.
  }
};

export const devLog = {
  event: (name: string, properties: DevLogProperties = {}) =>
    safely(target => target.event(name, properties)),
  issue: (message: string, options: Parameters<DevLogSink['issue']>[1]) =>
    safely(target => target.issue(message, options)),
  breadcrumb: (category: string, message: string, data?: Record<string, unknown>) =>
    safely(target => target.breadcrumb(category, message, data)),
};
