'use client';

import type { GalleryPhoto } from '@/features/payload-cms/components/content-blocks/photo-gallery/gallery-photo';
import { openPhotoViewer } from '@/features/payload-cms/components/content-blocks/photo-gallery/photo-viewer';
import { useImageViewerHistory } from '@/hooks/use-image-viewer-history';
import type { Locale } from '@/types/types';
import type PhotoSwipe from 'photoswipe';
import type React from 'react';
import { useEffect, useEffectEvent, useRef } from 'react';

const loadPhotoSwipe = async (): Promise<typeof PhotoSwipe> => {
  const { default: PhotoSwipeClass } = await import('photoswipe');
  return PhotoSwipeClass;
};

/**
 * Opens the photos of a gallery full screen. All of them share one history entry, so the phone's
 * back gesture returns to the page from any photo.
 *
 * @returns opens the photo at an index
 */
export const usePhotoViewer = ({
  id,
  photos,
  list,
  locale,
}: {
  id: string;
  photos: GalleryPhoto[];
  /** the list with a child per photo */
  list: React.RefObject<HTMLUListElement | null>;
  locale: Locale;
}): ((index: number) => void) => {
  const { isOpen, open, close } = useImageViewerHistory(id);
  const viewer = useRef<typeof PhotoSwipe>(undefined);
  const shownIndex = useRef<number>(undefined);

  // ahead of the first tap, which then opens a photo without a signal as well
  useEffect(() => {
    loadPhotoSwipe().then(
      (loaded) => (viewer.current = loaded),
      () => {}, // the tap tries again
    );
  }, []);

  const show = useEffectEvent((): (() => void) | undefined => {
    if (viewer.current === undefined || shownIndex.current === undefined) {
      // the page was reloaded on the entry of the viewer, which no longer has a photo to show
      close();
      return undefined;
    }
    return openPhotoViewer({
      PhotoSwipeClass: viewer.current,
      photos,
      index: shownIndex.current,
      getTile: (index) => list.current?.children[index]?.querySelector<HTMLElement>('a, button'),
      locale,
      onChange: (index) => (shownIndex.current = index),
      onClose: close,
    });
  });

  useEffect(() => (isOpen ? show() : undefined), [isOpen]);

  return (index) => {
    shownIndex.current = index;
    if (viewer.current !== undefined) {
      open();
      return;
    }
    loadPhotoSwipe().then(
      (loaded) => {
        viewer.current = loaded;
        open();
      },
      () => globalThis.location.assign(photos[index]?.src ?? ''),
    );
  };
};
