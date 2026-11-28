import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { mediaRoot } from './media-config';

/** Writes and removes image files under MEDIA_ROOT. */
@Injectable()
export class MediaStorage {
  /** Saves the bytes under a new random key like 2026/11/<uuid>.webp. */
  async save(data: Buffer, now = new Date()) {
    const key = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}/${randomUUID()}.webp`;
    const path = join(mediaRoot(), key);
    await mkdir(dirname(path), { recursive: true, mode: 0o755 });
    // Write then rename, so nginx never serves a half-written file.
    const temporary = `${path}.${randomUUID()}.tmp`;
    await writeFile(temporary, data, { mode: 0o644 });
    await rename(temporary, path);
    return key;
  }

  async remove(key: string) {
    await rm(join(mediaRoot(), key), { force: true });
  }
}
