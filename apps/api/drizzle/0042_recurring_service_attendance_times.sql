-- Recurring Sunday services carry their own attendance window and late
-- threshold as local clock times (church time zone), instead of the old
-- "open at midnight, close at the end, late 10 minutes after the start" rule.
ALTER TABLE recurring_service_templates
  ADD COLUMN IF NOT EXISTS attendance_opens_local varchar(5),
  ADD COLUMN IF NOT EXISTS attendance_closes_local varchar(5),
  ADD COLUMN IF NOT EXISTS late_after_local varchar(5);

-- Normal Sunday service and Day of Trumpets: service 08:00-12:30,
-- attendance 06:00-13:30, late after 10:30.
UPDATE recurring_service_templates
SET starts_at_local = '08:00',
    duration_minutes = 270,
    attendance_opens_local = '06:00',
    attendance_closes_local = '13:30',
    late_after_local = '10:30',
    updated_at = now()
WHERE name IN ('Normal Service', 'Day of Trumpets');

-- Any other template keeps its previous behaviour as closely as clock times allow.
UPDATE recurring_service_templates
SET attendance_opens_local = COALESCE(attendance_opens_local, '00:00'),
    attendance_closes_local = COALESCE(
      attendance_closes_local,
      to_char(starts_at_local::time + make_interval(mins => duration_minutes), 'HH24:MI')
    ),
    late_after_local = COALESCE(
      late_after_local,
      to_char(starts_at_local::time + interval '10 minutes', 'HH24:MI')
    );

ALTER TABLE recurring_service_templates
  ALTER COLUMN attendance_opens_local SET NOT NULL,
  ALTER COLUMN attendance_closes_local SET NOT NULL,
  ALTER COLUMN late_after_local SET NOT NULL;

ALTER TABLE recurring_service_templates
  DROP CONSTRAINT IF EXISTS recurring_service_attendance_times_valid;
ALTER TABLE recurring_service_templates
  ADD CONSTRAINT recurring_service_attendance_times_valid CHECK (
    attendance_opens_local ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
    AND attendance_closes_local ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
    AND late_after_local ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
    AND attendance_opens_local <= starts_at_local
    AND attendance_opens_local < attendance_closes_local
    AND late_after_local BETWEEN attendance_opens_local AND attendance_closes_local
  );

-- Move upcoming recurring services that have not opened and have no
-- attendance yet onto their template's times. Every SET expression reads the
-- row's original starts_at, so the service day is computed consistently. Past and in-progress services
-- keep the times members were recorded against.
UPDATE events e
SET starts_at = ((e.starts_at AT TIME ZONE c.timezone)::date + t.starts_at_local::time) AT TIME ZONE c.timezone,
    ends_at = ((e.starts_at AT TIME ZONE c.timezone)::date + t.starts_at_local::time) AT TIME ZONE c.timezone
      + make_interval(mins => t.duration_minutes),
    attendance_opens_at = ((e.starts_at AT TIME ZONE c.timezone)::date + t.attendance_opens_local::time) AT TIME ZONE c.timezone,
    attendance_closes_at = ((e.starts_at AT TIME ZONE c.timezone)::date + t.attendance_closes_local::time) AT TIME ZONE c.timezone,
    early_until = ((e.starts_at AT TIME ZONE c.timezone)::date + t.starts_at_local::time) AT TIME ZONE c.timezone,
    late_after = ((e.starts_at AT TIME ZONE c.timezone)::date + t.late_after_local::time) AT TIME ZONE c.timezone,
    updated_at = now()
FROM recurring_service_templates t
JOIN churches c ON c.id = t.church_id
WHERE e.recurring_template_id = t.id
  AND e.status = 'SCHEDULED'
  AND e.attendance_opens_at > now()
  AND e.attendance_finalized_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM attendance_records a WHERE a.event_id = e.id);
