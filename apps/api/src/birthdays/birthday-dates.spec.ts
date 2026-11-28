import {
  birthDaysCelebratedOn,
  birthdayAnnouncement,
  celebrationDate,
  churchClock,
  isLeapYear,
} from './birthday-dates';

describe('birthday dates', () => {
  it('knows leap years', () => {
    expect(isLeapYear(2024)).toBe(true);
    expect(isLeapYear(2026)).toBe(false);
    expect(isLeapYear(1900)).toBe(false);
    expect(isLeapYear(2000)).toBe(true);
  });

  it('celebrates 29 February on 28 February in non-leap years', () => {
    expect(celebrationDate('2000-02-29', 2026)).toBe('2026-02-28');
    expect(celebrationDate('2000-02-29', 2028)).toBe('2028-02-29');
    expect(celebrationDate('1995-12-05', 2026)).toBe('2026-12-05');
  });

  it('includes 29 February birthdays on 28 February of non-leap years', () => {
    expect(birthDaysCelebratedOn('2026-02-28')).toEqual({
      month: 2,
      days: [28, 29],
    });
    expect(birthDaysCelebratedOn('2028-02-28')).toEqual({
      month: 2,
      days: [28],
    });
    expect(birthDaysCelebratedOn('2026-11-28')).toEqual({
      month: 11,
      days: [28],
    });
  });

  it('reads the date and hour in the church time zone', () => {
    // 23:30 UTC on 30 Nov is already 1 Dec in Lagos (UTC+1).
    const now = new Date('2026-11-30T23:30:00Z');
    expect(churchClock(now, 'Africa/Accra')).toEqual({
      date: '2026-11-30',
      month: '2026-11',
      hour: 23,
    });
    expect(churchClock(now, 'Africa/Lagos')).toEqual({
      date: '2026-12-01',
      month: '2026-12',
      hour: 0,
    });
  });

  it('words the announcement for one or many celebrants', () => {
    expect(birthdayAnnouncement(['Ama Mensah'], false)).toEqual({
      title: "🎂 Today is Ama Mensah's birthday",
      body: "Today is Ama Mensah's birthday. Celebrate with them!",
    });
    expect(
      birthdayAnnouncement(['Ama Mensah', 'Kofi Boateng'], true).body,
    ).toBe(
      'Today we celebrate Ama Mensah and Kofi Boateng. Celebrate with them! Send a birthday wish from your dashboard.',
    );
    expect(birthdayAnnouncement(['A', 'B', 'C', 'D', 'E'], false)).toEqual({
      title: '🎂 5 birthdays today',
      body: 'Today we celebrate A, B and 3 others. Celebrate with them!',
    });
  });
});
