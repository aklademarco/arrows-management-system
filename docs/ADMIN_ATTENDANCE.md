# Admin attendance

Open **Admin dashboard → Mark attendance**, or use the **Attendance** tab.

1. Search for the event and choose **Manage attendance**. Past events are included.
2. Search for the member by name or email.
3. Choose Early, On time, or Late based on their actual arrival, and enter a reason.
4. Select **Save attendance** and check for the success message.

A missing record uses `POST /api/v1/attendance/manual`. An existing record uses
`PATCH /api/v1/attendance/:attendanceId`, including corrections from absent or
excused to present. Both operations use the authenticated admin session and the
API's church-scoped authorization and audit logging. No browser location is needed.

Cancelled events are read-only. Completed events allow corrections to existing
records; the API does not allow creating a new manual record for a completed
event. The roster contains members eligible for that event.

The present count includes only Early, On time, and Late. Saving refreshes the
roster, dashboard, and reports. API failures appear beside the relevant form.

## Recurring Sunday services

ACMS creates the next eight Sundays automatically from the recurring service
templates. The first Sunday of each month is **Day of Trumpets**; every other
Sunday is the **Normal Service**. Both use the same times (church time):

| | Time |
|---|---|
| Service | 08:00 – 12:30 |
| Attendance open | 06:00 – 13:30 |
| Early | Before 08:00 |
| Late | After 10:30 |

The times live on `recurring_service_templates` (`starts_at_local`,
`duration_minutes`, `attendance_opens_local`, `attendance_closes_local`,
`late_after_local`) and are shown on the admin Events page. Changing a
template affects Sundays created afterwards; migration
`0042_recurring_service_attendance_times.sql` also moved already-created
upcoming Sundays that had not opened and had no attendance.

## Verification

Automated action tests cover manual creation, correction of an existing record,
input validation, and duplicate conflicts. Before release, verify with an admin
account on desktop and mobile: select a scheduled event, save attendance for an
eligible member, reload to confirm persistence, then correct an absent record on
a completed event. Confirm the audit log records the administrator and reason.

## Reports by event

Admin Reports uses an event selector, defaulting to the most recent event that
has started. Each option includes its date and time to distinguish recurring
services. Select an event and optionally a department, then apply the filters.
The report shows late counts and late members grouped by event ID, so separate
services on the same date are not combined. CSV exports respect the event and
department selection and include a Late column.

The report API accepts an optional UUID `eventId` on both attendance-summary and
attendance.csv. When provided, it selects that event instead of applying date
bounds, while retaining church and department access restrictions. Existing
clients using date ranges continue to work.
