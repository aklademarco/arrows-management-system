import { recurringServiceTimes } from './recurring-service-times';

describe('recurringServiceTimes', () => {
  it('applies the Sunday service schedule', () => {
    const times = recurringServiceTimes(new Date('2026-11-29T00:00:00Z'), {
      startsAtLocal: '08:00',
      durationMinutes: 270,
      attendanceOpensLocal: '06:00',
      attendanceClosesLocal: '13:30',
      lateAfterLocal: '10:30',
    });
    expect(times).toEqual({
      startsAt: new Date('2026-11-29T08:00:00Z'),
      endsAt: new Date('2026-11-29T12:30:00Z'),
      attendanceOpensAt: new Date('2026-11-29T06:00:00Z'),
      attendanceClosesAt: new Date('2026-11-29T13:30:00Z'),
      earlyUntil: new Date('2026-11-29T08:00:00Z'),
      lateAfter: new Date('2026-11-29T10:30:00Z'),
    });
  });
});
