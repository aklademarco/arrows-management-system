import { resolve } from 'node:path';

export const MEDIA_PURPOSES = [
  'PROFILE_PHOTO',
  'FEED_FLYER',
  'PUBLICITY_FLYER',
  'PREACHER_IMAGE',
] as const;
export type MediaPurpose = (typeof MEDIA_PURPOSES)[number];

/** Directory images are written to. A Docker volume in production. */
export function mediaRoot() {
  return resolve(
    process.env.MEDIA_ROOT ||
      (process.env.NODE_ENV === 'production'
        ? '/data/media'
        : resolve(process.cwd(), 'storage/media')),
  );
}

/**
 * Public base URL images are served from, without a trailing slash. In
 * production nginx serves MEDIA_ROOT at {WEB_URL}/media; in development the
 * API serves it itself.
 */
export function mediaPublicUrl() {
  const configured =
    process.env.MEDIA_PUBLIC_URL ||
    (process.env.NODE_ENV === 'production'
      ? `${(process.env.WEB_URL ?? '').replace(/\/+$/, '')}/media`
      : `http://localhost:${process.env.API_PORT ?? 4000}/media`);
  return configured.replace(/\/+$/, '');
}

export function mediaUrl(storageKey: string) {
  return `${mediaPublicUrl()}/${storageKey}`;
}

/** The storage key of one of our media URLs, or null for any other URL. */
export function storageKeyFromUrl(url: string) {
  const prefix = `${mediaPublicUrl()}/`;
  if (!url.startsWith(prefix)) return null;
  const key = url.slice(prefix.length);
  return /^\d{4}\/\d{2}\/[0-9a-f-]{36}\.webp$/.test(key) ? key : null;
}
