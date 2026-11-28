import { randomUUID } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import sharp from 'sharp';
import * as schema from '../database/schema';
import { importCloudinaryImages } from './import-cloudinary';
import { MediaRepository } from './media.repository';
import { MediaService } from './media.service';
import { MediaStorage } from './media-storage';

/** Opt-in: runs against a throwaway schema in this PostgreSQL database. */
const databaseUrl = process.env.MEDIA_TEST_DATABASE_URL;
const describeDatabase = databaseUrl ? describe : describe.skip;

const OLD =
  'https://res.cloudinary.com/arrows/image/upload/v1/acms/members/a.jpg';
const FLYER = 'https://res.cloudinary.com/arrows/image/upload/v1/acms/f.png';
const BROKEN = 'https://res.cloudinary.com/arrows/image/upload/v1/gone.jpg';

describeDatabase('Media storage with PostgreSQL', () => {
  let adminPool: Pool;
  let pool: Pool;
  let root: string;
  let repository: MediaRepository;
  let media: MediaService;
  const schemaName = `media_test_${randomUUID().replaceAll('-', '')}`;
  const env = { ...process.env };
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), 'acms-media-'));
    process.env.MEDIA_ROOT = root;
    process.env.MEDIA_PUBLIC_URL = 'https://church.test/media';
    adminPool = new Pool({ connectionString: databaseUrl });
    await adminPool.query('CREATE EXTENSION IF NOT EXISTS btree_gist');
    await adminPool.query(`CREATE SCHEMA "${schemaName}"`);
    pool = new Pool({
      connectionString: databaseUrl,
      options: `-c search_path=${schemaName},public`,
    });
    const dir = resolve(__dirname, '../../drizzle');
    for (const file of (await readdir(dir))
      .filter((f) => f.endsWith('.sql'))
      .sort())
      await pool.query(await readFile(join(dir, file), 'utf8'));
    repository = new MediaRepository(drizzle(pool, { schema }));
    media = new MediaService(repository, new MediaStorage());

    const one = async <T>(text: string, values: unknown[] = []) =>
      (await pool.query<T & { id: string }>(text, values)).rows[0].id;
    ids.church = await one(
      `INSERT INTO churches (name, slug) VALUES ('Arrows', 'arrows') RETURNING id`,
    );
    ids.user = await one(
      `INSERT INTO users (church_id, email, password_hash, account_status)
       VALUES ($1, 'ama@example.test', 'x', 'ACTIVE') RETURNING id`,
      [ids.church],
    );
    ids.user2 = await one(
      `INSERT INTO users (church_id, email, password_hash, account_status)
       VALUES ($1, 'kofi@example.test', 'x', 'ACTIVE') RETURNING id`,
      [ids.church],
    );
    ids.profile = await one(
      `INSERT INTO member_profiles (user_id, first_name, last_name, profile_photo_url)
       VALUES ($1, 'Ama', 'Mensah', $2) RETURNING id`,
      [ids.user, OLD],
    );
    ids.profile2 = await one(
      `INSERT INTO member_profiles (user_id, first_name, last_name, profile_photo_url)
       VALUES ($1, 'Kofi', 'Owusu', $2) RETURNING id`,
      [ids.user2, BROKEN],
    );
    ids.post = await one(
      `INSERT INTO announcements (church_id, kind, title, flyer_url, flyer_public_id, created_by, updated_by)
       VALUES ($1, 'ANNOUNCEMENT', 'Youth night', $2, 'acms/f', $3, $3) RETURNING id`,
      [ids.church, FLYER, ids.user],
    );
  }, 60000);

  afterAll(async () => {
    process.env = { ...env };
    await pool?.end();
    if (adminPool) {
      await adminPool.query(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
      await adminPool.end();
    }
    await rm(root, { recursive: true, force: true });
  });

  const image = () =>
    sharp({
      create: { width: 1200, height: 900, channels: 3, background: '#555' },
    })
      .jpeg()
      .toBuffer();

  it('copies Cloudinary images once, keeps failures, and can be re-run', async () => {
    const downloads: string[] = [];
    const download = async (url: string) => {
      downloads.push(url);
      if (url === BROKEN) throw new Error('HTTP 404');
      return image();
    };
    const run = () =>
      importCloudinaryImages({
        pool,
        media,
        repository,
        download,
        log: () => {},
      });

    const dry = await importCloudinaryImages({
      pool,
      media,
      repository,
      download,
      dryRun: true,
      log: () => {},
    });
    expect(dry['profile photos'].found).toBe(2);
    expect(downloads).toEqual([]);

    const first = await run();
    expect(first['profile photos']).toEqual({ found: 2, moved: 1, failed: 1 });
    expect(first['feed flyers']).toEqual({ found: 1, moved: 1, failed: 0 });

    const {
      rows: [profile],
    } = await pool.query<{ profile_photo_url: string }>(
      'SELECT profile_photo_url FROM member_profiles WHERE id = $1',
      [ids.profile],
    );
    expect(profile.profile_photo_url).toMatch(
      /^https:\/\/church\.test\/media\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.webp$/,
    );
    const key = profile.profile_photo_url.replace(
      'https://church.test/media/',
      '',
    );
    expect((await stat(join(root, key))).size).toBeGreaterThan(0);
    const file = await repository.findActive(key, ids.church);
    expect(file).toMatchObject({
      purpose: 'PROFILE_PHOTO',
      uploadedBy: ids.user,
      sourceUrl: OLD,
      width: 800,
    });

    const {
      rows: [post],
    } = await pool.query<{ flyer_url: string; flyer_public_id: string }>(
      'SELECT flyer_url, flyer_public_id FROM announcements WHERE id = $1',
      [ids.post],
    );
    expect(post.flyer_url).toBe(
      `https://church.test/media/${post.flyer_public_id}`,
    );

    const {
      rows: [kept],
    } = await pool.query<{ profile_photo_url: string }>(
      'SELECT profile_photo_url FROM member_profiles WHERE id = $1',
      [ids.profile2],
    );
    expect(kept.profile_photo_url).toBe(BROKEN);

    // Second run retries only the failure and downloads nothing twice.
    downloads.length = 0;
    const second = await run();
    expect(downloads).toEqual([BROKEN]);
    expect(second['profile photos']).toEqual({ found: 1, moved: 0, failed: 1 });

    const { rows: audit } = await pool.query(
      `SELECT 1 FROM audit_logs WHERE action = 'MEDIA_IMPORTED_FROM_CLOUDINARY'`,
    );
    expect(audit).toHaveLength(2);
  });

  it('accepts only own uploads for profile photos and deletes replaced files', async () => {
    const actor = {
      id: ids.user,
      churchId: ids.church,
      email: 'ama@example.test',
      roles: ['MEMBER'],
    };
    const uploaded = await media.upload(
      { buffer: await image() },
      'PROFILE_PHOTO',
      actor,
    );
    const context = { churchId: ids.church, purpose: 'PROFILE_PHOTO' as const };
    const none = { url: null, key: null };

    await expect(
      media.assertUsable({ url: uploaded.url, key: null }, none, {
        ...context,
        userId: ids.user,
      }),
    ).resolves.toBeUndefined();
    await expect(
      media.assertUsable({ url: uploaded.url, key: null }, none, {
        ...context,
        userId: ids.user2,
      }),
    ).rejects.toThrow('uploaded through ACMS');

    await media.release(uploaded.url, ids.church);
    await expect(stat(join(root, uploaded.key))).rejects.toThrow();
    expect(await repository.findActive(uploaded.key, ids.church)).toBeNull();
    // A released image cannot be attached again.
    await expect(
      media.assertUsable({ url: uploaded.url, key: null }, none, {
        ...context,
        userId: ids.user,
      }),
    ).rejects.toThrow('uploaded through ACMS');
  });
});
