import {
  formatPrivacyDate,
  MARKETING_STOP_RETRY_FAILED,
  openPrivacyRequest,
  PRIVACY_REQUEST_COPY,
  PRIVACY_SEND_FAILED,
  privacyRequestFailureReason,
  privacyRowSubtitle,
} from '@/components/Profile/privacyRequests';
import { MyPrivacyRequests } from '@/lib/types';

const DATA: MyPrivacyRequests = {
  enabled: true,
  requests: [
    {
      id: 'a',
      type: 'erasure',
      status: 'open',
      receivedAt: '2026-12-01T10:00:00.000Z',
      dueAt: '2026-12-31T10:00:00.000Z',
      completedAt: null,
    },
    {
      id: 'b',
      type: 'access',
      status: 'completed',
      receivedAt: '2026-10-01T10:00:00.000Z',
      dueAt: '2026-10-31T10:00:00.000Z',
      completedAt: '2026-10-05T10:00:00.000Z',
    },
    {
      id: 'c',
      type: 'access',
      status: 'cancelled',
      receivedAt: '2026-11-01T10:00:00.000Z',
      dueAt: '2026-12-01T10:00:00.000Z',
      completedAt: null,
    },
  ],
};

describe('privacy request rows', () => {
  it('formats dates the same in every time zone', () => {
    expect(formatPrivacyDate('2026-12-31T23:30:00.000Z')).toBe('Dec 31, 2026');
    expect(formatPrivacyDate('not a date')).toBe('');
  });

  it('finds the open request of a type', () => {
    expect(openPrivacyRequest(DATA, 'erasure')?.id).toBe('a');
    expect(openPrivacyRequest(DATA, 'access')).toBeUndefined();
    expect(openPrivacyRequest(undefined, 'access')).toBeUndefined();
  });

  it('says where an open request stands', () => {
    expect(privacyRowSubtitle(DATA, 'erasure')).toBe(
      "Requested Dec 1, 2026. We'll answer by Dec 31, 2026",
    );
  });

  it('says when the stop to marketing emails has not finished yet', () => {
    const pending = {
      ...DATA,
      requests: DATA.requests.map(request =>
        request.id === 'a' ? { ...request, marketingStopPending: true } : request,
      ),
    };
    expect(privacyRowSubtitle(pending, 'erasure')).toBe(
      "Requested Dec 1, 2026. We'll answer by Dec 31, 2026. We couldn't stop marketing emails yet: tap to try again",
    );
  });

  it('never says to tap while requests from the app are off', () => {
    const off = {
      ...DATA,
      enabled: false,
      requests: DATA.requests.map(request =>
        request.id === 'a' ? { ...request, marketingStopPending: true } : request,
      ),
    };
    expect(privacyRowSubtitle(off, 'erasure')).toBe(
      "Requested Dec 1, 2026. We'll answer by Dec 31, 2026. We couldn't stop marketing emails yet",
    );
    expect(privacyRowSubtitle(off, 'access')).toBe('Done Oct 5, 2026');
  });

  it('says when the last one was done, ignoring cancelled ones', () => {
    expect(privacyRowSubtitle(DATA, 'access')).toBe('Done Oct 5, 2026. Tap to ask again');
  });

  it('describes the row when there is nothing yet', () => {
    expect(privacyRowSubtitle({ enabled: true, requests: [] }, 'access')).toBe(
      PRIVACY_REQUEST_COPY.access.idle,
    );
  });

  it('picks the latest completed request by date, whatever order or format they arrive in', () => {
    const done = (id: string, completedAt: string | null) => ({
      id,
      type: 'access' as const,
      status: 'completed' as const,
      receivedAt: '2026-01-01T00:00:00.000Z',
      dueAt: '2026-01-31T00:00:00.000Z',
      completedAt,
    });
    const data: MyPrivacyRequests = {
      enabled: true,
      requests: [
        done('old', '2026-03-01T00:00:00Z'),
        done('broken', 'not a date'),
        done('new', '2026-11-20T09:00:00.000+02:00'),
        done('mid', '2026-06-01T00:00:00.000Z'),
      ],
    };
    expect(privacyRowSubtitle(data, 'access')).toBe('Done Nov 20, 2026. Tap to ask again');
  });
});

describe('privacyRequestFailureReason', () => {
  const response = (body: string) =>
    new Response(body, { status: 403, headers: { 'Content-Type': 'application/json' } });

  it("gives the server's reason when it sends one", async () => {
    await expect(
      privacyRequestFailureReason(response(JSON.stringify({ message: 'Requests are off.' }))),
    ).resolves.toBe('Requests are off.');
  });

  it('falls back when there is no usable reason', async () => {
    await expect(privacyRequestFailureReason(response('not json'))).resolves.toBe(
      PRIVACY_SEND_FAILED,
    );
    await expect(
      privacyRequestFailureReason(response(JSON.stringify({ message: '  ' }))),
    ).resolves.toBe(PRIVACY_SEND_FAILED);
    await expect(privacyRequestFailureReason(new Error('offline'))).resolves.toBe(
      PRIVACY_SEND_FAILED,
    );
  });

  it('uses the fallback it is given', async () => {
    await expect(
      privacyRequestFailureReason(new Error('offline'), MARKETING_STOP_RETRY_FAILED),
    ).resolves.toBe(MARKETING_STOP_RETRY_FAILED);
  });
});
