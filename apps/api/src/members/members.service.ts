import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { AuthenticatedPrincipal } from '../auth/authenticated.guard';
import { ListMembersDto } from './dto/list-members.dto';
import { ListDirectoryDto } from './dto/list-directory.dto';
import { MemberFiltersDto } from './dto/member-filters.dto';
import { UpdateOwnProfileDto } from './dto/update-own-profile.dto';
import { UpdateMemberDto } from './dto/update-member.dto';
import { MediaService } from '../media/media.service';
import { MembersRepository } from './members.repository';
import { buildMembersWorkbook } from './members-spreadsheet';

const CHURCH_WIDE_READ_ROLES = ['SUPER_ADMIN', 'ADMIN', 'PASTOR'];

/** Upper bound for one spreadsheet export; larger requests must be filtered. */
export const MAX_MEMBER_EXPORT_ROWS = 5000;

@Injectable()
export class MembersService {
  constructor(
    private readonly repository: MembersRepository,
    private readonly media: MediaService,
  ) {}

  async list(query: ListMembersDto, viewer: AuthenticatedPrincipal) {
    const restrictToDepartmentIds = await this.resolveReadScope(viewer);
    return this.repository.list(
      query,
      viewer.churchId,
      restrictToDepartmentIds,
    );
  }

  /**
   * Builds an Excel workbook of member records. Uses the same read scope as
   * the member list: church-wide for pastors and admins, led departments
   * only for department leaders.
   */
  async exportMembers(
    filters: MemberFiltersDto,
    viewer: AuthenticatedPrincipal,
  ) {
    const restrictToDepartmentIds = await this.resolveReadScope(viewer);
    const rows = await this.repository.listForExport(
      filters,
      viewer.churchId,
      restrictToDepartmentIds,
      MAX_MEMBER_EXPORT_ROWS + 1,
    );
    if (rows.length > MAX_MEMBER_EXPORT_ROWS) {
      throw new BadRequestException(
        `The export is limited to ${MAX_MEMBER_EXPORT_ROWS} members. Narrow the filters and try again.`,
      );
    }

    const content = await buildMembersWorkbook(rows);
    await this.repository.recordMemberExport({
      churchId: viewer.churchId,
      actorUserId: viewer.id,
      rowCount: rows.length,
      filters,
      restrictedToDepartmentIds: restrictToDepartmentIds,
    });

    const today = new Date().toISOString().slice(0, 10);
    return { filename: `members-${today}.xlsx`, content };
  }

  directory(query: ListDirectoryDto, viewer: AuthenticatedPrincipal) {
    return this.repository.directory(query, viewer.churchId);
  }

  directoryProfile(memberId: string, viewer: AuthenticatedPrincipal) {
    return this.repository.directoryProfile(memberId, viewer.churchId);
  }

  async leaderView(memberId: string, viewer: AuthenticatedPrincipal) {
    const hasChurchWideAccess = viewer.roles.some((role) =>
      CHURCH_WIDE_READ_ROLES.includes(role),
    );

    const isDepartmentLeader = viewer.roles.includes('DEPARTMENT_LEADER');

    if (!hasChurchWideAccess && !isDepartmentLeader) {
      throw new ForbiddenException('Leadership access is required.');
    }

    // Pastors/admins can see the full profile across the church.
    if (hasChurchWideAccess) {
      return {
        accessLevel: 'FULL' as const,
        member: await this.repository.findById(memberId, viewer.churchId),
      };
    }

    const ledDepartmentIds = await this.repository.findLedDepartmentIds(
      viewer.id,
      viewer.churchId,
    );

    if (ledDepartmentIds.length === 0) {
      return {
        accessLevel: 'DIRECTORY' as const,
        member: await this.repository.directoryProfile(
          memberId,
          viewer.churchId,
        ),
      };
    }

    const belongsToLedDepartment = await this.repository.isMemberInDepartments(
      memberId,
      viewer.churchId,
      ledDepartmentIds,
    );

    if (belongsToLedDepartment) {
      return {
        accessLevel: 'FULL' as const,
        member: await this.repository.findById(
          memberId,
          viewer.churchId,
          ledDepartmentIds,
        ),
      };
    }

    return {
      accessLevel: 'DIRECTORY' as const,
      member: await this.repository.directoryProfile(memberId, viewer.churchId),
    };
  }

  async findById(memberId: string, viewer: AuthenticatedPrincipal) {
    const restrictToDepartmentIds = await this.resolveReadScope(viewer);
    return this.repository.findById(
      memberId,
      viewer.churchId,
      restrictToDepartmentIds,
    );
  }

  private async resolveReadScope(
    viewer: AuthenticatedPrincipal,
  ): Promise<string[] | undefined> {
    if (viewer.roles.some((role) => CHURCH_WIDE_READ_ROLES.includes(role))) {
      return undefined;
    }
    const ledDepartmentIds = await this.repository.findLedDepartmentIds(
      viewer.id,
      viewer.churchId,
    );
    if (ledDepartmentIds.length === 0) {
      throw new ForbiddenException(
        'You do not have access to the member directory.',
      );
    }
    return ledDepartmentIds;
  }

  findOwnProfile(user: AuthenticatedPrincipal) {
    return this.repository.findOwnProfile(user.id, user.churchId);
  }

  updateOwnProfile(user: AuthenticatedPrincipal, updates: UpdateOwnProfileDto) {
    if (Object.values(updates).every((value) => value === undefined)) {
      throw new BadRequestException('Provide at least one profile field.');
    }
    const normalizedUpdates = {
      ...updates,
      ...(updates.skills
        ? {
            skills: [
              ...new Set(
                updates.skills.map((skill) => skill.trim()).filter(Boolean),
              ),
            ],
          }
        : {}),
    };
    return this.repository.updateOwnProfile({
      userId: user.id,
      churchId: user.churchId,
      updates: normalizedUpdates,
    });
  }

  async updateProfilePhoto(
    user: AuthenticatedPrincipal,
    profilePhotoUrl: string | null,
  ) {
    await this.media.assertUsable(
      { url: profilePhotoUrl, key: null },
      { url: null, key: null },
      { churchId: user.churchId, purpose: 'PROFILE_PHOTO', userId: user.id },
    );
    const { previousPhotoUrl, ...updated } =
      await this.repository.updateProfilePhoto({
        userId: user.id,
        churchId: user.churchId,
        profilePhotoUrl,
      });
    // The old photo is no longer shown anywhere, so its file is deleted.
    if (previousPhotoUrl !== profilePhotoUrl)
      await this.media.release(previousPhotoUrl, user.churchId);
    return updated;
  }

  updateMember(input: {
    memberId: string;
    actorUserId: string;
    churchId: string;
    updates: UpdateMemberDto;
  }) {
    if (Object.values(input.updates).every((value) => value === undefined)) {
      throw new BadRequestException('Provide at least one member field.');
    }
    return this.repository.updateMember(input);
  }

  archiveMember(input: {
    memberId: string;
    actorUserId: string;
    churchId: string;
  }) {
    return this.repository.archiveMember(input);
  }

  setPrimaryDepartment(input: {
    memberId: string;
    churchId: string;
    actorUserId: string;
    departmentMembershipId: string | null;
    effectiveOn?: string;
    reason: string;
  }) {
    return this.repository.setPrimaryDepartment(input);
  }

  updateMinistryRoles(input: {
    memberId: string;
    churchId: string;
    actorUserId: string;
    roles: Array<'PASTOR' | 'DEPARTMENT_LEADER'>;
  }) {
    return this.repository.updateMinistryRoles(input);
  }
}
