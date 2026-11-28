import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import type { AuthenticatedPrincipal } from '../auth/authenticated.guard';
import { processImage } from './image-processor';
import { mediaUrl, storageKeyFromUrl, type MediaPurpose } from './media-config';
import { MediaRepository } from './media.repository';
import { MediaStorage } from './media-storage';

/** Roles that may upload each kind of image. The feature endpoint that later
 * uses the image still performs its own, stricter permission check. */
const UPLOAD_ROLES: Record<MediaPurpose, string[] | 'ANY'> = {
  PROFILE_PHOTO: 'ANY',
  FEED_FLYER: ['SUPER_ADMIN', 'ADMIN', 'PASTOR', 'DEPARTMENT_LEADER'],
  PUBLICITY_FLYER: ['SUPER_ADMIN', 'ADMIN', 'DEPARTMENT_LEADER'],
  PREACHER_IMAGE: ['SUPER_ADMIN', 'ADMIN'],
};

/** Bounds disk use from any one account. */
const DAILY_UPLOAD_LIMIT = 40;

export type ImageReference = { url: string | null; key: string | null };

@Injectable()
export class MediaService {
  private readonly logger = new Logger(MediaService.name);

  constructor(
    private readonly repository: MediaRepository,
    private readonly storage: MediaStorage,
  ) {}

  async upload(
    file: { buffer: Buffer } | undefined,
    purpose: MediaPurpose,
    user: AuthenticatedPrincipal,
  ) {
    const allowed = UPLOAD_ROLES[purpose];
    if (allowed !== 'ANY' && !user.roles.some((role) => allowed.includes(role)))
      throw new ForbiddenException('You cannot upload this kind of image.');
    if (!file?.buffer?.length)
      throw new BadRequestException('Choose an image to upload.');
    const since = new Date(Date.now() - 24 * 3600_000);
    if (
      (await this.repository.uploadsSince(user.id, since)) >= DAILY_UPLOAD_LIMIT
    )
      throw new HttpException(
        'You have reached today’s upload limit. Try again tomorrow.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    return this.store(file.buffer, purpose, {
      churchId: user.churchId,
      uploadedBy: user.id,
    });
  }

  /** Processes and saves an image; used by uploads and the Cloudinary import. */
  async store(
    input: Buffer,
    purpose: MediaPurpose,
    owner: { churchId: string; uploadedBy: string | null; sourceUrl?: string },
  ) {
    const image = await processImage(input, purpose);
    const key = await this.storage.save(image.data);
    try {
      const file = await this.repository.create({
        churchId: owner.churchId,
        uploadedBy: owner.uploadedBy,
        sourceUrl: owner.sourceUrl ?? null,
        purpose,
        storageKey: key,
        contentType: 'image/webp',
        byteSize: image.data.length,
        width: image.width,
        height: image.height,
      });
      return {
        id: file.id,
        key,
        url: mediaUrl(key),
        width: image.width,
        height: image.height,
      };
    } catch (error) {
      await this.storage.remove(key);
      throw error;
    }
  }

  /**
   * Checks an image reference before a feature saves it. An unchanged
   * reference is always accepted (it was checked when first saved). A new one
   * must be a live media file of this church, uploaded for this purpose, and
   * for profile photos uploaded by the same person.
   */
  async assertUsable(
    next: ImageReference,
    previous: ImageReference,
    context: { churchId: string; purpose: MediaPurpose; userId?: string },
  ) {
    if (next.url === null) return;
    if (next.url === previous.url && next.key === previous.key) return;
    const key = storageKeyFromUrl(next.url);
    if (!key || (next.key !== null && next.key !== key))
      throw new BadRequestException(
        'Images must be uploaded through ACMS before they can be used.',
      );
    const file = await this.repository.findActive(key, context.churchId);
    if (
      !file ||
      file.purpose !== context.purpose ||
      (context.userId !== undefined && file.uploadedBy !== context.userId)
    )
      throw new BadRequestException(
        'Images must be uploaded through ACMS before they can be used.',
      );
  }

  /** Deletes one of our images once nothing references it. Other URLs are ignored. */
  async release(url: string | null, churchId: string) {
    if (!url) return;
    const key = storageKeyFromUrl(url);
    if (!key) return;
    const file = await this.repository.findActive(key, churchId);
    if (!file) return;
    await this.repository.markDeleted(file.id);
    try {
      await this.storage.remove(key);
    } catch {
      this.logger.warn(
        `Could not delete media file ${key}; it is marked deleted.`,
      );
    }
  }
}
