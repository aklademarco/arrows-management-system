/**
 * Copies every image still served from Cloudinary onto this server and points
 * the records at the local copy. Safe to run repeatedly: each Cloudinary URL
 * is downloaded at most once (media_files.source_url), and rows already moved
 * are skipped. Rows whose image cannot be fetched keep their Cloudinary URL.
 *
 * In production:
 *   docker exec arrows-api node dist/media/import-cloudinary.js --dry-run
 *   docker exec arrows-api node dist/media/import-cloudinary.js
 */
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '../database/schema';
import { mediaUrl, type MediaPurpose } from './media-config';
import { MediaRepository } from './media.repository';
import { MediaService } from './media.service';
import { MediaStorage } from './media-storage';

const CLOUDINARY_PREFIX = 'https://res.cloudinary.com/';
const MAX_DOWNLOAD_BYTES = 25 * 1024 * 1024;

type Row = {
  id: string;
  church_id: string;
  owner_id: string | null;
  url: string;
};

type Target = {
  label: string;
  purpose: MediaPurpose;
  /** Rows still pointing at Cloudinary. */
  select: string;
  /** $1 id, $2 new url, $3 new key, $4 old url (guards against concurrent edits). */
  update: string;
};

const TARGETS: Target[] = [
  {
    label: 'profile photos',
    purpose: 'PROFILE_PHOTO',
    select: `SELECT m.id, u.church_id, u.id AS owner_id, m.profile_photo_url AS url
             FROM member_profiles m JOIN users u ON u.id = m.user_id
             WHERE m.profile_photo_url LIKE 'https://res.cloudinary.com/%'`,
    update: `UPDATE member_profiles SET profile_photo_url = $2, updated_at = now()
             -- Profiles store only the URL; $3 (the key) is referenced so every
             -- target takes the same parameters.
             WHERE id = $1 AND profile_photo_url = $4 AND $3::text IS NOT NULL`,
  },
  {
    label: 'feed flyers',
    purpose: 'FEED_FLYER',
    select: `SELECT id, church_id, created_by AS owner_id, flyer_url AS url
             FROM announcements
             WHERE flyer_url LIKE 'https://res.cloudinary.com/%'`,
    update: `UPDATE announcements SET flyer_url = $2, flyer_public_id = $3
             WHERE id = $1 AND flyer_url = $4`,
  },
  {
    label: 'publicity flyers',
    purpose: 'PUBLICITY_FLYER',
    select: `SELECT a.id, c.church_id, c.sender_user_id AS owner_id, a.cloudinary_url AS url
             FROM ministry_attachments a JOIN ministry_content c ON c.id = a.content_id
             WHERE a.cloudinary_url LIKE 'https://res.cloudinary.com/%'`,
    update: `UPDATE ministry_attachments
             SET cloudinary_url = $2, cloudinary_public_id = $3, mime_type = 'image/webp'
             WHERE id = $1 AND cloudinary_url = $4`,
  },
  {
    label: 'preacher images',
    purpose: 'PREACHER_IMAGE',
    select: `SELECT l.id, e.church_id, NULL::uuid AS owner_id, l.preacher_image_url AS url
             FROM event_liturgies l JOIN events e ON e.id = l.event_id
             WHERE l.preacher_image_url LIKE 'https://res.cloudinary.com/%'`,
    update: `UPDATE event_liturgies
             SET preacher_image_url = $2, preacher_image_public_id = $3
             WHERE id = $1 AND preacher_image_url = $4`,
  },
];

export type Downloader = (url: string) => Promise<Buffer>;

export async function downloadFromCloudinary(url: string): Promise<Buffer> {
  if (!url.startsWith(CLOUDINARY_PREFIX))
    throw new Error('not a Cloudinary URL');
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const declared = Number(response.headers.get('content-length') ?? 0);
  if (declared > MAX_DOWNLOAD_BYTES) throw new Error('file too large');
  const data = Buffer.from(await response.arrayBuffer());
  if (data.length > MAX_DOWNLOAD_BYTES) throw new Error('file too large');
  return data;
}

export type ImportSummary = Record<
  string,
  { found: number; moved: number; failed: number }
>;

export async function importCloudinaryImages(options: {
  pool: Pool;
  media: MediaService;
  repository: MediaRepository;
  download?: Downloader;
  dryRun?: boolean;
  log?: (line: string) => void;
}): Promise<ImportSummary> {
  const download = options.download ?? downloadFromCloudinary;
  const log = options.log ?? ((line: string) => console.log(line));
  const summary: ImportSummary = {};
  const churchIds = new Set<string>();

  for (const target of TARGETS) {
    const { rows } = await options.pool.query<Row>(target.select);
    const counts = { found: rows.length, moved: 0, failed: 0 };
    summary[target.label] = counts;
    if (options.dryRun) continue;

    for (const row of rows) {
      churchIds.add(row.church_id);
      try {
        const existing = await options.repository.findBySourceUrl(row.url);
        const stored = existing
          ? { url: mediaUrl(existing.storageKey), key: existing.storageKey }
          : await options.media.store(await download(row.url), target.purpose, {
              churchId: row.church_id,
              uploadedBy: row.owner_id,
              sourceUrl: row.url,
            });
        const result = await options.pool.query(target.update, [
          row.id,
          stored.url,
          stored.key,
          row.url,
        ]);
        if (result.rowCount) counts.moved += 1;
      } catch (error) {
        counts.failed += 1;
        // The id identifies the record; the URL is not personal data but is long.
        log(
          `  could not move ${target.label} record ${row.id}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
  }

  for (const [label, counts] of Object.entries(summary))
    log(
      options.dryRun
        ? `${label}: ${counts.found} to copy`
        : `${label}: ${counts.moved} of ${counts.found} moved, ${counts.failed} failed`,
    );

  if (!options.dryRun) {
    // One audit entry per church that had images to move.
    for (const churchId of churchIds)
      await options.pool.query(
        `INSERT INTO audit_logs (church_id, action, entity_type, metadata)
         VALUES ($1, 'MEDIA_IMPORTED_FROM_CLOUDINARY', 'MEDIA_FILE', $2)`,
        [churchId, JSON.stringify(summary)],
      );
  }
  return summary;
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    const repository = new MediaRepository(drizzle(pool, { schema }));
    const media = new MediaService(repository, new MediaStorage());
    const summary = await importCloudinaryImages({
      pool,
      media,
      repository,
      dryRun,
    });
    const failed = Object.values(summary).some((counts) => counts.failed > 0);
    if (failed) {
      console.log('Some images failed; run the command again to retry them.');
      process.exitCode = 1;
    }
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}
