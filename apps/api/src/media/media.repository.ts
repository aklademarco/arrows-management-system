import { Inject, Injectable } from '@nestjs/common';
import { and, count, eq, gte, isNull } from 'drizzle-orm';
import { DATABASE, type Database } from '../database/database.module';
import { mediaFiles } from '../database/schema';
import type { MediaPurpose } from './media-config';

@Injectable()
export class MediaRepository {
  constructor(@Inject(DATABASE) private readonly database: Database) {}

  async create(input: typeof mediaFiles.$inferInsert) {
    const [file] = await this.database
      .insert(mediaFiles)
      .values(input)
      .returning();
    return file;
  }

  async findActive(storageKey: string, churchId: string) {
    const [file] = await this.database
      .select()
      .from(mediaFiles)
      .where(
        and(
          eq(mediaFiles.storageKey, storageKey),
          eq(mediaFiles.churchId, churchId),
          isNull(mediaFiles.deletedAt),
        ),
      );
    return file ?? null;
  }

  async findBySourceUrl(sourceUrl: string) {
    const [file] = await this.database
      .select()
      .from(mediaFiles)
      .where(eq(mediaFiles.sourceUrl, sourceUrl));
    return file ?? null;
  }

  async markDeleted(id: string) {
    await this.database
      .update(mediaFiles)
      .set({ deletedAt: new Date() })
      .where(eq(mediaFiles.id, id));
  }

  async uploadsSince(userId: string, since: Date) {
    const [row] = await this.database
      .select({ total: count() })
      .from(mediaFiles)
      .where(
        and(
          eq(mediaFiles.uploadedBy, userId),
          gte(mediaFiles.createdAt, since),
        ),
      );
    return row.total;
  }

  /** Purpose is stored so a profile photo cannot be reused as a flyer. */
  static matches(file: { purpose: string }, purpose: MediaPurpose) {
    return file.purpose === purpose;
  }
}
