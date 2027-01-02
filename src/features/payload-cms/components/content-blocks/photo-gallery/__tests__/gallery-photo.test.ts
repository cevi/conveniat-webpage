import { toGalleryPhotos } from '@/features/payload-cms/components/content-blocks/photo-gallery/gallery-photo';
import type { Image } from '@/features/payload-cms/payload-types';

const image = (overrides: Partial<Image> = {}): Image =>
  ({
    id: 'a',
    alt_de: 'Zelte am Abend',
    alt_en: 'Tents in the evening',
    alt_fr: 'Tentes le soir',
    imageCaption_de: 'Der erste Abend',
    url: '/api/images/file/zelte.webp',
    width: 4000,
    height: 3000,
    ...overrides,
  }) as Image;

describe('toGalleryPhotos', () => {
  it('shows the large version with its own size, in the language of the page', () => {
    const large = { url: '/api/images/file/zelte-large.webp', width: 1600, height: 1200 };

    expect(toGalleryPhotos([image({ sizes: { large } })], 'de')).toEqual([
      {
        id: 'a',
        src: expect.stringContaining('/api/images/file/zelte-large.webp') as string,
        width: 1600,
        height: 1200,
        alt: 'Zelte am Abend',
        caption: 'Der erste Abend',
      },
    ]);
  });

  it('shows the original of a photo too small for a large version', () => {
    const [photo] = toGalleryPhotos(
      [image({ sizes: { large: {} }, width: 800, height: 600 })],
      'de',
    );

    expect(photo?.src).toContain('/api/images/file/zelte.webp');
    expect(photo?.width).toBe(800);
  });

  it('leaves out deleted images and images without a file, and keeps the order', () => {
    const photos = toGalleryPhotos(
      [image({ id: 'b' }), 'deleted-id', image({ id: 'c', url: '' }), image({ id: 'a' })],
      'de',
    );

    expect(photos.map(({ id }) => id)).toEqual(['b', 'a']);
  });

  it('has no photos for a draft without images', () => {
    expect(toGalleryPhotos(undefined, 'de')).toEqual([]);
  });
});
