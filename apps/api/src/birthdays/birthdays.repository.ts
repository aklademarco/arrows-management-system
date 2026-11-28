import { Inject, Injectable } from '@nestjs/common';
import {
  and,
  asc,
  between,
  eq,
  inArray,
  isNotNull,
  ne,
  sql,
  type SQL,
} from 'drizzle-orm';
import { DATABASE, type Database } from '../database/database.module';
import {
  auditLogs,
  birthdayAnnouncementRuns,
  birthdayWishes,
  churches,
  memberProfiles,
  users,
} from '../database/schema';
import { ledByUserCondition } from '../departments/leader-team-scope';
import {
  NotificationPublisher,
  type NotificationTransaction,
} from '../notifications/notification-publisher.service';
import {
  ANNOUNCEMENT_HOUR,
  birthDaysCelebratedOn,
  birthdayAnnouncement,
  churchClock,
} from './birthday-dates';

/** Whose birthdays a viewer may see: the whole church, or a leader's team. */
export type BirthdayScope =
  { kind: 'CHURCH' } | { kind: 'TEAM'; leaderUserId: string; today: string };

const PASTOR_LINK = '/pastor/birthdays';
const LEADER_LINK = '/leader/birthdays';

function hasRole(userId: SQL | typeof users.id, role: string) {
  return sql<boolean>`exists (
    select 1 from user_roles ur join roles r on r.id = ur.role_id
    where ur.user_id = ${userId} and r.name = ${role}
  )`;
}

@Injectable()
export class BirthdaysRepository {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly publisher: NotificationPublisher,
  ) {}

  async churchTimeZone(churchId: string) {
    const [church] = await this.database
      .select({ timeZone: churches.timezone })
      .from(churches)
      .where(eq(churches.id, churchId));
    return church?.timeZone ?? 'Africa/Accra';
  }

  /** Active members, in the church and scope, who can be celebrated. */
  private celebrantCondition(churchId: string, scope: BirthdayScope) {
    return and(
      eq(users.churchId, churchId),
      eq(users.accountStatus, 'ACTIVE'),
      eq(memberProfiles.membershipStatus, 'ACTIVE'),
      isNotNull(memberProfiles.dateOfBirth),
      scope.kind === 'TEAM'
        ? ledByUserCondition(
            memberProfiles.id,
            scope.leaderUserId,
            churchId,
            scope.today,
          )
        : undefined,
    );
  }

  private celebrantColumns = {
    memberId: memberProfiles.id,
    userId: memberProfiles.userId,
    firstName: memberProfiles.firstName,
    lastName: memberProfiles.lastName,
    otherNames: memberProfiles.otherNames,
    profilePhotoUrl: memberProfiles.profilePhotoUrl,
    dateOfBirth: sql<string>`${memberProfiles.dateOfBirth}::text`,
  };

  /** Members in scope whose birth month is `month` (1–12). */
  async celebrantsInMonth(
    churchId: string,
    month: number,
    scope: BirthdayScope,
  ) {
    return this.database
      .select(this.celebrantColumns)
      .from(memberProfiles)
      .innerJoin(users, eq(users.id, memberProfiles.userId))
      .where(
        and(
          this.celebrantCondition(churchId, scope),
          sql`extract(month from ${memberProfiles.dateOfBirth}) = ${month}`,
        ),
      )
      .orderBy(
        sql`extract(day from ${memberProfiles.dateOfBirth})`,
        asc(memberProfiles.firstName),
        asc(memberProfiles.lastName),
      );
  }

  async findCelebrant(
    churchId: string,
    memberId: string,
    scope: BirthdayScope,
  ) {
    const [celebrant] = await this.database
      .select(this.celebrantColumns)
      .from(memberProfiles)
      .innerJoin(users, eq(users.id, memberProfiles.userId))
      .where(
        and(
          eq(memberProfiles.id, memberId),
          this.celebrantCondition(churchId, scope),
        ),
      );
    return celebrant ?? null;
  }

  /** Wishes the sender has sent for birthdays between two dates. */
  async wishesSentBy(senderUserId: string, from: string, to: string) {
    return this.database
      .select({
        celebrantMemberId: birthdayWishes.celebrantMemberId,
        celebrationDate: sql<string>`${birthdayWishes.celebrationDate}::text`,
        createdAt: birthdayWishes.createdAt,
      })
      .from(birthdayWishes)
      .where(
        and(
          eq(birthdayWishes.senderUserId, senderUserId),
          between(birthdayWishes.celebrationDate, from, to),
        ),
      );
  }

  async senderName(userId: string) {
    const [sender] = await this.database
      .select({
        firstName: memberProfiles.firstName,
        lastName: memberProfiles.lastName,
      })
      .from(memberProfiles)
      .where(eq(memberProfiles.userId, userId));
    return sender ? `${sender.firstName} ${sender.lastName}` : null;
  }

  /**
   * Saves the wish, notifies the celebrant and audits it in one transaction.
   * Returns null when the sender already wished this celebrant this birthday.
   */
  async createWish(input: {
    churchId: string;
    senderUserId: string;
    senderName: string;
    celebrantMemberId: string;
    celebrantUserId: string;
    celebrationDate: string;
    message: string;
  }) {
    return this.database.transaction(async (tx) => {
      const [wish] = await tx
        .insert(birthdayWishes)
        .values({
          churchId: input.churchId,
          senderUserId: input.senderUserId,
          celebrantMemberId: input.celebrantMemberId,
          celebrationDate: input.celebrationDate,
          message: input.message,
        })
        .onConflictDoNothing()
        .returning({
          id: birthdayWishes.id,
          createdAt: birthdayWishes.createdAt,
        });
      if (!wish) return null;
      await this.publisher.toUsers(tx, [input.celebrantUserId], {
        churchId: input.churchId,
        actorUserId: input.senderUserId,
        type: 'BIRTHDAY_WISH',
        title: `🎉 A birthday wish from ${input.senderName}`,
        body: input.message,
      });
      await tx.insert(auditLogs).values({
        churchId: input.churchId,
        actorUserId: input.senderUserId,
        action: 'BIRTHDAY_WISH_SENT',
        entityType: 'BIRTHDAY_WISH',
        entityId: wish.id,
        // The message is private to the celebrant, so it is not copied here.
        newData: {
          celebrantMemberId: input.celebrantMemberId,
          celebrationDate: input.celebrationDate,
        },
      });
      return wish;
    });
  }

  /**
   * Queues today's birthday notices for every church whose local time has
   * reached the announcement hour. Each church and day is announced once.
   */
  async announceDue(now = new Date()) {
    const allChurches = await this.database
      .select({
        id: churches.id,
        name: churches.name,
        timeZone: churches.timezone,
      })
      .from(churches);
    let announced = 0;
    for (const church of allChurches) {
      const clock = churchClock(now, church.timeZone);
      if (clock.hour < ANNOUNCEMENT_HOUR) continue;
      const queued = await this.database.transaction(async (tx) =>
        this.announceChurchDay(tx, church, clock.date),
      );
      if (queued) announced += 1;
    }
    return announced;
  }

  private async announceChurchDay(
    tx: NotificationTransaction,
    church: { id: string; name: string },
    date: string,
  ) {
    const [done] = await tx
      .select({ id: birthdayAnnouncementRuns.id })
      .from(birthdayAnnouncementRuns)
      .where(
        and(
          eq(birthdayAnnouncementRuns.churchId, church.id),
          eq(birthdayAnnouncementRuns.celebrationDate, date),
        ),
      );
    if (done) return false;

    const { month, days } = birthDaysCelebratedOn(date);
    const celebrants = await tx
      .select(this.celebrantColumns)
      .from(memberProfiles)
      .innerJoin(users, eq(users.id, memberProfiles.userId))
      .where(
        and(
          this.celebrantCondition(church.id, { kind: 'CHURCH' }),
          sql`extract(month from ${memberProfiles.dateOfBirth}) = ${month}`,
          sql`extract(day from ${memberProfiles.dateOfBirth}) in (${sql.join(
            days.map((day) => sql`${day}`),
            sql`, `,
          )})`,
        ),
      )
      .orderBy(asc(memberProfiles.firstName), asc(memberProfiles.lastName));

    // Claim the day first: a concurrent or repeated run inserts nothing here.
    const [run] = await tx
      .insert(birthdayAnnouncementRuns)
      .values({
        churchId: church.id,
        celebrationDate: date,
        celebrantCount: celebrants.length,
      })
      .onConflictDoNothing()
      .returning({ id: birthdayAnnouncementRuns.id });
    if (!run || celebrants.length === 0) return false;

    const celebrantIds = celebrants.map((person) => person.memberId);
    const recipients = await tx
      .select({
        userId: users.id,
        isPastor: hasRole(users.id, 'PASTOR'),
      })
      .from(users)
      .leftJoin(memberProfiles, eq(memberProfiles.userId, users.id))
      .where(
        and(
          eq(users.churchId, church.id),
          eq(users.accountStatus, 'ACTIVE'),
          sql`(${memberProfiles.membershipStatus} = 'ACTIVE' or ${hasRole(users.id, 'PASTOR')})`,
        ),
      );
    // Leaders who lead at least one of today's celebrants (other than themselves).
    const leadersOfCelebrants = new Set(
      (
        await tx
          .selectDistinct({ userId: users.id })
          .from(users)
          .innerJoin(memberProfiles, inArray(memberProfiles.id, celebrantIds))
          .where(
            and(
              eq(users.churchId, church.id),
              eq(users.accountStatus, 'ACTIVE'),
              ne(memberProfiles.userId, users.id),
              ledByUserCondition(memberProfiles.id, users.id, church.id, date),
            ),
          )
      ).map((row) => row.userId),
    );

    // Group recipients who receive an identical notice into one insert.
    const groups = new Map<
      string,
      { userIds: string[]; names: string[]; link: string | null }
    >();
    for (const recipient of recipients) {
      const names = celebrants
        .filter((person) => person.userId !== recipient.userId)
        .map((person) => `${person.firstName} ${person.lastName}`);
      if (!names.length) continue;
      const link = recipient.isPastor
        ? PASTOR_LINK
        : leadersOfCelebrants.has(recipient.userId)
          ? LEADER_LINK
          : null;
      const key = `${link}|${names.join('|')}`;
      const group = groups.get(key) ?? { userIds: [], names, link };
      group.userIds.push(recipient.userId);
      groups.set(key, group);
    }

    const expiresAt = new Date(Date.now() + 24 * 3600000);
    for (const group of groups.values()) {
      await this.publisher.toUsers(
        tx,
        group.userIds,
        {
          churchId: church.id,
          type: 'BIRTHDAY_TODAY',
          ...birthdayAnnouncement(group.names, group.link !== null),
          ...(group.link ? { link: group.link } : {}),
          expiresAt,
        },
        `birthday:${church.id}:${date}`,
      );
    }

    for (const celebrant of celebrants) {
      await this.publisher.toUsers(
        tx,
        [celebrant.userId],
        {
          churchId: church.id,
          type: 'BIRTHDAY_GREETING',
          title: `🎉 Happy birthday, ${celebrant.firstName}!`,
          body: `Everyone at ${church.name} is celebrating you today. Have a blessed birthday!`,
          expiresAt,
        },
        `birthday-greeting:${church.id}:${date}`,
      );
    }
    return true;
  }
}
