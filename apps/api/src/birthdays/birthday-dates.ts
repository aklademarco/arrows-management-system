/** Pure date rules for birthdays. Dates are ISO strings (YYYY-MM-DD). */

/** Local hour at which the church-wide birthday announcement is sent. */
export const ANNOUNCEMENT_HOUR = 7;

export function isLeapYear(year: number) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function pad(value: number) {
  return String(value).padStart(2, '0');
}

/** The calendar date and hour at `now` in the church's time zone. */
export function churchClock(now: Date, timeZone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(now)
      .map((part) => [part.type, part.value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    month: `${parts.year}-${parts.month}`,
    hour: Number(parts.hour),
  };
}

/**
 * The date in `year` on which someone born on `dateOfBirth` celebrates.
 * People born on 29 February celebrate on 28 February in non-leap years.
 */
export function celebrationDate(dateOfBirth: string, year: number) {
  const month = Number(dateOfBirth.slice(5, 7));
  const day = Number(dateOfBirth.slice(8, 10));
  const celebratedDay =
    month === 2 && day === 29 && !isLeapYear(year) ? 28 : day;
  return `${year}-${pad(month)}-${pad(celebratedDay)}`;
}

/** Birth month and the birth days whose celebration falls on `date`. */
export function birthDaysCelebratedOn(date: string) {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const day = Number(date.slice(8, 10));
  const days =
    month === 2 && day === 28 && !isLeapYear(year) ? [28, 29] : [day];
  return { month, days };
}

function joinNames(names: string[]) {
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  if (names.length === 3) return `${names[0]}, ${names[1]} and ${names[2]}`;
  return `${names[0]}, ${names[1]} and ${names.length - 2} others`;
}

/** The church-wide "today is …'s birthday" notice. `names` is never empty. */
export function birthdayAnnouncement(names: string[], canSendWish: boolean) {
  const single = names.length === 1;
  const wish = canSendWish ? ' Send a birthday wish from your dashboard.' : '';
  return single
    ? {
        title: `🎂 Today is ${names[0]}'s birthday`,
        body: `Today is ${names[0]}'s birthday. Celebrate with them!${wish}`,
      }
    : {
        title: `🎂 ${names.length} birthdays today`,
        body: `Today we celebrate ${joinNames(names)}. Celebrate with them!${wish}`,
      };
}
