import { NotificationPublisher } from '../notifications/notification-publisher.service';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, count, eq, ilike, inArray, or } from 'drizzle-orm';
import { DATABASE, type Database } from '../database/database.module';
import {
  accountActionTokens,
  accountReviews,
  auditLogs,
  departmentMembers,
  departments,
  memberProfiles,
  notifications,
  primaryDepartmentAssignments,
  pushDeliveries,
  pushDevices,
  refreshTokens,
  roles,
  userRoles,
  users,
} from '../database/schema';
import { ListRegistrationsDto } from './dto/list-registrations.dto';

function isForeignKeyViolation(error: unknown): boolean {
  let current = error;
  for (let depth = 0; depth < 4; depth += 1) {
    if (typeof current !== 'object' || current === null) return false;
    if ('code' in current && current.code === '23503') return true;
    current = 'cause' in current ? current.cause : null;
  }
  return false;
}

@Injectable()
export class AdminRegistrationRepository {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly publisher: NotificationPublisher,
  ) {}

  async listPending(query: ListRegistrationsDto, churchId: string) {
    const search = query.search?.trim();
    const filters = [
      eq(users.accountStatus, 'PENDING_APPROVAL'),
      eq(users.churchId, churchId),
    ];
    if (query.requestedDepartmentId) {
      filters.push(
        eq(memberProfiles.requestedDepartmentId, query.requestedDepartmentId),
      );
    }
    if (search) {
      const pattern = `%${search}%`;
      const searchFilter = or(
        ilike(users.email, pattern),
        ilike(users.phone, pattern),
        ilike(memberProfiles.firstName, pattern),
        ilike(memberProfiles.lastName, pattern),
        ilike(memberProfiles.otherNames, pattern),
      );
      if (searchFilter) {
        filters.push(searchFilter);
      }
    }
    const where = and(...filters);
    const offset = (query.page - 1) * query.limit;
    const baseJoin = this.database
      .select({
        id: users.id,
        email: users.email,
        phone: users.phone,
        firstName: memberProfiles.firstName,
        lastName: memberProfiles.lastName,
        otherNames: memberProfiles.otherNames,
        requestedDepartmentId: memberProfiles.requestedDepartmentId,
        requestedDepartmentName: departments.name,
        emailVerifiedAt: users.emailVerifiedAt,
        createdAt: users.createdAt,
      })
      .from(users)
      .innerJoin(memberProfiles, eq(memberProfiles.userId, users.id))
      .leftJoin(
        departments,
        eq(departments.id, memberProfiles.requestedDepartmentId),
      );
    const [items, [{ total }]] = await Promise.all([
      baseJoin
        .where(where)
        .orderBy(asc(users.createdAt))
        .limit(query.limit)
        .offset(offset),
      this.database
        .select({ total: count() })
        .from(users)
        .innerJoin(memberProfiles, eq(memberProfiles.userId, users.id))
        .where(where),
    ]);

    return {
      items,
      total,
      page: query.page,
      limit: query.limit,
      totalPages: Math.ceil(total / query.limit),
    };
  }

  async listDepartmentOptions(churchId: string) {
    return this.database
      .select({ id: departments.id, name: departments.name })
      .from(departments)
      .where(
        and(eq(departments.churchId, churchId), eq(departments.isActive, true)),
      )
      .orderBy(asc(departments.name));
  }

  async findRegistration(userId: string, churchId: string) {
    const [registration] = await this.database
      .select({
        id: users.id,
        email: users.email,
        phone: users.phone,
        accountStatus: users.accountStatus,
        emailVerifiedAt: users.emailVerifiedAt,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
        firstName: memberProfiles.firstName,
        lastName: memberProfiles.lastName,
        otherNames: memberProfiles.otherNames,
        membershipStatus: memberProfiles.membershipStatus,
        requestedDepartmentId: memberProfiles.requestedDepartmentId,
        requestedDepartmentName: departments.name,
      })
      .from(users)
      .innerJoin(memberProfiles, eq(memberProfiles.userId, users.id))
      .leftJoin(
        departments,
        eq(departments.id, memberProfiles.requestedDepartmentId),
      )
      .where(and(eq(users.id, userId), eq(users.churchId, churchId)))
      .limit(1);

    if (!registration) {
      throw new NotFoundException('Registration not found.');
    }
    return registration;
  }

  async recordVerificationReminderRequest(input: {
    userId: string;
    reviewerId: string;
    reviewerChurchId: string;
    requestedIp?: string;
    userAgent?: string;
  }): Promise<void> {
    await this.database.insert(auditLogs).values({
      churchId: input.reviewerChurchId,
      actorUserId: input.reviewerId,
      action: 'EMAIL_VERIFICATION_REMINDER_REQUESTED',
      entityType: 'USER',
      entityId: input.userId,
      metadata: { channel: 'EMAIL' },
      requestedIp: input.requestedIp,
      userAgent: input.userAgent,
    });
  }

  async review(input: {
    userId: string;
    reviewerId: string;
    reviewerChurchId: string;
    approve: boolean;
    primaryDepartmentId?: string;
    additionalDepartmentIds?: string[];
    reason?: string;
    skipEmailVerification?: boolean;
    requestedIp?: string;
    userAgent?: string;
  }): Promise<void> {
    await this.database.transaction(async (transaction) => {
      const [account] = await transaction
        .select({
          id: users.id,
          churchId: users.churchId,
          accountStatus: users.accountStatus,
          emailVerifiedAt: users.emailVerifiedAt,
          memberId: memberProfiles.id,
        })
        .from(users)
        .innerJoin(memberProfiles, eq(memberProfiles.userId, users.id))
        .where(
          and(
            eq(users.id, input.userId),
            eq(users.churchId, input.reviewerChurchId),
          ),
        )
        .limit(1)
        .for('update');
      if (!account) {
        throw new NotFoundException('Registration not found.');
      }
      if (account.accountStatus !== 'PENDING_APPROVAL') {
        throw new ConflictException(
          'This registration has already been reviewed.',
        );
      }
      // An administrator who personally knows the applicant may vouch for
      // them instead of waiting on email verification. The bypass is explicit
      // and recorded in the audit log; rejection still requires verification.
      const verificationBypassed =
        !account.emailVerifiedAt &&
        input.approve &&
        input.skipEmailVerification === true;
      if (!account.emailVerifiedAt && !verificationBypassed) {
        throw new BadRequestException(
          'The email address must be verified before approval.',
        );
      }

      const nextStatus = input.approve ? 'ACTIVE' : 'REJECTED';
      const now = new Date();
      await transaction
        .update(users)
        .set({ accountStatus: nextStatus, updatedAt: now })
        .where(eq(users.id, account.id));

      if (input.approve) {
        if (!input.primaryDepartmentId) {
          throw new BadRequestException(
            'A primary department is required for approval.',
          );
        }
        const additionalDepartmentIds = [
          ...new Set(input.additionalDepartmentIds ?? []),
        ].filter((departmentId) => departmentId !== input.primaryDepartmentId);
        const selectedDepartmentIds = [
          input.primaryDepartmentId,
          ...additionalDepartmentIds,
        ];
        const selectedDepartments = await transaction
          .select({ id: departments.id })
          .from(departments)
          .where(
            and(
              inArray(departments.id, selectedDepartmentIds),
              eq(departments.churchId, account.churchId),
              eq(departments.isActive, true),
            ),
          );
        if (selectedDepartments.length !== selectedDepartmentIds.length) {
          throw new BadRequestException(
            'One or more selected departments do not exist.',
          );
        }
        const effectiveDate = now.toISOString().slice(0, 10);
        const memberships = await transaction
          .insert(departmentMembers)
          .values(
            selectedDepartmentIds.map((departmentId) => ({
              departmentId,
              memberId: account.memberId,
              joinedAt: effectiveDate,
              assignedBy: input.reviewerId,
            })),
          )
          .returning({
            id: departmentMembers.id,
            departmentId: departmentMembers.departmentId,
          });
        const primaryMembership = memberships.find(
          (membership) => membership.departmentId === input.primaryDepartmentId,
        );
        if (!primaryMembership) {
          throw new InternalServerErrorException(
            'The primary department membership could not be created.',
          );
        }
        await transaction.insert(primaryDepartmentAssignments).values({
          memberId: account.memberId,
          departmentMembershipId: primaryMembership.id,
          startsAt: effectiveDate,
          assignedBy: input.reviewerId,
        });

        const [memberRole] = await transaction
          .select({ id: roles.id })
          .from(roles)
          .where(eq(roles.name, 'MEMBER'))
          .limit(1);
        if (!memberRole) {
          throw new InternalServerErrorException(
            'The default member role is not configured.',
          );
        }
        await transaction
          .insert(userRoles)
          .values({ userId: account.id, roleId: memberRole.id })
          .onConflictDoNothing();
      }

      if (input.approve)
        await this.publisher.toUsers(
          transaction,
          [account.id],
          {
            churchId: account.churchId,
            actorUserId: input.reviewerId,
            type: 'ACCOUNT_APPROVED',
            title: 'Your account is approved',
            body: 'Welcome to ACMS. Your account is ready and your department assignments are available in your profile.',
          },
          `approval:${account.id}`,
        );

      await transaction.insert(accountReviews).values({
        userId: account.id,
        reviewedBy: input.reviewerId,
        previousStatus: 'PENDING_APPROVAL',
        newStatus: nextStatus,
        decision: input.approve ? 'APPROVED' : 'REJECTED',
        reason: input.reason,
      });
      await transaction.insert(auditLogs).values({
        churchId: account.churchId,
        actorUserId: input.reviewerId,
        action: input.approve
          ? 'REGISTRATION_APPROVED'
          : 'REGISTRATION_REJECTED',
        entityType: 'USER',
        entityId: account.id,
        previousData: { accountStatus: 'PENDING_APPROVAL' },
        newData: {
          accountStatus: nextStatus,
          ...(input.approve
            ? {
                primaryDepartmentId: input.primaryDepartmentId,
                additionalDepartmentIds: input.additionalDepartmentIds ?? [],
                ...(verificationBypassed
                  ? { emailVerificationBypassed: true }
                  : {}),
              }
            : {}),
        },
        metadata: input.reason ? { reason: input.reason } : undefined,
        requestedIp: input.requestedIp,
        userAgent: input.userAgent,
      });
    });
  }

  /**
   * Permanently removes a registration that was never approved, freeing the
   * email and phone for a fresh sign-up. Only PENDING_APPROVAL accounts are
   * eligible: they cannot sign in, so they own no church history. Anything
   * unexpected still referencing the account makes the foreign keys abort the
   * transaction, and the administrator is told to reject instead.
   */
  async deletePending(input: {
    userId: string;
    reviewerId: string;
    reviewerChurchId: string;
    requestedIp?: string;
    userAgent?: string;
  }): Promise<void> {
    try {
      await this.database.transaction(async (transaction) => {
        const [account] = await transaction
          .select({
            id: users.id,
            churchId: users.churchId,
            email: users.email,
            phone: users.phone,
            accountStatus: users.accountStatus,
            emailVerifiedAt: users.emailVerifiedAt,
            createdAt: users.createdAt,
            memberId: memberProfiles.id,
            firstName: memberProfiles.firstName,
            lastName: memberProfiles.lastName,
          })
          .from(users)
          .innerJoin(memberProfiles, eq(memberProfiles.userId, users.id))
          .where(
            and(
              eq(users.id, input.userId),
              eq(users.churchId, input.reviewerChurchId),
            ),
          )
          .limit(1)
          .for('update');
        if (!account) {
          throw new NotFoundException('Registration not found.');
        }
        if (account.accountStatus !== 'PENDING_APPROVAL') {
          throw new ConflictException(
            'Only registrations awaiting approval can be deleted.',
          );
        }

        const devices = transaction
          .select({ id: pushDevices.id })
          .from(pushDevices)
          .where(eq(pushDevices.userId, account.id));
        const received = transaction
          .select({ id: notifications.id })
          .from(notifications)
          .where(eq(notifications.recipientUserId, account.id));
        await transaction
          .delete(pushDeliveries)
          .where(
            or(
              inArray(pushDeliveries.deviceId, devices),
              inArray(pushDeliveries.notificationId, received),
            ),
          );
        await transaction
          .delete(pushDevices)
          .where(eq(pushDevices.userId, account.id));
        await transaction
          .delete(notifications)
          .where(eq(notifications.recipientUserId, account.id));
        await transaction
          .delete(accountActionTokens)
          .where(eq(accountActionTokens.userId, account.id));
        await transaction
          .delete(refreshTokens)
          .where(eq(refreshTokens.userId, account.id));
        await transaction
          .delete(userRoles)
          .where(eq(userRoles.userId, account.id));
        // Keep the applicant's own audit trail (e.g. email verification
        // requests); only detach it from the account being removed.
        await transaction
          .update(auditLogs)
          .set({ actorUserId: null })
          .where(eq(auditLogs.actorUserId, account.id));
        await transaction
          .delete(memberProfiles)
          .where(eq(memberProfiles.id, account.memberId));
        await transaction.delete(users).where(eq(users.id, account.id));

        await transaction.insert(auditLogs).values({
          churchId: account.churchId,
          actorUserId: input.reviewerId,
          action: 'REGISTRATION_DELETED',
          entityType: 'USER',
          entityId: account.id,
          previousData: {
            accountStatus: account.accountStatus,
            email: account.email,
            phone: account.phone,
            firstName: account.firstName,
            lastName: account.lastName,
            emailVerified: account.emailVerifiedAt !== null,
            registeredAt: account.createdAt.toISOString(),
          },
          requestedIp: input.requestedIp,
          userAgent: input.userAgent,
        });
      });
    } catch (error: unknown) {
      if (isForeignKeyViolation(error)) {
        throw new ConflictException(
          'This registration has linked records and cannot be deleted. Reject it instead.',
        );
      }
      throw error;
    }
  }
}
