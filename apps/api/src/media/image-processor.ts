import { BadRequestException } from '@nestjs/common';
import sharp from 'sharp';
import type { MediaPurpose } from './media-config';

/** Largest edge, in pixels, kept for each kind of image. */
const MAX_EDGE: Record<MediaPurpose, number> = {
  PROFILE_PHOTO: 800,
  FEED_FLYER: 2000,
  PUBLICITY_FLYER: 2400,
  PREACHER_IMAGE: 1000,
};

const ACCEPTED_FORMATS = new Set(['jpeg', 'png', 'webp']);

/**
 * Decodes the upload (so a renamed non-image is rejected by its contents, not
 * its name), applies the camera's rotation, shrinks it, and re-encodes it as
 * WebP. Re-encoding drops all metadata, including phone GPS location.
 */
export async function processImage(input: Buffer, purpose: MediaPurpose) {
  let format: string | undefined;
  try {
    ({ format } = await sharp(input, {
      limitInputPixels: 40_000_000,
    }).metadata());
  } catch {
    throw new BadRequestException('This file is not a readable image.');
  }
  if (!format || !ACCEPTED_FORMATS.has(format))
    throw new BadRequestException('Choose a JPEG, PNG, or WebP image.');

  const edge = MAX_EDGE[purpose];
  const { data, info } = await sharp(input, { limitInputPixels: 40_000_000 })
    .rotate()
    .resize({
      width: edge,
      height: edge,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .webp({ quality: 82 })
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}
