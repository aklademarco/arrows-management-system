import 'reflect-metadata';
import { ListMembersDto } from './dto/list-members.dto';
import { ListDirectoryDto } from './dto/list-directory.dto';
import type { MediaService } from '../media/media.service';
import { MembersRepository } from './members.repository';
import { MAX_MEMBER_EXPORT_ROWS, MembersService } from './members.service';
import { MemberFiltersDto } from './dto/member-filters.dto';

const media = {
  assertUsable: jest.fn().mockResolvedValue(undefined),
  release: jest.fn().mockResolvedValue(undefined),
} as unknown as MediaService;

describe('MembersService', () => {
  it('changes the primary assignment without changing memberships', async () => {
    const setPrimaryDepartment = jest.fn().mockResolvedValue({
      departmentMembershipId: 'membership-id',
      effectiveOn: '2026-08-01',
    });
    const service = new MembersService(
      {
        setPrimaryDepartment,
      } as unknown as MembersRepository,
      media,
    );
    const input = {
      memberId: 'member-id',
      churchId: 'church-id',
      actorUserId: 'admin-id',
      departmentMembershipId: 'membership-id',
      effectiveOn: '2026-08-01',
      reason: 'Primary responsibility changed.',
    };

    await service.setPrimaryDepartment(input);

    expect(setPrimaryDepartment).toHaveBeenCalledWith(input);
  });

  it('gives a leader full access to a member in a department they lead', async () => {
    const findLedDepartmentIds = jest.fn().mockResolvedValue(['department-a']);

    const isMemberInDepartments = jest.fn().mockResolvedValue(true);

    const findById = jest.fn().mockResolvedValue({
      id: 'member-id',
      email: 'member@example.com',
    });

    const directoryProfile = jest.fn();

    const service = new MembersService(
      {
        findLedDepartmentIds,
        isMemberInDepartments,
        findById,
        directoryProfile,
      } as unknown as MembersRepository,
      media,
    );

    const result = await service.leaderView('member-id', leader);

    expect(findLedDepartmentIds).toHaveBeenCalledWith('leader-id', 'church-id');

    expect(isMemberInDepartments).toHaveBeenCalledWith(
      'member-id',
      'church-id',
      ['department-a'],
    );

    expect(findById).toHaveBeenCalledWith('member-id', 'church-id', [
      'department-a',
    ]);

    expect(directoryProfile).not.toHaveBeenCalled();

    expect(result.accessLevel).toBe('FULL');
  });

  it('gives a leader directory access to a member outside their departments', async () => {
    const findLedDepartmentIds = jest.fn().mockResolvedValue(['department-a']);

    const isMemberInDepartments = jest.fn().mockResolvedValue(false);

    const findById = jest.fn();

    const directoryProfile = jest.fn().mockResolvedValue({
      id: 'member-id',
      firstName: 'Outside',
    });

    const service = new MembersService(
      {
        findLedDepartmentIds,
        isMemberInDepartments,
        findById,
        directoryProfile,
      } as unknown as MembersRepository,
      media,
    );

    const result = await service.leaderView('member-id', leader);

    expect(findById).not.toHaveBeenCalled();

    expect(directoryProfile).toHaveBeenCalledWith('member-id', 'church-id');

    expect(result.accessLevel).toBe('DIRECTORY');
  });

  it('falls back to directory access when a leader has no active department assignment', async () => {
    const findLedDepartmentIds = jest.fn().mockResolvedValue([]);

    const isMemberInDepartments = jest.fn();

    const directoryProfile = jest.fn().mockResolvedValue({
      id: 'member-id',
    });

    const service = new MembersService(
      {
        findLedDepartmentIds,
        isMemberInDepartments,
        directoryProfile,
      } as unknown as MembersRepository,
      media,
    );

    const result = await service.leaderView('member-id', leader);

    expect(isMemberInDepartments).not.toHaveBeenCalled();

    expect(directoryProfile).toHaveBeenCalledWith('member-id', 'church-id');

    expect(result.accessLevel).toBe('DIRECTORY');
  });

  it('gives church-wide leadership full member access', async () => {
    const findById = jest.fn().mockResolvedValue({
      id: 'member-id',
    });

    const findLedDepartmentIds = jest.fn();

    const service = new MembersService(
      {
        findById,
        findLedDepartmentIds,
      } as unknown as MembersRepository,
      media,
    );

    const result = await service.leaderView('member-id', admin);

    expect(findById).toHaveBeenCalledWith('member-id', 'church-id');

    expect(findLedDepartmentIds).not.toHaveBeenCalled();

    expect(result.accessLevel).toBe('FULL');
  });

  it('rejects leadership profile access from an ordinary member', async () => {
    const service = new MembersService({} as MembersRepository, media);

    await expect(
      service.leaderView('member-id', {
        id: 'member-user-id',
        churchId: 'church-id',
        email: 'member@example.com',
        roles: ['MEMBER'],
      }),
    ).rejects.toThrow('Leadership access is required.');
  });

  it('archives a member within the administrator church', async () => {
    const archiveMember = jest.fn().mockResolvedValue(undefined);
    const service = new MembersService(
      {
        archiveMember,
      } as unknown as MembersRepository,
      media,
    );
    const input = {
      memberId: 'member-id',
      actorUserId: 'admin-id',
      churchId: 'church-id',
    };

    await service.archiveMember(input);

    expect(archiveMember).toHaveBeenCalledWith(input);
  });

  it('passes trusted ministry roles with administrator church scope', async () => {
    const updateMinistryRoles = jest.fn().mockResolvedValue({
      memberId: 'member-id',
      roles: ['PASTOR'],
    });
    const service = new MembersService(
      {
        updateMinistryRoles,
      } as unknown as MembersRepository,
      media,
    );
    const input = {
      memberId: 'member-id',
      churchId: 'church-id',
      actorUserId: 'admin-id',
      roles: ['PASTOR'] as Array<'PASTOR' | 'DEPARTMENT_LEADER'>,
    };

    await service.updateMinistryRoles(input);

    expect(updateMinistryRoles).toHaveBeenCalledWith(input);
  });

  it('passes administrator member updates with church scope', async () => {
    const updateMember = jest.fn().mockResolvedValue({ id: 'member-id' });
    const service = new MembersService(
      {
        updateMember,
      } as unknown as MembersRepository,
      media,
    );
    const input = {
      memberId: 'member-id',
      actorUserId: 'admin-id',
      churchId: 'church-id',
      updates: { membershipStatus: 'ON_LEAVE' as const },
    };

    await service.updateMember(input);

    expect(updateMember).toHaveBeenCalledWith(input);
  });

  it('updates only the authenticated member profile', async () => {
    const updateOwnProfile = jest.fn().mockResolvedValue({ id: 'member-id' });
    const service = new MembersService(
      {
        updateOwnProfile,
      } as unknown as MembersRepository,
      media,
    );

    await service.updateOwnProfile(
      {
        id: 'user-id',
        churchId: 'church-id',
        email: 'member@example.com',
        roles: ['MEMBER'],
      },
      { firstName: 'Updated' },
    );

    expect(updateOwnProfile).toHaveBeenCalledWith({
      userId: 'user-id',
      churchId: 'church-id',
      updates: { firstName: 'Updated' },
    });
  });

  it('normalizes duplicate directory skills before saving', async () => {
    const updateOwnProfile = jest.fn().mockResolvedValue({ id: 'member-id' });
    const service = new MembersService(
      {
        updateOwnProfile,
      } as unknown as MembersRepository,
      media,
    );

    await service.updateOwnProfile(
      {
        id: 'user-id',
        churchId: 'church-id',
        email: 'member@example.com',
        roles: ['MEMBER'],
      },
      { skills: [' Singing ', 'Singing', 'Teaching'] },
    );

    expect(updateOwnProfile).toHaveBeenCalledWith({
      userId: 'user-id',
      churchId: 'church-id',
      updates: { skills: ['Singing', 'Teaching'] },
    });
  });

  it('rejects an empty profile update', () => {
    const service = new MembersService({} as MembersRepository, media);

    expect(() =>
      service.updateOwnProfile(
        {
          id: 'user-id',
          churchId: 'church-id',
          email: 'member@example.com',
          roles: ['MEMBER'],
        },
        {},
      ),
    ).toThrow('Provide at least one profile field.');
  });

  const admin = {
    id: 'admin-id',
    churchId: 'church-id',
    email: 'admin@example.com',
    roles: ['ADMIN'],
  };
  const leader = {
    id: 'leader-id',
    churchId: 'church-id',
    email: 'leader@example.com',
    roles: ['DEPARTMENT_LEADER'],
  };

  it('loads any member in the church for an administrator', async () => {
    const findById = jest.fn().mockResolvedValue({ id: 'member-id' });
    const service = new MembersService(
      {
        findById,
      } as unknown as MembersRepository,
      media,
    );

    await service.findById('member-id', admin);

    expect(findById).toHaveBeenCalledWith('member-id', 'church-id', undefined);
  });

  it('gives an administrator the whole-church member list', async () => {
    const list = jest.fn().mockResolvedValue({ items: [], total: 0 });
    const service = new MembersService(
      {
        list,
      } as unknown as MembersRepository,
      media,
    );
    const query = new ListMembersDto();
    query.search = 'Marco';

    await service.list(query, admin);

    expect(list).toHaveBeenCalledWith(query, 'church-id', undefined);
  });

  it('restricts a leader to the members of their led departments', async () => {
    const list = jest.fn().mockResolvedValue({ items: [], total: 0 });
    const findLedDepartmentIds = jest.fn().mockResolvedValue(['dept-a']);
    const service = new MembersService(
      {
        list,
        findLedDepartmentIds,
      } as unknown as MembersRepository,
      media,
    );
    const query = new ListMembersDto();

    await service.list(query, leader);

    expect(findLedDepartmentIds).toHaveBeenCalledWith('leader-id', 'church-id');
    expect(list).toHaveBeenCalledWith(query, 'church-id', ['dept-a']);
  });

  it('denies the directory to a viewer who leads nothing', async () => {
    const findLedDepartmentIds = jest.fn().mockResolvedValue([]);
    const service = new MembersService(
      {
        findLedDepartmentIds,
      } as unknown as MembersRepository,
      media,
    );

    await expect(service.list(new ListMembersDto(), leader)).rejects.toThrow(
      'You do not have access to the member directory.',
    );
  });

  it('allows a member to load the privacy-safe church directory', async () => {
    const directory = jest.fn().mockResolvedValue({ items: [], total: 0 });
    const service = new MembersService(
      {
        directory,
      } as unknown as MembersRepository,
      media,
    );
    const query = new ListDirectoryDto();
    const member = {
      id: 'member-user-id',
      churchId: 'church-id',
      email: 'member@example.com',
      roles: ['MEMBER'],
    };

    await service.directory(query, member);

    expect(directory).toHaveBeenCalledWith(query, 'church-id');
  });

  it('loads a privacy-safe directory profile within the viewer church', async () => {
    const directoryProfile = jest.fn().mockResolvedValue({ id: 'member-id' });
    const service = new MembersService(
      {
        directoryProfile,
      } as unknown as MembersRepository,
      media,
    );

    await service.directoryProfile('member-id', {
      id: 'viewer-id',
      churchId: 'church-id',
      email: 'viewer@example.com',
      roles: ['MEMBER'],
    });

    expect(directoryProfile).toHaveBeenCalledWith('member-id', 'church-id');
  });

  describe('exportMembers', () => {
    const exportRow = {
      id: 'member-id',
      firstName: 'Ama',
      lastName: 'Mensah',
      otherNames: null,
      email: 'ama@example.com',
      phone: null,
      dateOfBirth: null,
      homeAddress: '12 Palm Street',
      closestLandmark: 'Shell station',
      accountStatus: 'ACTIVE',
      membershipStatus: 'ACTIVE',
      createdAt: new Date('2026-01-15T10:00:00Z'),
      departments: [],
    };

    it('exports the whole church for a pastor and audits it', async () => {
      const listForExport = jest.fn().mockResolvedValue([exportRow]);
      const recordMemberExport = jest.fn().mockResolvedValue(undefined);
      const service = new MembersService(
        {
          listForExport,
          recordMemberExport,
        } as unknown as MembersRepository,
        media,
      );
      const filters = new MemberFiltersDto();
      filters.membershipStatus = 'ACTIVE';

      const file = await service.exportMembers(filters, {
        ...admin,
        roles: ['PASTOR'],
      });

      expect(listForExport).toHaveBeenCalledWith(
        filters,
        'church-id',
        undefined,
        MAX_MEMBER_EXPORT_ROWS + 1,
      );
      expect(recordMemberExport).toHaveBeenCalledWith({
        churchId: 'church-id',
        actorUserId: 'admin-id',
        rowCount: 1,
        filters,
        restrictedToDepartmentIds: undefined,
      });
      expect(file.filename).toMatch(/^members-\d{4}-\d{2}-\d{2}\.xlsx$/);
      // xlsx files are zip archives, which start with "PK".
      expect(file.content.subarray(0, 2).toString()).toBe('PK');
    });

    it('limits a department leader to the departments they lead', async () => {
      const listForExport = jest.fn().mockResolvedValue([]);
      const recordMemberExport = jest.fn().mockResolvedValue(undefined);
      const findLedDepartmentIds = jest.fn().mockResolvedValue(['dept-a']);
      const service = new MembersService(
        {
          listForExport,
          recordMemberExport,
          findLedDepartmentIds,
        } as unknown as MembersRepository,
        media,
      );
      const filters = new MemberFiltersDto();

      await service.exportMembers(filters, leader);

      expect(listForExport).toHaveBeenCalledWith(
        filters,
        'church-id',
        ['dept-a'],
        MAX_MEMBER_EXPORT_ROWS + 1,
      );
      expect(recordMemberExport).toHaveBeenCalledWith(
        expect.objectContaining({ restrictedToDepartmentIds: ['dept-a'] }),
      );
    });

    it('denies the export to a viewer who leads nothing', async () => {
      const listForExport = jest.fn();
      const service = new MembersService(
        {
          listForExport,
          findLedDepartmentIds: jest.fn().mockResolvedValue([]),
        } as unknown as MembersRepository,
        media,
      );

      await expect(
        service.exportMembers(new MemberFiltersDto(), leader),
      ).rejects.toThrow('You do not have access to the member directory.');
      expect(listForExport).not.toHaveBeenCalled();
    });

    it('rejects exports above the row limit without auditing', async () => {
      const recordMemberExport = jest.fn();
      const service = new MembersService(
        {
          listForExport: jest
            .fn()
            .mockResolvedValue(
              Array.from(
                { length: MAX_MEMBER_EXPORT_ROWS + 1 },
                () => exportRow,
              ),
            ),
          recordMemberExport,
        } as unknown as MembersRepository,
        media,
      );

      await expect(
        service.exportMembers(new MemberFiltersDto(), admin),
      ).rejects.toThrow('Narrow the filters');
      expect(recordMemberExport).not.toHaveBeenCalled();
    });
  });
});
