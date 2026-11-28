import { randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '../database/schema';
import type { Database } from '../database/database.module';
import { NotificationPublisher } from '../notifications/notification-publisher.service';
import { EventsRepository } from '../events/events.repository';
import { AttendanceRepository } from './attendance.repository';

/** Opt-in: runs against a throwaway schema in this PostgreSQL database. */
const databaseUrl =
  process.env.RECURRING_TEST_DATABASE_URL ??
  process.env.EVENTS_TEST_DATABASE_URL;
const describeDatabase = databaseUrl ? describe : describe.skip;

const MIGRATION = '0044_recurring_service_creator.sql';

describeDatabase('Sunday services for templates without a creator', () => {
  let adminPool: Pool;
  let pool: Pool;
  let database: Database;
  let files: string[];
  const schemaName = `creator_test_${randomUUID().replaceAll('-', '')}`;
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

  const one = async (text: string, values: unknown[] = []) =>
    (await pool.query<{ id: string }>(text, values)).rows[0].id;
  const sundays = async (churchId: string) =>
    (
      await pool.query(
        `SELECT 1 FROM events WHERE church_id = $1 AND recurring_template_id IS NOT NULL`,
        [churchId],
      )
    ).rowCount;

  it('backfills the creator from an admin so members get Sunday services', async () => {
    const church = await one(
      `INSERT INTO churches (name, slug) VALUES ('Arrows', 'arrows-c') RETURNING id`,
    );
    const admin = await one(
      `INSERT INTO users (church_id, email, password_hash, account_status)
       VALUES ($1, 'admin-c@example.test', 'x', 'ACTIVE') RETURNING id`,
      [church],
    );
    await pool.query(
      `INSERT INTO user_roles (user_id, role_id)
       SELECT $1, id FROM roles WHERE name = 'ADMIN'`,
      [admin],
    );
    // Location set, creator missing: the production state.
    await pool.query(
      `INSERT INTO recurring_service_templates
         (church_id, name, recurrence_rule, starts_at_local, duration_minutes, priority,
          attendance_opens_local, attendance_closes_local, late_after_local,
          latitude, longitude, geofence_radius_meters)
       VALUES ($1, 'Normal Service', 'EVERY_SUNDAY', '08:00', 270, 10,
          '06:00', '13:30', '10:30', 5.6, -0.2, 100)
       ON CONFLICT (church_id, name) DO UPDATE SET
         latitude = 5.6, longitude = -0.2, geofence_radius_meters = 100, created_by = NULL`,
      [church],
    );
    const repository = new AttendanceRepository(
      database,
      new NotificationPublisher(),
    );
    const now = new Date('2026-11-28T12:00:00Z');
    await repository.ensureRecurringEvents(church, now);
    expect(await sundays(church)).toBe(0);

    await pool.query(await migration(MIGRATION));
    for (const file of files.filter((name) => name > MIGRATION))
      await pool.query(await migration(file));

    await repository.ensureRecurringEvents(church, now);
    expect(await sundays(church)).toBeGreaterThan(0);
  });

  it('saving the check-in location fills in a missing creator', async () => {
    const church = await one(
      `INSERT INTO churches (name, slug) VALUES ('Second', 'second-c') RETURNING id`,
    );
    const admin = await one(
      `INSERT INTO users (church_id, email, password_hash, account_status)
       VALUES ($1, 'admin-d@example.test', 'x', 'ACTIVE') RETURNING id`,
      [church],
    );
    await pool.query(
      `INSERT INTO recurring_service_templates
         (church_id, name, recurrence_rule, starts_at_local, duration_minutes, priority,
          attendance_opens_local, attendance_closes_local, late_after_local)
       VALUES ($1, 'Normal Service', 'EVERY_SUNDAY', '08:00', 270, 10,
          '06:00', '13:30', '10:30')
       ON CONFLICT (church_id, name) DO UPDATE SET created_by = NULL, latitude = NULL`,
      [church],
    );
    const events = new EventsRepository(database, new NotificationPublisher());
    expect(
      (await events.listRecurringDefaults(church)).every(
        (t) => !t.readyToPublish,
      ),
    ).toBe(true);

    await events.updateGeofenceSettings(
      {
        locationName: 'Goshen Sanctuary',
        latitude: 5.6,
        longitude: -0.2,
        geofenceRadiusMeters: 120,
        maximumAccuracyMeters: 50,
      },
      { id: admin, churchId: church },
    );

    expect(
      (await events.listRecurringDefaults(church)).every(
        (t) => t.readyToPublish,
      ),
    ).toBe(true);
    await new AttendanceRepository(
      database,
      new NotificationPublisher(),
    ).ensureRecurringEvents(church, new Date('2026-11-28T12:00:00Z'));
    expect(await sundays(church)).toBeGreaterThan(0);
  });
});
