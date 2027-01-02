'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

const HISTORY_KEY = 'openImage';

const isOpenInHistory = (image: string): boolean =>
  (globalThis.history.state as Record<string, unknown> | null)?.[HISTORY_KEY] === image;

export interface ImageViewerHistory {
  isOpen: boolean;
  open: () => void;
  close: () => void;
}

/**
 * Opens an image full screen as its own history entry, so the phone's back gesture closes the
 * image instead of leaving the page. The entry keeps the address and only marks the image in its
 * state; Next.js copies its router state into it, so going back to the page needs no navigation.
 *
 * Whether the image is open is read from the current entry, not kept on its own: Next.js keeps a
 * page that was left alive in the background, and with state of its own the image would still be
 * open when the page comes back.
 *
 * @param image - what names the viewer on its page: the URL of the image, or the id of a gallery
 * that pages through its images in one entry
 */
export const useImageViewerHistory = (image: string): ImageViewerHistory => {
  const [isOpen, setIsOpen] = useState(false);
  // the step back lands a tick later; until then the entry still names the image
  const isGoingBack = useRef(false);

  // runs again when a page kept in the background comes back
  useEffect(() => {
    const follow = (): void => {
      isGoingBack.current = false;
      globalThis.history.scrollRestoration = 'auto';
      setIsOpen(isOpenInHistory(image));
    };
    follow();
    globalThis.addEventListener('popstate', follow);
    return (): void => globalThis.removeEventListener('popstate', follow);
  }, [image]);

  const open = useCallback((): void => {
    // The mode belongs to the entry that is current when it is set. The entry of the page is left
    // alone on the way back, so a viewer that scrolled the page to its last image keeps that place.
    globalThis.history.scrollRestoration = 'manual';
    globalThis.history.pushState({ [HISTORY_KEY]: image }, '');
    globalThis.history.scrollRestoration = 'auto';
    setIsOpen(true);
  }, [image]);

  const close = useCallback((): void => {
    // the back gesture has already left the entry; the close button and Escape still have to.
    // A tap on the close button also reaches the viewer's own tap-to-close, and a second step
    // back would leave the page.
    if (isOpenInHistory(image)) {
      if (!isGoingBack.current) globalThis.history.back();
      isGoingBack.current = true;
      return;
    }
    setIsOpen(false);
  }, [image]);

  return { isOpen, open, close };
};
