/** @jest-environment node */
import { readPictureFormat, toStill } from '@/features/concepts/api/convert-picture';
import sharp from 'sharp';

// ESLint cannot resolve sharp's types, tsc can; see `convert-picture.ts`
/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-argument */

/** Two frames of 1x1, one black and one white. */
const GIF = Buffer.from(
  '47494638396101000100800000000000ffffff21ff0b4e45545343415045322e300301000000' +
    '21f904000a0000002c00000000010001000002024401' +
    '0021f904000a0000002c0000000001000100000202' +
    '4c01003b',
  'hex',
);

describe('readPictureFormat', () => {
  it('knows a GIF, which may move', async () => {
    await expect(readPictureFormat(GIF)).resolves.toBe('gif');
  });

  it('takes no animated WebP, because the page could not pause it', async () => {
    const animated = await sharp(GIF, { animated: true }).webp().toBuffer();
    await expect(readPictureFormat(animated)).resolves.toBeUndefined();
    await expect(readPictureFormat(await toStill(GIF))).resolves.toBe('webp');
  });

  it('names no format for something that is no picture', async () => {
    await expect(readPictureFormat(Buffer.from('<svg'))).resolves.toBeUndefined();
  });
});
