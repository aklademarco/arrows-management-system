/** Birthday dates are calendar dates, so they are formatted in UTC. */
const dayFormatter = new Intl.DateTimeFormat("en-GH", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const monthFormatter = new Intl.DateTimeFormat("en-GH", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export function formatBirthdayDay(date: string) {
  return dayFormatter.format(new Date(`${date}T00:00:00Z`));
}

export function formatBirthdayMonth(month: string) {
  return monthFormatter.format(new Date(`${month}-01T00:00:00Z`));
}

/** The YYYY-MM month `offset` months from `month`. */
export function shiftMonth(month: string, offset: number) {
  const date = new Date(`${month}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 7);
}

export function fullName(person: { firstName: string; lastName: string }) {
  return `${person.firstName} ${person.lastName}`;
}
