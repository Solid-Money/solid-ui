/// <reference types="jest" />
import { formatActivityTimestamp } from '@/lib/utils/activity';

describe('formatActivityTimestamp', () => {
  // Nov 27 2026, 19:41 UTC: the evening of Mark's savings deposit.
  const NOV_27_EVENING = 1795808501;

  it('reads "Nov 27, 2026 at 9:41 PM", not "Nov 27 at 2026, 9:41 PM"', () => {
    const formatted = formatActivityTimestamp(NOV_27_EVENING);

    expect(formatted).toMatch(/^[A-Z][a-z]{2} \d{1,2}, \d{4} at \d{1,2}:\d{2}\s?(AM|PM)$/);
    expect(formatted).toContain(', 2026 at ');
    expect(formatted).not.toMatch(/ at \d{4}/);
  });

  it('takes the timestamp as a string too', () => {
    expect(formatActivityTimestamp(String(NOV_27_EVENING))).toBe(
      formatActivityTimestamp(NOV_27_EVENING),
    );
  });

  it('returns null for a missing or unreadable timestamp', () => {
    expect(formatActivityTimestamp(0)).toBeNull();
    expect(formatActivityTimestamp('not a time')).toBeNull();
  });
});
