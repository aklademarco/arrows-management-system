import sharp from 'sharp';
import type { AuthenticatedPrincipal } from '../auth/authenticated.guard';
import type { MediaRepository } from './media.repository';
import { MediaService } from './media.service';

const KEY = '2026/11/0b6f7a52-5d1e-4f2b-9a3c-1d2e3f4a5b6c.webp';
const URL = `https://lcciarrows.org/media/${KEY}`;

const member: AuthenticatedPrincipal = {
  id: 'user-1',
  churchId: 'church-1',
  email: 'm@example.test',
  roles: ['MEMBER'],
};

function setup(file: Record<string, unknown> | null = null) {
  const repository = {
    create: jest
      .fn()
      .mockImplementation((row: Record<string, unknown>) =>
        Promise.resolve({ id: 'media-1', ...row }),
      ),
    findActive: jest.fn().mockResolvedValue(file),
    markDeleted: jest.fn().mockResolvedValue(undefined),
    uploadsSince: jest.fn().mockResolvedValue(0),
  };
  const storage = {
    save: jest.fn().mockResolvedValue(KEY),
    remove: jest.fn().mockResolvedValue(undefined),
  };
  return {
    repository,
    storage,
    service: new MediaService(
      repository as unknown as MediaRepository,
      storage,
    ),
  };
}

const image = () =>
  sharp({ create: { width: 50, height: 50, channels: 3, background: '#000' } })
    .png()
    .toBuffer();

// The first sharp call in a worker loads its native library; allow for a busy machine.
jest.setTimeout(30_000);

describe('MediaService', () => {
  const env = process.env.MEDIA_PUBLIC_URL;
  beforeAll(() => {
    process.env.MEDIA_PUBLIC_URL = 'https://lcciarrows.org/media';
  });
  afterAll(() => {
    process.env.MEDIA_PUBLIC_URL = env;
  });

  describe('upload', () => {
    it('stores a processed image and records who uploaded it', async () => {
      const { service, repository, storage } = setup();
      const result = await service.upload(
        { buffer: await image() },
        'PROFILE_PHOTO',
        member,
      );
      expect(result).toMatchObject({ key: KEY, url: URL });
      expect(storage.save).toHaveBeenCalled();
      expect(repository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          churchId: 'church-1',
          uploadedBy: 'user-1',
          purpose: 'PROFILE_PHOTO',
          storageKey: KEY,
          contentType: 'image/webp',
        }),
      );
    });

    it('limits who can upload each kind of image', async () => {
      const { service } = setup();
      await expect(
        service.upload({ buffer: await image() }, 'PREACHER_IMAGE', member),
      ).rejects.toThrow('cannot upload this kind');
      await expect(
        service.upload({ buffer: await image() }, 'FEED_FLYER', member),
      ).rejects.toThrow('cannot upload this kind');
    });

    it('rejects a missing file and enforces the daily limit', async () => {
      const { service, repository } = setup();
      await expect(
        service.upload(undefined, 'PROFILE_PHOTO', member),
      ).rejects.toThrow('Choose an image');
      repository.uploadsSince.mockResolvedValueOnce(40);
      await expect(
        service.upload({ buffer: await image() }, 'PROFILE_PHOTO', member),
      ).rejects.toThrow('upload limit');
    });

    it('removes the written file if recording it fails', async () => {
      const { service, repository, storage } = setup();
      repository.create.mockRejectedValueOnce(new Error('db down'));
      await expect(
        service.store(await image(), 'FEED_FLYER', {
          churchId: 'church-1',
          uploadedBy: null,
        }),
      ).rejects.toThrow('db down');
      expect(storage.remove).toHaveBeenCalledWith(KEY);
    });
  });

  describe('assertUsable', () => {
    const none = { url: null, key: null };
    const profile = {
      churchId: 'church-1',
      purpose: 'PROFILE_PHOTO' as const,
      userId: 'user-1',
    };

    it('accepts removal and unchanged references without a lookup', async () => {
      const { service, repository } = setup();
      await service.assertUsable(none, none, profile);
      const legacy = { url: 'https://res.cloudinary.com/x/a.jpg', key: 'a' };
      await service.assertUsable(legacy, legacy, profile);
      expect(repository.findActive).not.toHaveBeenCalled();
    });

    it('accepts a live image of this church, purpose and uploader', async () => {
      const { service, repository } = setup({
        purpose: 'PROFILE_PHOTO',
        uploadedBy: 'user-1',
      });
      await expect(
        service.assertUsable({ url: URL, key: null }, none, profile),
      ).resolves.toBeUndefined();
      expect(repository.findActive).toHaveBeenCalledWith(KEY, 'church-1');
    });

    it.each([
      ['an outside URL', { url: 'https://evil.test/x.webp', key: null }, null],
      [
        'a new Cloudinary URL',
        { url: 'https://res.cloudinary.com/x/a.jpg', key: 'a' },
        null,
      ],
      [
        'a mismatched key',
        { url: URL, key: '2026/11/other.webp' },
        { purpose: 'PROFILE_PHOTO', uploadedBy: 'user-1' },
      ],
      ['an unknown or deleted file', { url: URL, key: null }, null],
      [
        'another purpose',
        { url: URL, key: null },
        { purpose: 'FEED_FLYER', uploadedBy: 'user-1' },
      ],
      [
        'another uploader',
        { url: URL, key: null },
        { purpose: 'PROFILE_PHOTO', uploadedBy: 'user-2' },
      ],
    ])('rejects %s', async (_label, next, file) => {
      const { service } = setup(file);
      await expect(service.assertUsable(next, none, profile)).rejects.toThrow(
        'uploaded through ACMS',
      );
    });
  });

  describe('release', () => {
    it('marks our file deleted and removes it from disk', async () => {
      const { service, repository, storage } = setup({ id: 'media-1' });
      await service.release(URL, 'church-1');
      expect(repository.markDeleted).toHaveBeenCalledWith('media-1');
      expect(storage.remove).toHaveBeenCalledWith(KEY);
    });

    it('ignores links that are not ours', async () => {
      const { service, repository } = setup();
      await service.release('https://res.cloudinary.com/x/a.jpg', 'church-1');
      await service.release(null, 'church-1');
      expect(repository.findActive).not.toHaveBeenCalled();
    });
  });
});
