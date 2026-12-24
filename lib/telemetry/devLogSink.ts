import * as Sentry from '@sentry/react-native';

import { track } from '@/lib/analytics';
import { DevLogSink, installDevLogSink } from '@/lib/telemetry/devLog';

/** GlitchTip keeps tag values to 200 characters. */
const MAX_TAG_LENGTH = 200;

/** Sends {@link devLog} diagnostics to Amplitude (events) and GlitchTip (issues, breadcrumbs). */
export const devLogSink: DevLogSink = {
  event: (name, properties) => track(name, properties),
  issue: (message, { level, tags, extra, fingerprint }) => {
    Sentry.captureMessage(message, {
      level,
      tags: tags
        ? Object.fromEntries(
            Object.entries(tags).map(([key, value]) => [key, value.slice(0, MAX_TAG_LENGTH)]),
          )
        : undefined,
      extra,
      fingerprint,
    });
  },
  breadcrumb: (category, message, data) =>
    Sentry.addBreadcrumb({ category, message, data, level: 'warning' }),
};

/** Called once at startup by the root layout. */
export const installDevLog = (): void => installDevLogSink(devLogSink);
