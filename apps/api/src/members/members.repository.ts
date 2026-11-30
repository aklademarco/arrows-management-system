import { NotificationPublisher } from '../notifications/notification-publisher.service';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  and,
  asc,
  count,
  eq,
  gt,
  ilike,
  inArray,
  isNull,
  lte,
  notInArray,
  or,
  sql,
} from 'drizzle-orm';
import { DATABASE, type Database } from '../database/database.module';
import {
  auditLogs,
  departmentLeaders,
  departmentMembers,
  departments,
  memberProfiles,
  primaryDepartmentAssignments,
  roles,
  userRoles,
  users,
} from '../database/schema';
import { ListMembersDto } from './dto/list-members.dto';
import { MemberFiltersDto } from './dto/member-filters.dto';
import { ListDirectoryDto } from './dto/list-directory.dto';
import { UpdateOwnProfileDto } from './dto/update-own-profile.dto';
import { UpdateMemberDto } from './dto/update-member.dto';

@Injectable()
export class MembersRepository {
  constructor(
    @Inject(DATABASE) private readonly database: Database,
    private readonly publisher: NotificationPublisher,
  ) {}

  async findLedDepartmentIds(
    userId: string,
    churchId: string,
  ): Promise<string[]> {
    const today = new Date().toISOString().slice(0, 10);
    const rows = await this.database
      .selectDistinct({ departmentId: departmentLeaders.departmentId })
      .from(departmentLeaders)
      .innerJoin(
        memberProfiles,
        eq(memberProfiles.id, departmentLeaders.memberId),
      )
      .innerJoin(
        departments,
        eq(departments.id, departmentLeaders.departmentId),
      )
      .where(
        and(
          eq(memberProfiles.userId, userId),
          eq(departments.churchId, churchId),
          isNull(departmentLeaders.revokedAt),
          lte(departmentLeaders.startsAt, today),
          or(
            isNull(departmentLeaders.endsAt),
            sql`${departmentLeaders.endsAt} >= ${today}`,
          ),
        ),
      );
    return rows.map((row) => row.departmentId);
  }

  async isMemberInDepartments(
    memberId: string,
    churchId: string,
    departmentIds: string[],
  ): Promise<boolean> {
    if (departmentIds.length === 0) {
      return false;
    }

    const [member] = await this.database
      .select({
        id: memberProfiles.id,
      })
      .from(memberProfiles)
      .innerJoin(users, eq(users.id, memberProfiles.userId))
      .innerJoin(
        departmentMembers,
        eq(departmentMembers.memberId, memberProfiles.id),
      )
      .innerJoin(
        departments,
        eq(departments.id, departmentMembers.departmentId),
      )
      .where(
        and(
          eq(memberProfiles.id, memberId),
          eq(users.churchId, churchId),
          eq(departments.churchId, churchId),
          eq(departments.isActive, true),
          inArray(departmentMembers.departmentId, departmentIds),
          isNull(departmentMembers.leftAt),
        ),
      )
      .limit(1);

    return Boolean(member);
  }

  async findOwnProfile(userId: string, churchId: string) {
    const [member] = await this.database
      .select({
        id: memberProfiles.id,
        firstName: memberProfiles.firstName,
        lastName: memberProfiles.lastName,
        otherNames: memberProfiles.otherNames,
        dateOfBirth: memberProfiles.dateOfBirth,
        homeAddress: memberProfiles.homeAddress,
        closestLandmark: memberProfiles.closestLandmark,
        occupation: memberProfiles.occupation,
        profilePhotoUrl: memberProfiles.profilePhotoUrl,
        directoryBio: memberProfiles.directoryBio,
        directoryVisible: memberProfiles.directoryVisible,
        directoryPhoneVisible: memberProfiles.directoryPhoneVisible,
        skills: memberProfiles.skills,
        membershipStatus: memberProfiles.membershipStatus,
        email: users.email,
        phone: users.phone,
        joinedAt: memberProfiles.createdAt,
      })
      .from(memberProfiles)
      .innerJoin(users, eq(users.id, memberProfiles.userId))
      .where(and(eq(users.id, userId), eq(users.churchId, churchId)))
      .limit(1);
    if (!member) {
      throw new NotFoundException('Member profile not found.');
    }
    // Current departments, for the profile header ("Choir · Media").
    const currentDepartments = await this.database
      .select({ name: departments.name })
      .from(departmentMembers)
      .innerJoin(
        departments,
        eq(departments.id, departmentMembers.departmentId),
      )
      .where(
        and(
          eq(departmentMembers.memberId, member.id),
          isNull(departmentMembers.leftAt),
          eq(departments.isActive, true),
        ),
      )
      .orderBy(asc(departmentMembers.joinedAt));
    return {
      ...member,
      departments: currentDepartments.map((department) => department.name),
    };
  }

  async updateProfilePhoto(input: {
    userId: string;
    churchId: string;
    profilePhotoUrl: string | null;
  }) {
    return this.database.transaction(async (transaction) => {
      const [member] = await transaction
        .select({
          id: memberProfiles.id,
          profilePhotoUrl: memberProfiles.profilePhotoUrl,
        })
        .from(memberProfiles)
        .innerJoin(users, eq(users.id, memberProfiles.userId))
        .where(
          and(eq(users.id, input.userId), eq(users.churchId, input.churchId)),
        )
        .limit(1)
        .for('update');
      if (!member) throw new NotFoundException('Member profile not found.');
      const [updated] = await transaction
        .update(memberProfiles)
        .set({ profilePhotoUrl: input.profilePhotoUrl, updatedAt: new Date() })
        .where(eq(memberProfiles.id, member.id))
        .returning({
          id: memberProfiles.id,
          profilePhotoUrl: memberProfiles.profilePhotoUrl,
        });
      await transaction.insert(auditLogs).values({
        churchId: input.churchId,
        actorUserId: input.userId,
        action: input.profilePhotoUrl
          ? 'MEMBER_PROFILE_PHOTO_UPDATED'
          : 'MEMBER_PROFILE_PHOTO_REMOVED',
        entityType: 'MEMBER_PROFILE',
        entityId: member.id,
        metadata: { hadPreviousPhoto: member.profilePhotoUrl !== null },
      });
      return { ...updated, previousPhotoUrl: member.profilePhotoUrl };
    });
  }

  async list(
    query: ListMembersDto,
    churchId: string,
    restrictToDepartmentIds?: string[],
  ) {
    const where = this.memberRecordFilters(
      query,
      churchId,
      restrictToDepartmentIds,
    );
    const [items, [{ total }]] = await Promise.all([
      this.selectMemberRecords()
        .where(where)
        .orderBy(asc(memberProfiles.lastName), asc(memberProfiles.firstName))
        .limit(query.limit)
        .offset((query.page - 1) * query.limit),
      this.database
        .select({ total: count() })
        .from(memberProfiles)
        .innerJoin(users, eq(users.id, memberProfiles.userId))
        .where(where),
    ]);

    return {
      items: await this.withDepartments(items),
      total,
      page: query.page,
      limit: query.limit,
      totalPages: Math.ceil(total / query.limit),
    };
  }

  /**
   * Loads every member record matching the filters, for spreadsheet export.
   * Reads at most `maxRows` rows; the caller decides what to do when the
   * result is truncated.
   */
  async listForExport(
    filters: MemberFiltersDto,
    churchId: string,
    restrictToDepartmentIds: string[] | undefined,
    maxRows: number,
  ) {
    const items = await this.selectMemberRecords()
      .where(
        this.memberRecordFilters(filters, churchId, restrictToDepartmentIds),
      )
      .orderBy(asc(memberProfiles.lastName), asc(memberProfiles.firstName))
      .limit(maxRows);
    return this.withDepartments(items);
  }

  async recordMemberExport(input: {
    churchId: string;
    actorUserId: string;
    rowCount: number;
    filters: MemberFiltersDto;
    restrictedToDepartmentIds?: string[];
  }) {
    await this.database.insert(auditLogs).values({
      churchId: input.churchId,
      actorUserId: input.actorUserId,
      action: 'MEMBERS_EXPORTED',
      entityType: 'MEMBER_PROFILE',
      metadata: {
        format: 'XLSX',
        rowCount: input.rowCount,
        filters: {
          search: input.filters.search ?? null,
          departmentId: input.filters.departmentId ?? null,
          membershipStatus: input.filters.membershipStatus ?? null,
          accountStatus: input.filters.accountStatus ?? null,
        },
        restrictedToDepartmentIds: input.restrictedToDepartmentIds ?? null,
      },
    });
  }

  private selectMemberRecords() {
    return this.database
      .select({
        id: memberProfiles.id,
        userId: users.id,
        firstName: memberProfiles.firstName,
        lastName: memberProfiles.lastName,
        otherNames: memberProfiles.otherNames,
        email: users.email,
        phone: users.phone,
        dateOfBirth: memberProfiles.dateOfBirth,
        homeAddress: memberProfiles.homeAddress,
        closestLandmark: memberProfiles.closestLandmark,
        occupation: memberProfiles.occupation,
        profilePhotoUrl: memberProfiles.profilePhotoUrl,
        accountStatus: users.accountStatus,
        membershipStatus: memberProfiles.membershipStatus,
        createdAt: memberProfiles.createdAt,
      })
      .from(memberProfiles)
      .innerJoin(users, eq(users.id, memberProfiles.userId));
  }

  private memberRecordFilters(
    query: MemberFiltersDto,
    churchId: string,
    restrictToDepartmentIds?: string[],
  ) {
    const filters = [eq(users.churchId, churchId)];
    if (restrictToDepartmentIds) {
      const scopedMemberIds = this.database
        .select({ id: departmentMembers.memberId })
        .from(departmentMembers)
        .where(
          and(
            inArray(departmentMembers.departmentId, restrictToDepartmentIds),
            isNull(departmentMembers.leftAt),
          ),
        );
      filters.push(inArray(memberProfiles.id, scopedMemberIds));
    }
    if (query.accountStatus) {
      filters.push(eq(users.accountStatus, query.accountStatus));
    } else {
      filters.push(
        or(
          eq(users.accountStatus, 'ACTIVE'),
          eq(users.accountStatus, 'SUSPENDED'),
        )!,
      );
    }
    if (query.membershipStatus) {
      filters.push(eq(memberProfiles.membershipStatus, query.membershipStatus));
    }
    const search = query.search?.trim();
    if (search) {
      const pattern = `%${search}%`;
      filters.push(
        or(
          ilike(users.email, pattern),
          ilike(users.phone, pattern),
          ilike(memberProfiles.firstName, pattern),
          ilike(memberProfiles.lastName, pattern),
          ilike(memberProfiles.otherNames, pattern),
          ilike(memberProfiles.occupation, pattern),
        )!,
      );
    }
    if (query.departmentId) {
      const memberIds = this.database
        .select({ id: departmentMembers.memberId })
        .from(departmentMembers)
        .where(
          and(
            eq(departmentMembers.departmentId, query.departmentId),
            isNull(departmentMembers.leftAt),
          ),
        );
      filters.push(inArray(memberProfiles.id, memberIds));
    }
    return and(...filters);
  }

  private async withDepartments<T extends { id: string }>(items: T[]) {
    const ids = items.map((member) => member.id);
    const memberships =
      ids.length === 0
        ? []
        : await this.database
            .select({
              memberId: departmentMembers.memberId,
              departmentId: departments.id,
              departmentName: departments.name,
              primaryAssignmentId: primaryDepartmentAssignments.id,
            })
            .from(departmentMembers)
            .innerJoin(
              departments,
              eq(departments.id, departmentMembers.departmentId),
            )
            .leftJoin(
              primaryDepartmentAssignments,
              and(
                eq(
                  primaryDepartmentAssignments.departmentMembershipId,
                  departmentMembers.id,
                ),
                isNull(primaryDepartmentAssignments.endsAt),
              ),
            )
            .where(
              and(
                inArray(departmentMembers.memberId, ids),
                isNull(departmentMembers.leftAt),
              ),
            )
            .orderBy(asc(departments.name));

    return items.map((member) => ({
      ...member,
      departments: memberships
        .filter((membership) => membership.memberId === member.id)
        .map((membership) => ({
          id: membership.departmentId,
          name: membership.departmentName,
          isPrimary: membership.primaryAssignmentId !== null,
        })),
    }));
  }

  async directory(query: ListDirectoryDto, churchId: string) {
    const filters = [
      eq(users.churchId, churchId),
      eq(users.accountStatus, 'ACTIVE'),
      eq(memberProfiles.membershipStatus, 'ACTIVE'),
      eq(memberProfiles.directoryVisible, true),
    ];
    const search = query.search?.trim();
    if (search) {
      const pattern = `%${search}%`;
      filters.push(
        or(
          ilike(memberProfiles.firstName, pattern),
          ilike(memberProfiles.lastName, pattern),
          ilike(memberProfiles.otherNames, pattern),
        )!,
      );
    }
    const where = and(...filters);
    const [members, [{ total }]] = await Promise.all([
      this.database
        .select({
          id: memberProfiles.id,
          firstName: memberProfiles.firstName,
          lastName: memberProfiles.lastName,
          otherNames: memberProfiles.otherNames,
          profilePhotoUrl: memberProfiles.profilePhotoUrl,
          directoryBio: memberProfiles.directoryBio,
          phone: sql<
            string | null
          >`case when ${memberProfiles.directoryPhoneVisible} then ${users.phone} else null end`,
          skills: memberProfiles.skills,
        })
        .from(memberProfiles)
        .innerJoin(users, eq(users.id, memberProfiles.userId))
        .where(where)
        .orderBy(asc(memberProfiles.firstName), asc(memberProfiles.lastName))
        .limit(query.limit)
        .offset((query.page - 1) * query.limit),
      this.database
        .select({ total: count() })
        .from(memberProfiles)
        .innerJoin(users, eq(users.id, memberProfiles.userId))
        .where(where),
    ]);
    const memberIds = members.map((member) => member.id);
    const memberships = memberIds.length
      ? await this.database
          .select({
            memberId: departmentMembers.memberId,
            id: departments.id,
            name: departments.name,
          })
          .from(departmentMembers)
          .innerJoin(
            departments,
            eq(departments.id, departmentMembers.departmentId),
          )
          .where(
            and(
              inArray(departmentMembers.memberId, memberIds),
              isNull(departmentMembers.leftAt),
              eq(departments.isActive, true),
            ),
          )
      : [];
    return {
      items: members.map((member) => ({
        ...member,
        departments: memberships
          .filter((membership) => membership.memberId === member.id)
          .map(({ id, name }) => ({ id, name })),
      })),
      total,
      page: query.page,
      limit: query.limit,
      totalPages: Math.ceil(total / query.limit),
    };
  }

  async directoryProfile(memberId: string, churchId: string) {
    const [member] = await this.database
      .select({
        id: memberProfiles.id,
        firstName: memberProfiles.firstName,
        lastName: memberProfiles.lastName,
        otherNames: memberProfiles.otherNames,
        profilePhotoUrl: memberProfiles.profilePhotoUrl,
        directoryBio: memberProfiles.directoryBio,
        phone: sql<
          string | null
        >`case when ${memberProfiles.directoryPhoneVisible} then ${users.phone} else null end`,
        skills: memberProfiles.skills,
      })
      .from(memberProfiles)
      .innerJoin(users, eq(users.id, memberProfiles.userId))
      .where(
        and(
          eq(memberProfiles.id, memberId),
          eq(users.churchId, churchId),
          eq(users.accountStatus, 'ACTIVE'),
          eq(memberProfiles.membershipStatus, 'ACTIVE'),
          eq(memberProfiles.directoryVisible, true),
        ),
      )
      .limit(1);
    if (!member) throw new NotFoundException('Directory profile not found.');
    const memberships = await this.database
      .select({ id: departments.id, name: departments.name })
      .from(departmentMembers)
      .innerJoin(
        departments,
        eq(departments.id, departmentMembers.departmentId),
      )
      .where(
        and(
          eq(departmentMembers.memberId, memberId),
          isNull(departmentMembers.leftAt),
          eq(departments.isActive, true),
          eq(departments.churchId, churchId),
        ),
      )
      .orderBy(asc(departments.name));
    return { ...member, departments: memberships };
  }

  async findById(
    memberId: string,
    churchId: string,
    restrictToDepartmentIds?: string[],
  ) {
    const scopeFilter =
      restrictToDepartmentIds &&
      inArray(
        memberProfiles.id,
        this.database
          .select({ id: departmentMembers.memberId })
          .from(departmentMembers)
          .where(
            and(
              inArray(departmentMembers.departmentId, restrictToDepartmentIds),
              isNull(departmentMembers.leftAt),
            ),
          ),
      );
    const [member] = await this.database
      .select({
        id: memberProfiles.id,
        userId: users.id,
        firstName: memberProfiles.firstName,
        lastName: memberProfiles.lastName,
        dateOfBirth: memberProfiles.dateOfBirth,
        homeAddress: memberProfiles.homeAddress,
        closestLandmark: memberProfiles.closestLandmark,
        occupation: memberProfiles.occupation,
        otherNames: memberProfiles.otherNames,
        email: users.email,
        phone: users.phone,
        profilePhotoUrl: memberProfiles.profilePhotoUrl,
        directoryBio: memberProfiles.directoryBio,
        skills: memberProfiles.skills,
        accountStatus: users.accountStatus,
        membershipStatus: memberProfiles.membershipStatus,
        emailVerifiedAt: users.emailVerifiedAt,
        createdAt: memberProfiles.createdAt,
        updatedAt: memberProfiles.updatedAt,
      })
      .from(memberProfiles)
      .innerJoin(users, eq(users.id, memberProfiles.userId))
      .where(
        and(
          eq(memberProfiles.id, memberId),
          eq(users.churchId, churchId),
          ...(scopeFilter ? [scopeFilter] : []),
        ),
      )
      .limit(1);
    if (!member) {
      throw new NotFoundException('Member not found.');
    }

    const memberships = await this.database
      .select({
        id: departmentMembers.id,
        departmentId: departments.id,
        departmentName: departments.name,
        joinedAt: departmentMembers.joinedAt,
        leftAt: departmentMembers.leftAt,
        primaryAssignmentId: primaryDepartmentAssignments.id,
        primaryStartsAt: primaryDepartmentAssignments.startsAt,
        primaryEndsAt: primaryDepartmentAssignments.endsAt,
      })
      .from(departmentMembers)
      .innerJoin(
        departments,
        eq(departments.id, departmentMembers.departmentId),
      )
      .leftJoin(
        primaryDepartmentAssignments,
        eq(
          primaryDepartmentAssignments.departmentMembershipId,
          departmentMembers.id,
        ),
      )
      .where(eq(departmentMembers.memberId, member.id))
      .orderBy(asc(departmentMembers.joinedAt));

    const assignedRoles = await this.database
      .select({ name: roles.name })
      .from(userRoles)
      .innerJoin(roles, eq(roles.id, userRoles.roleId))
      .where(eq(userRoles.userId, member.userId));

    return {
      ...member,
      roles: assignedRoles.map((role) => role.name),
      departmentMemberships: memberships.map((membership) => ({
        ...membership,
        isActive: membership.leftAt === null,
        isPrimary:
          membership.primaryAssignmentId !== null &&
          membership.primaryEndsAt === null,
      })),
    };
  }

  async updateMinistryRoles(input: {
    memberId: string;
    churchId: string;
    actorUserId: string;
    roles: Array<'PASTOR' | 'DEPARTMENT_LEADER'>;
  }) {
    return this.database.transaction(async (transaction) => {
      const [member] = await transaction
        .select({ userId: users.id })
        .from(memberProfiles)
        .innerJoin(users, eq(users.id, memberProfiles.userId))
        .where(
          and(
            eq(memberProfiles.id, input.memberId),
            eq(users.churchId, input.churchId),
          ),
        )
        .limit(1)
        .for('update');
      if (!member) throw new NotFoundException('Member not found.');
      const managedRoles = await transaction
        .select({ id: roles.id, name: roles.name })
        .from(roles)
        .where(inArray(roles.name, ['PASTOR', 'DEPARTMENT_LEADER']));
      if (managedRoles.length !== 2)
        throw new ConflictException('Ministry roles are not configured.');
      const managedRoleIds = managedRoles.map((role) => role.id);
      const current = await transaction
        .select({ roleId: userRoles.roleId, name: roles.name })
        .from(userRoles)
        .innerJoin(roles, eq(roles.id, userRoles.roleId))
        .where(
          and(
            eq(userRoles.userId, member.userId),
            inArray(userRoles.roleId, managedRoleIds),
          ),
        );
      const desiredRoleIds = managedRoles
        .filter((role) =>
          input.roles.includes(role.name as 'PASTOR' | 'DEPARTMENT_LEADER'),
        )
        .map((role) => role.id);
      if (desiredRoleIds.length) {
        await transaction
          .insert(userRoles)
          .values(
            desiredRoleIds.map((roleId) => ({ userId: member.userId, roleId })),
          )
          .onConflictDoNothing();
        await transaction
          .delete(userRoles)
          .where(
            and(
              eq(userRoles.userId, member.userId),
              inArray(userRoles.roleId, managedRoleIds),
              notInArray(userRoles.roleId, desiredRoleIds),
            ),
          );
      } else {
        await transaction
          .delete(userRoles)
          .where(
            and(
              eq(userRoles.userId, member.userId),
              inArray(userRoles.roleId, managedRoleIds),
            ),
          );
      }
      await transaction.insert(auditLogs).values({
        churchId: input.churchId,
        actorUserId: input.actorUserId,
        action: 'MEMBER_MINISTRY_ROLES_UPDATED',
        entityType: 'MEMBER_PROFILE',
        entityId: input.memberId,
        previousData: { roles: current.map((role) => role.name) },
        newData: { roles: input.roles },
      });
      if (
        current
          .map((role) => role.name)
          .sort()
          .join(',') !== [...input.roles].sort().join(',')
      ) {
        await this.publisher.toUsers(transaction, [member.userId], {
          churchId: input.churchId,
          actorUserId: input.actorUserId,
          type: 'LEADERSHIP_CHANGED',
          title: 'Ministry roles changed',
          body: 'Your ministry roles have been updated. Sign in again to access your current workspace.',
        });
      }
      return { memberId: input.memberId, roles: input.roles };
    });
  }

  async updateOwnProfile(input: {
    userId: string;
    churchId: string;
    updates: UpdateOwnProfileDto;
  }) {
    try {
      return await this.database.transaction(async (transaction) => {
        const [member] = await transaction
          .select({
            id: memberProfiles.id,
            firstName: memberProfiles.firstName,
            lastName: memberProfiles.lastName,
            otherNames: memberProfiles.otherNames,
            dateOfBirth: memberProfiles.dateOfBirth,
            homeAddress: memberProfiles.homeAddress,
            closestLandmark: memberProfiles.closestLandmark,
            occupation: memberProfiles.occupation,
            directoryBio: memberProfiles.directoryBio,
            directoryVisible: memberProfiles.directoryVisible,
            directoryPhoneVisible: memberProfiles.directoryPhoneVisible,
            skills: memberProfiles.skills,
            phone: users.phone,
          })
          .from(memberProfiles)
          .innerJoin(users, eq(users.id, memberProfiles.userId))
          .where(
            and(eq(users.id, input.userId), eq(users.churchId, input.churchId)),
          )
          .limit(1)
          .for('update');
        if (!member) {
          throw new NotFoundException('Member profile not found.');
        }

        const now = new Date();
        const profileUpdates = {
          ...(input.updates.firstName !== undefined
            ? { firstName: input.updates.firstName }
            : {}),
          ...(input.updates.lastName !== undefined
            ? { lastName: input.updates.lastName }
            : {}),
          ...(input.updates.otherNames !== undefined
            ? { otherNames: input.updates.otherNames }
            : {}),
          ...(input.updates.dateOfBirth !== undefined
            ? { dateOfBirth: input.updates.dateOfBirth }
            : {}),

          ...(input.updates.homeAddress !== undefined
            ? { homeAddress: input.updates.homeAddress }
            : {}),

          ...(input.updates.closestLandmark !== undefined
            ? { closestLandmark: input.updates.closestLandmark }
            : {}),
          ...(input.updates.occupation !== undefined
            ? { occupation: input.updates.occupation }
            : {}),
          ...(input.updates.directoryBio !== undefined
            ? { directoryBio: input.updates.directoryBio }
            : {}),
          ...(input.updates.directoryVisible !== undefined
            ? { directoryVisible: input.updates.directoryVisible }
            : {}),
          ...(input.updates.directoryPhoneVisible !== undefined
            ? { directoryPhoneVisible: input.updates.directoryPhoneVisible }
            : {}),
          ...(input.updates.skills !== undefined
            ? { skills: input.updates.skills }
            : {}),
          updatedAt: now,
        };
        await transaction
          .update(memberProfiles)
          .set(profileUpdates)
          .where(eq(memberProfiles.id, member.id));
        if (input.updates.phone !== undefined) {
          await transaction
            .update(users)
            .set({ phone: input.updates.phone, updatedAt: now })
            .where(eq(users.id, input.userId));
        }
        await transaction.insert(auditLogs).values({
          churchId: input.churchId,
          actorUserId: input.userId,
          action: 'MEMBER_PROFILE_UPDATED',
          entityType: 'MEMBER_PROFILE',
          entityId: member.id,
          previousData: {
            firstName: member.firstName,
            lastName: member.lastName,
            otherNames: member.otherNames,
            dateOfBirth: member.dateOfBirth,
            homeAddress: member.homeAddress,
            closestLandmark: member.closestLandmark,
            occupation: member.occupation,
            directoryBio: member.directoryBio,
            directoryVisible: member.directoryVisible,
            directoryPhoneVisible: member.directoryPhoneVisible,
            skills: member.skills,
            phone: member.phone,
          },
          newData: input.updates,
        });
        const [updated] = await transaction
          .select({
            id: memberProfiles.id,
            firstName: memberProfiles.firstName,
            lastName: memberProfiles.lastName,
            otherNames: memberProfiles.otherNames,
            dateOfBirth: memberProfiles.dateOfBirth,
            homeAddress: memberProfiles.homeAddress,
            closestLandmark: memberProfiles.closestLandmark,
            occupation: memberProfiles.occupation,
            directoryBio: memberProfiles.directoryBio,
            directoryVisible: memberProfiles.directoryVisible,
            directoryPhoneVisible: memberProfiles.directoryPhoneVisible,
            skills: memberProfiles.skills,
            phone: users.phone,
          })
          .from(memberProfiles)
          .innerJoin(users, eq(users.id, memberProfiles.userId))
          .where(eq(memberProfiles.id, member.id));
        return updated;
      });
    } catch (error: unknown) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === '23505'
      ) {
        throw new ConflictException(
          'This phone number is already used by another account.',
        );
      }
      throw error;
    }
  }

  async updateMember(input: {
    memberId: string;
    actorUserId: string;
    churchId: string;
    updates: UpdateMemberDto;
  }) {
    try {
      return await this.database.transaction(async (transaction) => {
        const [member] = await transaction
          .select({
            id: memberProfiles.id,
            userId: users.id,
            firstName: memberProfiles.firstName,
            lastName: memberProfiles.lastName,
            otherNames: memberProfiles.otherNames,
            phone: users.phone,
            membershipStatus: memberProfiles.membershipStatus,
          })
          .from(memberProfiles)
          .innerJoin(users, eq(users.id, memberProfiles.userId))
          .where(
            and(
              eq(memberProfiles.id, input.memberId),
              eq(users.churchId, input.churchId),
            ),
          )
          .limit(1)
          .for('update');
        if (!member) {
          throw new NotFoundException('Member not found.');
        }

        const now = new Date();
        await transaction
          .update(memberProfiles)
          .set({
            ...(input.updates.firstName !== undefined
              ? { firstName: input.updates.firstName }
              : {}),
            ...(input.updates.lastName !== undefined
              ? { lastName: input.updates.lastName }
              : {}),
            ...(input.updates.otherNames !== undefined
              ? { otherNames: input.updates.otherNames }
              : {}),
            ...(input.updates.membershipStatus !== undefined
              ? { membershipStatus: input.updates.membershipStatus }
              : {}),
            updatedAt: now,
          })
          .where(eq(memberProfiles.id, member.id));
        if (input.updates.phone !== undefined) {
          await transaction
            .update(users)
            .set({ phone: input.updates.phone, updatedAt: now })
            .where(eq(users.id, member.userId));
        }
        await transaction.insert(auditLogs).values({
          churchId: input.churchId,
          actorUserId: input.actorUserId,
          action: 'MEMBER_PROFILE_ADMIN_UPDATED',
          entityType: 'MEMBER_PROFILE',
          entityId: member.id,
          previousData: member,
          newData: input.updates,
        });
        return { id: member.id };
      });
    } catch (error: unknown) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === '23505'
      ) {
        throw new ConflictException(
          'This phone number is already used by another account.',
        );
      }
      throw error;
    }
  }

  async archiveMember(input: {
    memberId: string;
    actorUserId: string;
    churchId: string;
  }): Promise<void> {
    await this.database.transaction(async (transaction) => {
      const [member] = await transaction
        .select({
          id: memberProfiles.id,
          userId: users.id,
          accountStatus: users.accountStatus,
          membershipStatus: memberProfiles.membershipStatus,
        })
        .from(memberProfiles)
        .innerJoin(users, eq(users.id, memberProfiles.userId))
        .where(
          and(
            eq(memberProfiles.id, input.memberId),
            eq(users.churchId, input.churchId),
          ),
        )
        .limit(1)
        .for('update');
      if (!member) {
        throw new NotFoundException('Member not found.');
      }
      if (member.userId === input.actorUserId) {
        throw new ConflictException(
          'Administrators cannot archive their own membership.',
        );
      }
      if (member.accountStatus === 'ARCHIVED') {
        throw new ConflictException('This member is already archived.');
      }
      if (
        member.accountStatus !== 'ACTIVE' &&
        member.accountStatus !== 'SUSPENDED'
      ) {
        throw new ConflictException(
          'Only active or suspended members can be archived.',
        );
      }

      const now = new Date();
      const archiveDate = now.toISOString().slice(0, 10);
      const activePrimaryAssignments = await transaction
        .select({
          id: primaryDepartmentAssignments.id,
          departmentMembershipId:
            primaryDepartmentAssignments.departmentMembershipId,
          startsAt: primaryDepartmentAssignments.startsAt,
        })
        .from(primaryDepartmentAssignments)
        .where(
          and(
            eq(primaryDepartmentAssignments.memberId, member.id),
            isNull(primaryDepartmentAssignments.endsAt),
          ),
        )
        .for('update');
      const activeMemberships = await transaction
        .select({
          id: departmentMembers.id,
          joinedAt: departmentMembers.joinedAt,
        })
        .from(departmentMembers)
        .where(
          and(
            eq(departmentMembers.memberId, member.id),
            isNull(departmentMembers.leftAt),
          ),
        )
        .for('update');
      for (const membership of activeMemberships) {
        const dayAfterJoining = new Date(
          new Date(`${membership.joinedAt}T00:00:00.000Z`).getTime() +
            86_400_000,
        )
          .toISOString()
          .slice(0, 10);
        const primaryStartsAt = activePrimaryAssignments.find(
          (assignment) => assignment.departmentMembershipId === membership.id,
        )?.startsAt;
        const leftAt = [archiveDate, dayAfterJoining, primaryStartsAt ?? '']
          .sort()
          .at(-1)!;
        await transaction
          .update(departmentMembers)
          .set({
            leftAt,
            endedBy: input.actorUserId,
            endReason: 'Member archived.',
            updatedAt: now,
          })
          .where(eq(departmentMembers.id, membership.id));
      }
      for (const assignment of activePrimaryAssignments) {
        await transaction
          .update(primaryDepartmentAssignments)
          .set({
            endsAt:
              assignment.startsAt > archiveDate
                ? assignment.startsAt
                : archiveDate,
            endedBy: input.actorUserId,
            endReason: 'Member archived.',
            updatedAt: now,
          })
          .where(eq(primaryDepartmentAssignments.id, assignment.id));
      }
      await transaction
        .update(memberProfiles)
        .set({ membershipStatus: 'ARCHIVED', updatedAt: now })
        .where(eq(memberProfiles.id, member.id));
      await transaction
        .update(users)
        .set({ accountStatus: 'ARCHIVED', updatedAt: now })
        .where(eq(users.id, member.userId));
      await transaction.insert(auditLogs).values({
        churchId: input.churchId,
        actorUserId: input.actorUserId,
        action: 'MEMBER_ARCHIVED',
        entityType: 'MEMBER_PROFILE',
        entityId: member.id,
        previousData: {
          accountStatus: member.accountStatus,
          membershipStatus: member.membershipStatus,
        },
        newData: {
          accountStatus: 'ARCHIVED',
          membershipStatus: 'ARCHIVED',
          archivedAt: now.toISOString(),
        },
      });
    });
  }

  async setPrimaryDepartment(input: {
    memberId: string;
    churchId: string;
    actorUserId: string;
    departmentMembershipId: string | null;
    effectiveOn?: string;
    reason: string;
  }) {
    return this.database.transaction(async (transaction) => {
      const today = new Date().toISOString().slice(0, 10);
      const effectiveOn = input.effectiveOn ?? today;
      if (effectiveOn < today) {
        throw new BadRequestException(
          'The primary department effective date cannot be in the past.',
        );
      }
      const [member] = await transaction
        .select({ id: memberProfiles.id })
        .from(memberProfiles)
        .innerJoin(users, eq(users.id, memberProfiles.userId))
        .where(
          and(
            eq(memberProfiles.id, input.memberId),
            eq(users.churchId, input.churchId),
            sql`${memberProfiles.membershipStatus} <> 'ARCHIVED'`,
          ),
        )
        .limit(1);
      if (!member) {
        throw new NotFoundException('Member not found.');
      }

      let targetMembership:
        { id: string; joinedAt: string; leftAt: string | null } | undefined;
      if (input.departmentMembershipId) {
        [targetMembership] = await transaction
          .select({
            id: departmentMembers.id,
            joinedAt: departmentMembers.joinedAt,
            leftAt: departmentMembers.leftAt,
          })
          .from(departmentMembers)
          .innerJoin(
            departments,
            and(
              eq(departments.id, departmentMembers.departmentId),
              eq(departments.churchId, input.churchId),
            ),
          )
          .where(
            and(
              eq(departmentMembers.id, input.departmentMembershipId),
              eq(departmentMembers.memberId, member.id),
              lte(departmentMembers.joinedAt, effectiveOn),
              or(
                isNull(departmentMembers.leftAt),
                gt(departmentMembers.leftAt, effectiveOn),
              ),
            ),
          )
          .limit(1)
          .for('update');
        if (!targetMembership) {
          throw new BadRequestException(
            'The selected membership is not active on the effective date.',
          );
        }
      }

      const relevantAssignments = await transaction
        .select({
          id: primaryDepartmentAssignments.id,
          departmentMembershipId:
            primaryDepartmentAssignments.departmentMembershipId,
          startsAt: primaryDepartmentAssignments.startsAt,
          endsAt: primaryDepartmentAssignments.endsAt,
        })
        .from(primaryDepartmentAssignments)
        .where(
          and(
            eq(primaryDepartmentAssignments.memberId, member.id),
            or(
              isNull(primaryDepartmentAssignments.endsAt),
              gt(primaryDepartmentAssignments.endsAt, effectiveOn),
            ),
          ),
        )
        .for('update');
      const current = relevantAssignments.find(
        (assignment) =>
          assignment.startsAt <= effectiveOn &&
          (assignment.endsAt === null || assignment.endsAt > effectiveOn),
      );
      const future = relevantAssignments.find(
        (assignment) => assignment.startsAt > effectiveOn,
      );
      if (future) {
        throw new ConflictException(
          'A future primary assignment must be resolved before this change.',
        );
      }
      if (
        current?.departmentMembershipId ===
          (targetMembership?.id ?? undefined) ||
        (!current && !targetMembership)
      ) {
        return {
          departmentMembershipId: targetMembership?.id ?? null,
          effectiveOn,
        };
      }

      const now = new Date();
      if (current) {
        await transaction
          .update(primaryDepartmentAssignments)
          .set({
            endsAt: effectiveOn,
            endedBy: input.actorUserId,
            endReason: input.reason,
            updatedAt: now,
          })
          .where(eq(primaryDepartmentAssignments.id, current.id));
      }
      if (targetMembership) {
        await transaction.insert(primaryDepartmentAssignments).values({
          memberId: member.id,
          departmentMembershipId: targetMembership.id,
          startsAt: effectiveOn,
          assignedBy: input.actorUserId,
        });
      }
      await transaction.insert(auditLogs).values({
        churchId: input.churchId,
        actorUserId: input.actorUserId,
        action: 'PRIMARY_DEPARTMENT_CHANGED',
        entityType: 'MEMBER_PROFILE',
        entityId: member.id,
        previousData: {
          departmentMembershipId: current?.departmentMembershipId ?? null,
        },
        newData: {
          departmentMembershipId: targetMembership?.id ?? null,
          effectiveOn,
          reason: input.reason,
        },
      });
      await this.publisher.toMember(transaction, member.id, {
        churchId: input.churchId,
        actorUserId: input.actorUserId,
        type: 'DEPARTMENT_CHANGED',
        title: 'Primary department changed',
        body: `Your primary department assignment has changed, effective ${effectiveOn}. Review your profile for details.`,
      });
      return {
        departmentMembershipId: targetMembership?.id ?? null,
        effectiveOn,
      };
    });
  }
}
