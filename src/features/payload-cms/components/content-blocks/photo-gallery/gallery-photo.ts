import {
  getImageAltInLocale,
  getImageCaptionInLocale,
  getRelativeImageUrl,
} from '@/features/payload-cms/payload-cms/utils/images-meta-fields';
import type { Image } from '@/features/payload-cms/payload-types';
import type { Locale } from '@/types/types';

/** What the browser needs to know of a photo, in the language of the page. */
export interface GalleryPhoto {
  id: string;
  src: string;
  width: number;
  height: number;
  alt: string;
  caption: string;
}

/**
 * The photos of a gallery in one language, without the rest of their CMS documents. A draft skips
 * validation, so an image that is missing or has no file is left out.
 */
export const toGalleryPhotos = (
  images: (string | Image)[] | null | undefined,
  locale: Locale,
): GalleryPhoto[] =>
  (images ?? []).flatMap((image) => {
    // an image that was deleted stays behind as its id
    if (typeof image !== 'object') return [];
    const large = image.sizes?.large;
    // a small original has no large version
    const file = typeof large?.url === 'string' && large.url !== '' ? large : image;
    if (typeof file.url !== 'string' || file.url === '') return [];
    return [
      {
        id: image.id,
        src: getRelativeImageUrl(file.url),
        // an SVG without a size gets the shape most photos have
        width: file.width ?? 3,
        height: file.height ?? 2,
        alt: getImageAltInLocale(locale, image),
        caption: getImageCaptionInLocale(locale, image) ?? '',
      },
    ];
  });
