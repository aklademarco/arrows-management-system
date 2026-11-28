import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { MinistryContentService } from './ministry-content.service';

const media = {
  assertUsable: jest.fn().mockResolvedValue(undefined),
  release: jest.fn().mockResolvedValue(undefined),
};

describe('MinistryContentService', () => {
  const user = {
    id: 'user-id',
    churchId: 'church-id',
    email: 'leader@example.com',
    roles: ['DEPARTMENT_LEADER'],
  };
  const body = {
    title: 'Sunday service flyer',
    cloudinaryUrl: 'https://res.cloudinary.com/acms/image/upload/flyer.webp',
    cloudinaryPublicId: 'acms/flyers/flyer',
    fileName: 'flyer.webp',
    mimeType: 'image/webp',
  };

  it('prevents a non-publicity leader from submitting a flyer', async () => {
    const repository = {
      getAccess: jest.fn().mockResolvedValue({ canSubmitFlyer: false }),
      createFlyer: jest.fn(),
    };
    const service = new MinistryContentService(
      repository as never,
      media as never,
    );
    await expect(service.createFlyer(body, user)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('requires a Media department', async () => {
    const repository = {
      getAccess: jest.fn().mockResolvedValue({ canSubmitFlyer: true }),
      createFlyer: jest.fn(),
    };
    const service = new MinistryContentService(
      repository as never,
      media as never,
    );
    await expect(service.createFlyer(body, user)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('prevents a non-choir leader from publishing song lists', async () => {
    const repository = {
      getAccess: jest.fn().mockResolvedValue({ canSubmitSongList: false }),
      createSongList: jest.fn(),
    };
    const service = new MinistryContentService(
      repository as never,
      media as never,
    );
    await expect(
      service.createSongList(
        { title: 'Sunday worship', songs: [{ title: 'Way Maker' }] },
        user,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('publishes an ordered song list for an active choir leader', async () => {
    const repository = {
      getAccess: jest.fn().mockResolvedValue({
        canSubmitSongList: true,
        choirDepartment: { id: 'choir-id' },
        mediaDepartment: { id: 'media-id' },
      }),
      createSongList: jest.fn().mockResolvedValue({ id: 'content-id' }),
    };
    const service = new MinistryContentService(
      repository as never,
      media as never,
    );
    await expect(
      service.createSongList(
        { title: 'Sunday worship', songs: [{ title: 'Way Maker' }] },
        user,
      ),
    ).resolves.toEqual({ id: 'content-id' });
    expect(repository.createSongList).toHaveBeenCalledWith(
      expect.objectContaining({
        choirDepartmentId: 'choir-id',
        mediaDepartmentId: 'media-id',
      }),
    );
  });

  it('prevents non-Media members from changing workflow status', async () => {
    const repository = {
      getAccess: jest.fn().mockResolvedValue({ canManageMediaWork: false }),
      updateStatus: jest.fn(),
    };
    const service = new MinistryContentService(
      repository as never,
      media as never,
    );
    await expect(
      service.updateStatus('content-id', 'ACKNOWLEDGE' as never, user),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows an active Media member to acknowledge work', async () => {
    const repository = {
      getAccess: jest.fn().mockResolvedValue({ canManageMediaWork: true }),
      updateStatus: jest
        .fn()
        .mockResolvedValue({ id: 'content-id', status: 'ACKNOWLEDGED' }),
    };
    const service = new MinistryContentService(
      repository as never,
      media as never,
    );
    await expect(
      service.updateStatus('content-id', 'ACKNOWLEDGE' as never, user),
    ).resolves.toEqual({ id: 'content-id', status: 'ACKNOWLEDGED' });
  });
});
