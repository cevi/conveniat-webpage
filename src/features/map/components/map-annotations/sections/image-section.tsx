'use client';

import { getImageAltInLocale } from '@/features/payload-cms/payload-cms/utils/images-meta-fields';
import type { Image as ImagePayloadDocumentType } from '@/features/payload-cms/payload-types';
import type { Locale, StaticTranslationString } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { ImageOff, X } from 'lucide-react';
import Image from 'next/image';
import type React from 'react';
import { useState } from 'react';

const closeText: StaticTranslationString = {
  de: 'Bild schliessen',
  en: 'Close image',
  fr: "Fermer l'image",
};

const openText: StaticTranslationString = {
  de: 'Bild öffnen: {{alt}}',
  en: 'Open image: {{alt}}',
  fr: "Ouvrir l'image : {{alt}}",
};

/** The full-screen image is not drawn wider than this. */
const FULL_SCREEN_MAX_WIDTH = 1000;
const FULL_SCREEN_MAX_HEIGHT = 800;

/**
 * An image in a box of a fixed size: the box is a neutral area while the image loads, and shows
 * an icon when there is no image to load or it cannot be loaded, e.g. offline.
 */
const AnnotationImage: React.FC<{
  url: string;
  alt: string;
  width: number;
  height: number;
  onDark?: boolean;
  className: string;
  imageClassName: string;
  style?: React.CSSProperties;
}> = ({ url, alt, width, height, onDark = false, className, imageClassName, style }) => {
  const [status, setStatus] = useState<'loading' | 'loaded' | 'failed'>(
    url === '' ? 'failed' : 'loading',
  );

  return (
    <span
      className={cn(
        'flex items-center justify-center',
        status !== 'loaded' && (onDark ? 'bg-white/10 text-white' : 'bg-quiet text-green-500'),
        status === 'loading' && 'motion-safe:animate-pulse',
        className,
      )}
      style={style}
    >
      {status === 'failed' ? (
        <ImageOff className={onDark ? 'size-12' : 'size-7'} strokeWidth={1.5} aria-hidden="true" />
      ) : (
        <Image
          src={url}
          alt={alt}
          width={width}
          height={height}
          onLoad={() => setStatus('loaded')}
          onError={() => setStatus('failed')}
          className={cn('size-full', imageClassName)}
        />
      )}
    </span>
  );
};

/** The largest box in the shape of the image that fits its container, known before it loads. */
const fullScreenBox = (image: ImagePayloadDocumentType): React.CSSProperties => {
  const width = image.width ?? FULL_SCREEN_MAX_WIDTH;
  const height = image.height ?? FULL_SCREEN_MAX_HEIGHT;
  return {
    aspectRatio: `${width} / ${height}`,
    width: `min(100cqw, ${Math.min(width, FULL_SCREEN_MAX_WIDTH)}px, 100cqh * ${width / height})`,
  };
};

interface AnnotationImagesSectionProperties {
  images: ImagePayloadDocumentType[];
  locale: Locale;
}

/**
 * The pictures of a place as a row of thumbnails that scrolls sideways; a tap opens one across
 * the whole screen, which a tap anywhere, its ✕ or Escape closes again.
 */
export const AnnotationImagesSection: React.FC<AnnotationImagesSectionProperties> = ({
  images,
  locale,
}) => {
  const [selectedImage, setSelectedImage] = useState<ImagePayloadDocumentType | undefined>();

  if (images.length === 0) {
    return <></>;
  }

  return (
    <section className="pt-1 pb-3">
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {images.map((image) => (
          <button
            key={image.id}
            type="button"
            onClick={() => setSelectedImage(image)}
            aria-label={openText[locale].replace('{{alt}}', getImageAltInLocale(locale, image))}
            className="focus-visible:focus-ring-inset h-24 w-24 shrink-0 cursor-pointer overflow-hidden rounded-[10px]"
          >
            <AnnotationImage
              key={image.url}
              url={image.url ?? ''}
              alt=""
              width={96}
              height={96}
              className="size-full"
              imageClassName="object-cover"
            />
          </button>
        ))}
      </div>

      <DialogPrimitive.Root
        open={selectedImage !== undefined}
        onOpenChange={(open) => !open && setSelectedImage(undefined)}
      >
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-[1000] bg-green-900/90" />
          <DialogPrimitive.Content
            aria-describedby={undefined}
            onClick={() => setSelectedImage(undefined)}
            className="fixed inset-0 z-[1000] flex items-center justify-center p-4 pt-[max(3.5rem,var(--status-bar-height))] pb-[max(1rem,env(safe-area-inset-bottom))] focus:outline-none"
          >
            {selectedImage !== undefined && (
              <>
                <DialogPrimitive.Title className="sr-only">
                  {getImageAltInLocale(locale, selectedImage)}
                </DialogPrimitive.Title>
                <div className="[container-type:size] flex size-full items-center justify-center">
                  <AnnotationImage
                    url={selectedImage.url ?? ''}
                    alt={getImageAltInLocale(locale, selectedImage)}
                    width={FULL_SCREEN_MAX_WIDTH}
                    height={FULL_SCREEN_MAX_HEIGHT}
                    onDark
                    className="shrink-0"
                    imageClassName="object-contain"
                    style={fullScreenBox(selectedImage)}
                  />
                </div>
              </>
            )}
            <DialogPrimitive.Close
              aria-label={closeText[locale]}
              className="absolute top-[max(0.75rem,var(--status-bar-height))] right-3 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 focus-visible:outline-white"
            >
              <X className="h-6 w-6" aria-hidden="true" />
            </DialogPrimitive.Close>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </section>
  );
};
