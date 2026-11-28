import { randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { eq } from 'drizzle-orm';
import * as schema from '../database/schema';
import type { Database } from '../database/database.module';
import { NotificationPublisher } from '../notifications/notification-publisher.service';
import { BirthdaysRepository } from './birthdays.repository';
import { BirthdaysService } from './birthdays.service';

/** Opt-in: runs against a throwaway schema in this PostgreSQL database. */
const databaseUrl =
  process.env.BIRTHDAYS_TEST_DATABASE_URL ??
  process.env.EVENTS_TEST_DATABASE_URL;
const describeDatabase = databaseUrl ? describe : describe.skip;

// 08:00 in Accra on 28 November 2026: after the 07:00 announcement hour.
const MORNING = new Date('2026-11-28T08:00:00Z');

describeDatabase('Birthdays with PostgreSQL', () => {
  let adminPool: Pool;
  let pool: Pool;
  let database: Database;
  let repository: BirthdaysRepository;
  let service: BirthdaysService;
  let churchId: string;
  const schemaName = `birthdays_test_${randomUUID().replaceAll('-', '')}`;

  async function person(
    firstName: string,
    dateOfBirth: string | null,
    roles: string[] = ['MEMBER'],
  ) {
    const [user] = await database
      .insert(schema.users)
      .values({
        churchId,
        email: `${randomUUID()}@example.test`,
        passwordHash: 'test-only-hash',
        accountStatus: 'ACTIVE',
        emailVerifiedAt: new Date(),
      })
      .returning();
    const [profile] = await database
      .insert(schema.memberProfiles)
      .values({ userId: user.id, firstName, lastName: 'Test', dateOfBirth })
      .returning();
    for (const name of roles) {
      const [role] = await database
        .select()
        .from(schema.roles)
        .where(eq(schema.roles.name, name));
      await database
        .insert(schema.userRoles)
        .values({ userId: user.id, roleId: role.id });
    }
    return {
      id: user.id,
      churchId,
      email: user.email,
      roles,
      memberId: profile.id,
    };
  }

  async function lead(leaderMemberId: string, memberIds: string[]) {
    const [department] = await database
      .insert(schema.departments)
      .values({ churchId, name: 'Choir', slug: randomUUID() })
      .returning();
    await database.insert(schema.departmentLeaders).values({
      departmentId: department.id,
      memberId: leaderMemberId,
      startsAt: '2026-01-01',
    });
    await database.insert(schema.departmentMembers).values(
      memberIds.map((memberId) => ({
        departmentId: department.id,
        memberId,
        joinedAt: '2026-01-01',
      })),
    );
  }

  async function noticesFor(userId: string) {
    return database
      .select()
      .from(schema.notifications)
      .where(eq(schema.notifications.recipientUserId, userId));
  }

  beforeAll(async () => {
    adminPool = new Pool({ connectionString: databaseUrl });
    await adminPool.query('CREATE EXTENSION IF NOT EXISTS btree_gist');
    await adminPool.query(`CREATE SCHEMA "${schemaName}"`);
    pool = new Pool({
      connectionString: databaseUrl,
      options: `-c search_path=${schemaName},public`,
    });
    const files = (await readdir(resolve(__dirname, '../../drizzle')))
      .filter((file) => file.endsWith('.sql'))
      .sort();
    for (const file of files)
      await pool.query(
        await readFile(resolve(__dirname, '../../drizzle', file), 'utf8'),
      );
    database = drizzle(pool, { schema });
    repository = new BirthdaysRepository(database, new NotificationPublisher());
    service = new BirthdaysService(repository);
    await database
      .insert(schema.roles)
      .values(
        ['MEMBER', 'PASTOR', 'DEPARTMENT_LEADER'].map((name) => ({ name })),
      )
      .onConflictDoNothing();
  }, 60000);

  afterAll(async () => {
    await pool?.end();
    if (adminPool) {
      await adminPool.query(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
      await adminPool.end();
    }
  });

  beforeEach(async () => {
    await pool.query('TRUNCATE churches CASCADE');
    const [church] = await database
      .insert(schema.churches)
      .values({ name: 'Arrows Church', slug: 'arrows' })
      .returning();
    churchId = church.id;
  });

  it('announces once a day with role-specific links and a personal greeting', async () => {
    const ama = await person('Ama', '1990-11-28');
    const kofi = await person('Kofi', '1985-03-02');
    const pastor = await person('Pat', '1970-06-01', ['MEMBER', 'PASTOR']);
    const leader = await person('Lee', '1980-07-07', [
      'MEMBER',
      'DEPARTMENT_LEADER',
    ]);
    const otherLeader = await person('Ola', '1981-08-08', [
      'MEMBER',
      'DEPARTMENT_LEADER',
    ]);
    await lead(leader.memberId, [ama.memberId]);
    await lead(otherLeader.memberId, [kofi.memberId]);

    // Before 07:00 local time nothing is sent.
    expect(await repository.announceDue(new Date('2026-11-28T06:30:00Z'))).toBe(
      0,
    );
    expect(await noticesFor(kofi.id)).toHaveLength(0);

    expect(await repository.announceDue(MORNING)).toBe(1);

    const [kofiNotice] = await noticesFor(kofi.id);
    expect(kofiNotice).toMatchObject({
      type: 'BIRTHDAY_TODAY',
      title: "🎂 Today is Ama Test's birthday",
      link: '/member/notifications',
    });
    expect((await noticesFor(pastor.id))[0].link).toBe('/pastor/birthdays');
    expect((await noticesFor(leader.id))[0].link).toBe('/leader/birthdays');
    // A leader whose team has no celebrant gets the ordinary notice.
    expect((await noticesFor(otherLeader.id))[0].link).toBe(
      '/member/notifications',
    );

    const amaNotices = await noticesFor(ama.id);
    expect(amaNotices).toHaveLength(1);
    expect(amaNotices[0]).toMatchObject({
      type: 'BIRTHDAY_GREETING',
      title: '🎉 Happy birthday, Ama!',
    });

    // Running again the same day sends nothing new.
    expect(await repository.announceDue(MORNING)).toBe(0);
    expect(await noticesFor(kofi.id)).toHaveLength(1);
  });

  it('celebrates 29 February birthdays on 28 February in non-leap years', async () => {
    const leap = await person('Leah', '2000-02-29');
    const friend = await person('Fred', null);
    await repository.announceDue(new Date('2027-02-28T08:00:00Z'));
    expect((await noticesFor(friend.id))[0].title).toBe(
      "🎂 Today is Leah Test's birthday",
    );
    expect((await noticesFor(leap.id))[0].type).toBe('BIRTHDAY_GREETING');
  });

  it('lets a leader wish their own team member once, on the birthday only', async () => {
    jest.useFakeTimers({
      now: MORNING,
      doNotFake: ['nextTick', 'setImmediate'],
    });
    try {
      const ama = await person('Ama', '1990-11-28');
      const outsider = await person('Oti', '1991-11-28');
      const tomorrow = await person('Tom', '1992-11-29');
      const leader = await person('Lee', '1980-07-07', [
        'MEMBER',
        'DEPARTMENT_LEADER',
      ]);
      await lead(leader.memberId, [ama.memberId, tomorrow.memberId]);

      const listed = await service.list(undefined, leader);
      expect(listed.celebrants.map((item) => item.firstName)).toEqual([
        'Ama',
        'Tom',
      ]);

      await service.sendWish(
        { memberId: ama.memberId, message: 'Happy birthday, Ama!' },
        leader,
      );
      const [wishNotice] = await noticesFor(ama.id);
      expect(wishNotice).toMatchObject({
        type: 'BIRTHDAY_WISH',
        title: '🎉 A birthday wish from Lee Test',
        body: 'Happy birthday, Ama!',
        actorUserId: leader.id,
      });
      const [audit] = await database
        .select()
        .from(schema.auditLogs)
        .where(eq(schema.auditLogs.action, 'BIRTHDAY_WISH_SENT'));
      expect(JSON.stringify(audit.newData)).not.toContain('Happy birthday');

      await expect(
        service.sendWish({ memberId: ama.memberId, message: 'Again' }, leader),
      ).rejects.toThrow('already sent');
      await expect(
        service.sendWish(
          { memberId: outsider.memberId, message: 'Hi' },
          leader,
        ),
      ).rejects.toThrow('departments you lead');
      await expect(
        service.sendWish(
          { memberId: tomorrow.memberId, message: 'Hi' },
          leader,
        ),
      ).rejects.toThrow("on Tom's birthday");

      const relisted = await service.list(undefined, leader);
      expect(relisted.celebrants[0].wishSentAt).not.toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });
});
