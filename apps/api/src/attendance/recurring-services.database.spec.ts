import { randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { asc } from 'drizzle-orm';
import * as schema from '../database/schema';
import type { Database } from '../database/database.module';
import { NotificationPublisher } from '../notifications/notification-publisher.service';
import { AttendanceRepository } from './attendance.repository';

/** Opt-in: runs against a throwaway schema in this PostgreSQL database. */
const databaseUrl =
  process.env.RECURRING_TEST_DATABASE_URL ??
  process.env.EVENTS_TEST_DATABASE_URL;
const describeDatabase = databaseUrl ? describe : describe.skip;

const MIGRATION = '0042_recurring_service_attendance_times.sql';

describeDatabase('Recurring Sunday service times with PostgreSQL', () => {
  let adminPool: Pool;
  let pool: Pool;
  let database: Database;
  let files: string[];
  const schemaName = `recurring_test_${randomUUID().replaceAll('-', '')}`;
  const migration = (file: string) =>
    readFile(resolve(__dirname, '../../drizzle', file), 'utf8');

  beforeAll(async () => {
    adminPool = new Pool({ connectionString: databaseUrl });
    await adminPool.query('CREATE EXTENSION IF NOT EXISTS btree_gist');
    await adminPool.query(`CREATE SCHEMA "${schemaName}"`);
    pool = new Pool({
      connectionString: databaseUrl,
      options: `-c search_path=${schemaName},public`,
    });
    files = (await readdir(resolve(__dirname, '../../drizzle')))
      .filter((file) => file.endsWith('.sql'))
      .sort();
    // Stop before 0042 so the test can seed data in the old shape.
    for (const file of files.filter((name) => name < MIGRATION))
      await pool.query(await migration(file));
    database = drizzle(pool, { schema });
  }, 60000);

  afterAll(async () => {
    await pool?.end();
    if (adminPool) {
      await adminPool.query(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
      await adminPool.end();
    }
  });

  it('moves upcoming services to the new times and creates new ones with them', async () => {
    const {
      rows: [church],
    } = await pool.query<{ id: string }>(
      `INSERT INTO churches (name, slug) VALUES ('Arrows', 'arrows') RETURNING id`,
    );
    const {
      rows: [user],
    } = await pool.query<{ id: string }>(
      `INSERT INTO users (church_id, email, password_hash, account_status)
       VALUES ($1, 'admin@example.test', 'x', 'ACTIVE') RETURNING id`,
      [church.id],
    );
    const {
      rows: [member],
    } = await pool.query<{ id: string }>(
      `INSERT INTO member_profiles (user_id, first_name, last_name)
       VALUES ($1, 'Ama', 'Mensah') RETURNING id`,
      [user.id],
    );
    // The templates as they were before this change.
    const {
      rows: [normal, trumpets],
    } = await pool.query<{ id: string }>(
      `INSERT INTO recurring_service_templates
         (church_id, name, recurrence_rule, starts_at_local, duration_minutes,
          priority, latitude, longitude, geofence_radius_meters, created_by)
       VALUES
         ($1, 'Normal Service', 'EVERY_SUNDAY', '08:40', 195, 10, 5.6, -0.2, 100, $2),
         ($1, 'Day of Trumpets', 'FIRST_SUNDAY', '08:40', 200, 100, 5.6, -0.2, 100, $2)
       RETURNING id`,
      [church.id, user.id],
    );
    const oldEvent = (templateId: string, day: string) =>
      pool.query<{ id: string }>(
        `INSERT INTO events (church_id, name, event_type, recurring_template_id,
           starts_at, ends_at, attendance_opens_at, attendance_closes_at,
           early_until, late_after, latitude, longitude, geofence_radius_meters,
           status, created_by)
         VALUES ($1, 'Service', 'SUNDAY_SERVICE', $2,
           $3::date + time '08:40', $3::date + time '11:55', $3::date,
           $3::date + time '11:55', $3::date + time '08:40',
           $3::date + time '08:50', 5.6, -0.2, 100, 'SCHEDULED', $4)
         RETURNING id`,
        [church.id, templateId, day, user.id],
      );
    // Two weeks out: will move. Three weeks out with a check-in: must not move.
    const upcoming = (await oldEvent(trumpets.id, '2099-03-01')).rows[0];
    const recorded = (await oldEvent(normal.id, '2099-03-08')).rows[0];
    await pool.query(
      `INSERT INTO attendance_records (event_id, member_id, status, method)
       VALUES ($1, $2, 'ABSENT', 'SYSTEM')`,
      [recorded.id, member.id],
    );

    await pool.query(await migration(MIGRATION));
    for (const file of files.filter((name) => name > MIGRATION))
      await pool.query(await migration(file));

    const { rows: templates } = await pool.query(
      `SELECT name, starts_at_local, duration_minutes, attendance_opens_local,
              attendance_closes_local, late_after_local
       FROM recurring_service_templates ORDER BY name`,
    );
    for (const template of templates)
      expect(template).toMatchObject({
        starts_at_local: '08:00',
        duration_minutes: 270,
        attendance_opens_local: '06:00',
        attendance_closes_local: '13:30',
        late_after_local: '10:30',
      });

    const {
      rows: [moved],
    } = await pool.query<Record<string, unknown>>(
      `SELECT * FROM events WHERE id = $1`,
      [upcoming.id],
    );
    expect(moved).toMatchObject({
      starts_at: new Date('2099-03-01T08:00:00Z'),
      ends_at: new Date('2099-03-01T12:30:00Z'),
      attendance_opens_at: new Date('2099-03-01T06:00:00Z'),
      attendance_closes_at: new Date('2099-03-01T13:30:00Z'),
      early_until: new Date('2099-03-01T08:00:00Z'),
      late_after: new Date('2099-03-01T10:30:00Z'),
    });
    const {
      rows: [kept],
    } = await pool.query<{ starts_at: Date }>(
      `SELECT starts_at FROM events WHERE id = $1`,
      [recorded.id],
    );
    expect(kept.starts_at).toEqual(new Date('2099-03-08T08:40:00Z'));

    // Newly created Sundays use the template times.
    await pool.query(`DELETE FROM events WHERE id <> ALL($1)`, [
      [upcoming.id, recorded.id],
    ]);
    const repository = new AttendanceRepository(
      database,
      new NotificationPublisher(),
    );
    // Saturday 28 Nov 2026: tomorrow is a normal Sunday, 6 Dec is a first Sunday.
    await repository.ensureRecurringEvents(
      church.id,
      new Date('2026-11-28T12:00:00Z'),
    );
    const created = await database
      .select()
      .from(schema.events)
      .orderBy(asc(schema.events.startsAt))
      .limit(2);
    expect(created.map((event) => event.name)).toEqual([
      'Normal Service',
      'Day of Trumpets',
    ]);
    expect(created[0]).toMatchObject({
      startsAt: new Date('2026-11-29T08:00:00Z'),
      endsAt: new Date('2026-11-29T12:30:00Z'),
      attendanceOpensAt: new Date('2026-11-29T06:00:00Z'),
      attendanceClosesAt: new Date('2026-11-29T13:30:00Z'),
      earlyUntil: new Date('2026-11-29T08:00:00Z'),
      lateAfter: new Date('2026-11-29T10:30:00Z'),
    });
    expect(created[1].lateAfter).toEqual(new Date('2026-12-06T10:30:00Z'));
  });
});
