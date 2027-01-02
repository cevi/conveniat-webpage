'use client';

import { ImageLoadFailed } from '@/components/ui/image-load-failed';
import type { GalleryPhoto } from '@/features/payload-cms/components/content-blocks/photo-gallery/gallery-photo';
import { usePhotoViewer } from '@/features/payload-cms/components/content-blocks/photo-gallery/use-photo-viewer';
import { useImageLoad } from '@/hooks/use-image-load';
import type { Locale, StaticTranslationString } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import Image from 'next/image';
import type React from 'react';
import { useRef } from 'react';

const openText: StaticTranslationString = {
  de: 'Bild öffnen: {alt}',
  en: 'Open image: {alt}',
  fr: 'Ouvrir l’image : {alt}',
};

/** About the height a row reaches once its photos have grown to fill it, in pixels. */
const FILLED_ROW_HEIGHT = { phone: 130, desktop: 280 };

/**
 * A photo in its row. The link leads to the photo itself, so a tap opens it before the page is
 * interactive as well.
 */
const PhotoTile: React.FC<{
  photo: GalleryPhoto;
  locale: Locale;
  onOpen: () => void;
}> = ({ photo, locale, onOpen }) => {
  const image = useImageLoad(photo.src);
  const ratio = photo.width / photo.height;

  if (image.status === 'failed') {
    return <ImageLoadFailed onRetry={image.retry} locale={locale} className="size-full min-h-0" />;
  }
  return (
    <a
      href={photo.src}
      aria-haspopup="dialog"
      aria-label={openText[locale].replace('{alt}', photo.alt)}
      onClick={(event) => {
        // a new tab or window shows the photo itself
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        onOpen();
      }}
      className={cn(
        'bg-quiet focus-visible:after:focus-ring-inset relative block size-full cursor-zoom-in scroll-my-24 outline-none after:absolute after:inset-0 after:rounded-[inherit]',
        image.status === 'loading' && 'motion-safe:animate-pulse',
      )}
    >
      <Image
        src={photo.src}
        alt=""
        width={photo.width}
        height={photo.height}
        sizes={`(min-width: 768px) ${Math.round(ratio * FILLED_ROW_HEIGHT.desktop)}px, ${Math.round(ratio * FILLED_ROW_HEIGHT.phone)}px`}
        onLoad={image.handleLoad}
        onError={image.handleError}
        className="size-full object-cover"
      />
    </a>
  );
};

/**
 * The photos in rows of one height, none of them cropped, in the order of the editor. All of them
 * are in the page with their size, so nothing moves while the browser loads each one as it is
 * about to scroll into view.
 *
 * A photo starts as wide as its shape makes it at the height of a row, and the photos of a row
 * share what is left of it in proportion to their shape, which keeps them equally high. One that
 * ends up alone in its row stops growing at two and a half times that height. The element behind
 * the last photo takes the rest of the last row, so its photos keep their size.
 */
export const PhotoGrid: React.FC<{
  id: string;
  photos: GalleryPhoto[];
  locale: Locale;
}> = ({ id, photos, locale }) => {
  const list = useRef<HTMLUListElement>(null);
  const openPhoto = usePhotoViewer({ id, photos, list, locale });

  return (
    <ul
      ref={list}
      className="m-0 flex list-none flex-wrap gap-1 p-0 [--row:95px] after:grow-[1000] after:content-[''] md:gap-2 md:[--row:210px]"
    >
      {photos.map((photo, index) => (
        <li
          // an editor may pick the same image twice
          key={`${photo.id}-${index}`}
          style={{ '--ratio': photo.width / photo.height } as React.CSSProperties}
          className="aspect-(--ratio) max-w-[min(100%,calc(var(--ratio)*var(--row)*2.5))] min-w-0 grow-(--ratio) basis-[calc(var(--ratio)*var(--row))] overflow-hidden rounded md:rounded-md"
        >
          <PhotoTile photo={photo} locale={locale} onOpen={() => openPhoto(index)} />
        </li>
      ))}
    </ul>
  );
};
