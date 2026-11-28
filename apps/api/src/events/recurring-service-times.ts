/** Local clock times (HH:MM) that define a recurring Sunday service. */
export type RecurringServiceClock = {
  startsAtLocal: string;
  durationMinutes: number;
  attendanceOpensLocal: string;
  attendanceClosesLocal: string;
  lateAfterLocal: string;
};

/**
 * `serviceDate` is the service day at 00:00 UTC. Clock times are applied as
 * UTC, which matches church time while churches run in Ghana (GMT all year,
 * the same assumption the recurring scheduler already makes).
 */
function at(serviceDate: Date, clock: string) {
  const [hours, minutes] = clock.split(':').map(Number);
  const value = new Date(serviceDate);
  value.setUTCHours(hours, minutes, 0, 0);
  return value;
}

/** The concrete event times for one occurrence of a recurring service. */
export function recurringServiceTimes(
  serviceDate: Date,
  template: RecurringServiceClock,
) {
  const startsAt = at(serviceDate, template.startsAtLocal);
  return {
    startsAt,
    endsAt: new Date(startsAt.getTime() + template.durationMinutes * 60_000),
    attendanceOpensAt: at(serviceDate, template.attendanceOpensLocal),
    attendanceClosesAt: at(serviceDate, template.attendanceClosesLocal),
    // Checking in before the service starts counts as early.
    earlyUntil: startsAt,
    lateAfter: at(serviceDate, template.lateAfterLocal),
  };
}
