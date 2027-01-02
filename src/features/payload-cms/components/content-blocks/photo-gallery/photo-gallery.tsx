import { toGalleryPhotos } from '@/features/payload-cms/components/content-blocks/photo-gallery/gallery-photo';
import { PhotoGrid } from '@/features/payload-cms/components/content-blocks/photo-gallery/photo-grid';
import type { Image } from '@/features/payload-cms/payload-types';
import type { Locale } from '@/types/types';
import type React from 'react';

/** Many photos in rows, each one whole; a tap opens it across the whole screen. */
export const PhotoGallery: React.FC<{
  id: string;
  images: (string | Image)[] | null | undefined;
  locale: Locale;
}> = ({ id, images, locale }) => {
  const photos = toGalleryPhotos(images, locale);
  if (photos.length === 0) return <></>;
  return <PhotoGrid id={id} photos={photos} locale={locale} />;
};
