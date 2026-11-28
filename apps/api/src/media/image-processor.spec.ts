import sharp from 'sharp';
import { processImage } from './image-processor';

function png(width: number, height: number) {
  return sharp({
    create: { width, height, channels: 3, background: '#6b21a8' },
  })
    .png()
    .toBuffer();
}

// The first sharp call in a worker loads its native library; allow for a busy machine.
jest.setTimeout(30_000);

describe('processImage', () => {
  it('re-encodes to WebP and shrinks to the purpose limit', async () => {
    const result = await processImage(await png(3000, 1500), 'PROFILE_PHOTO');
    const meta = await sharp(result.data).metadata();
    expect(meta.format).toBe('webp');
    expect([result.width, result.height]).toEqual([800, 400]);
  });

  it('never enlarges small images', async () => {
    const result = await processImage(await png(300, 200), 'FEED_FLYER');
    expect([result.width, result.height]).toEqual([300, 200]);
  });

  it('drops metadata such as GPS location', async () => {
    const withExif = await sharp(await png(400, 400))
      .jpeg()
      .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '5/1 36/1 0/1' } })
      .toBuffer();
    expect((await sharp(withExif).metadata()).exif).toBeDefined();

    const result = await processImage(withExif, 'FEED_FLYER');
    expect((await sharp(result.data).metadata()).exif).toBeUndefined();
  });

  it('rejects files that are not images, whatever their name', async () => {
    await expect(
      processImage(Buffer.from('<script>alert(1)</script>'), 'FEED_FLYER'),
    ).rejects.toThrow('not a readable image');
  });

  it('rejects image formats outside JPEG, PNG and WebP', async () => {
    const gif = await sharp(await png(10, 10))
      .gif()
      .toBuffer();
    await expect(processImage(gif, 'FEED_FLYER')).rejects.toThrow(
      'JPEG, PNG, or WebP',
    );
  });
});
