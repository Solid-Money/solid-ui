import { MyPrivacyRequest, MyPrivacyRequests, PrivacyRequestType } from '@/lib/types';

/** What each request is called and says, on Account details and in its sheet. */
export const PRIVACY_REQUEST_COPY: Record<
  PrivacyRequestType,
  { title: string; idle: string; sheetTitle: string; sheetBody: string[]; confirm: string }
> = {
  access: {
    title: 'Get a copy of your data',
    idle: 'We send you the personal data we hold about you',
    sheetTitle: 'Get a copy of your data?',
    sheetBody: [
      'We put together the personal data we hold about you and send it to your email.',
      "You'll see the date we answer by as soon as you send this.",
    ],
    confirm: 'Send request',
  },
  erasure: {
    title: 'Erase your personal data',
    idle: 'Close your account and have your personal data removed',
    sheetTitle: 'Erase your personal data?',
    sheetBody: [
      'We close your account and remove your personal data from Solid and the services we use.',
      'By law we keep some records, such as identity checks and transactions, for a set number of years. We tell you what we kept and why.',
      "If money is still in your account, we'll ask you to withdraw it first. You'll see the date we answer by as soon as you send this.",
    ],
    confirm: 'Send request',
  },
};

/** A date as the row shows it, in UTC so it reads the same everywhere. */
export const formatPrivacyDate = (iso: string): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
};

/** The request of this type still being worked on, if any. */
export const openPrivacyRequest = (
  data: MyPrivacyRequests | undefined,
  type: PrivacyRequestType,
): MyPrivacyRequest | undefined =>
  data?.requests.find(request => request.type === type && request.status === 'open');

/** When a request was completed, in ms; requests without a readable date sort last. */
const completedMs = (request: MyPrivacyRequest): number => {
  const ms = request.completedAt ? Date.parse(request.completedAt) : Number.NaN;
  return Number.isNaN(ms) ? Number.NEGATIVE_INFINITY : ms;
};

/** The most recently completed request of this type, if any. */
const lastCompleted = (
  data: MyPrivacyRequests | undefined,
  type: PrivacyRequestType,
): MyPrivacyRequest | undefined =>
  data?.requests
    .filter(request => request.type === type && request.status === 'completed')
    .reduce<
      MyPrivacyRequest | undefined
    >((latest, request) => (!latest || completedMs(request) > completedMs(latest) ? request : latest), undefined);

/**
 * The line under a row: what it does, or where the request stands. It says to
 * tap only while requests from the app are on, since the row can't be tapped
 * otherwise (it stays on show while a request is open).
 */
export const privacyRowSubtitle = (
  data: MyPrivacyRequests | undefined,
  type: PrivacyRequestType,
): string => {
  const canAsk = data?.enabled === true;
  const open = openPrivacyRequest(data, type);
  if (open) {
    const requested = `Requested ${formatPrivacyDate(open.receivedAt)}. We'll answer by ${formatPrivacyDate(open.dueAt)}`;
    if (!open.marketingStopPending) return requested;
    return canAsk
      ? `${requested}. We couldn't stop marketing emails yet: tap to try again`
      : `${requested}. We couldn't stop marketing emails yet`;
  }
  const done = lastCompleted(data, type);
  if (done?.completedAt) {
    const when = `Done ${formatPrivacyDate(done.completedAt)}`;
    return canAsk ? `${when}. Tap to ask again` : when;
  }
  return PRIVACY_REQUEST_COPY[type].idle;
};

export const PRIVACY_SEND_FAILED =
  "Couldn't send your request. Please try again, or contact support.";
export const MARKETING_STOP_RETRY_FAILED =
  "Couldn't stop marketing emails yet. Please try again, or contact support.";

/** The server's own reason when it gives one (requests switched off, say). */
export const privacyRequestFailureReason = async (
  error: unknown,
  fallback: string = PRIVACY_SEND_FAILED,
): Promise<string> => {
  if (error instanceof Response) {
    try {
      const body: unknown = await error.json();
      const message = (body as { message?: unknown } | null)?.message;
      if (typeof message === 'string' && message.trim()) return message;
    } catch {
      // Not JSON: fall through to the generic line.
    }
  }
  return fallback;
};

/** The note under Delete account: closing is not the same as erasing. */
export const CLOSE_IS_NOT_ERASE_NOTE =
  'Deleting closes your account. To have your personal data erased too, use Erase your personal data above.';
