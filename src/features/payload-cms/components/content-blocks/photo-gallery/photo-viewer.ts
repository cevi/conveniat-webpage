import 'photoswipe/style.css';
// after the styles of the library, which it changes
import '@/features/payload-cms/components/content-blocks/photo-gallery/photo-viewer.css';

import type { GalleryPhoto } from '@/features/payload-cms/components/content-blocks/photo-gallery/gallery-photo';
import type { Locale, StaticTranslationString } from '@/types/types';
import { retryButtonTranslation } from '@/utils/shared-translations';
import { getImageProps } from 'next/image';
import type PhotoSwipe from 'photoswipe';
import type { PhotoSwipeOptions } from 'photoswipe';

type Padding = ReturnType<NonNullable<PhotoSwipeOptions['paddingFn']>>;

const texts = {
  viewer: { de: 'Fotogalerie', en: 'Photo gallery', fr: 'Galerie de photos' },
  close: { de: 'Bild schliessen', en: 'Close image', fr: 'Fermer l’image' },
  zoom: {
    de: 'Bild vergrössern oder verkleinern',
    en: 'Zoom the image in or out',
    fr: 'Agrandir ou réduire l’image',
  },
  previous: { de: 'Vorheriges Bild', en: 'Previous image', fr: 'Image précédente' },
  next: { de: 'Nächstes Bild', en: 'Next image', fr: 'Image suivante' },
  position: {
    de: 'Bild {index} von {total}',
    en: 'Image {index} of {total}',
    fr: 'Image {index} sur {total}',
  },
  notLoaded: { de: 'Bild nicht geladen', en: 'Image not loaded', fr: 'Image non chargée' },
} satisfies Record<string, StaticTranslationString>;

/** An icon of Lucide as markup, which is what PhotoSwipe builds its buttons from. */
const icon = (paths: string): string =>
  `<svg class="photo-viewer__icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;

const icons = {
  close: icon('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'),
  // PhotoSwipe hides the upright bar while the photo is zoomed in, which turns the plus to a minus
  zoom: icon(
    '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/><path class="pswp__zoom-icn-bar-v" d="M11 8v6"/><path d="M8 11h6"/>',
  ),
  previous: icon('<path d="m15 18-6-6 6-6"/>'),
  next: icon('<path d="m9 18 6-6-6-6"/>'),
};

/** The width of an entry of a `srcset`, like `/photo.jpg 640w`. */
const widthOf = (candidate: string): number =>
  Number.parseInt(candidate.slice(candidate.lastIndexOf(' ')), 10);

/**
 * The photo in the widths our image optimizer makes. Widths above the photo's own are the same
 * file under another address, so only the first of them is offered: a zoom would load it again.
 */
const toSlide = (photo: GalleryPhoto): { src: string; srcset: string } => {
  const { props } = getImageProps({
    src: photo.src,
    alt: '',
    width: photo.width,
    height: photo.height,
    sizes: '100vw',
  });
  const candidates = (props.srcSet ?? '').split(', ');
  const fullSize = candidates.findIndex((candidate) => widthOf(candidate) >= photo.width);
  const offered = fullSize === -1 ? candidates : candidates.slice(0, fullSize + 1);
  return {
    src: offered.at(-1)?.split(' ')[0] ?? photo.src,
    srcset: offered.join(', '),
  };
};

/** Stands in for a photo that could not be loaded; all of it is the button that tries again. */
const createRetryButton = (locale: Locale, onRetry: () => void): HTMLButtonElement => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'photo-viewer__retry';
  const message = document.createElement('span');
  message.textContent = texts.notLoaded[locale];
  const action = document.createElement('strong');
  action.textContent = retryButtonTranslation[locale];
  button.append(message, action);
  button.addEventListener('click', onRetry);
  return button;
};

/**
 * Shows the photos across the whole screen with PhotoSwipe, which brings the swipe, the zoom, the
 * keyboard and the animations. This adds the caption, what a screen reader hears, and the retry.
 *
 * @returns closes the viewer
 */
export const openPhotoViewer = ({
  PhotoSwipeClass,
  photos,
  index,
  getTile,
  locale,
  onChange,
  onClose,
}: {
  PhotoSwipeClass: typeof PhotoSwipe;
  photos: GalleryPhoto[];
  index: number;
  /** the photo in the page, where the viewer opens from and returns to */
  getTile: (index: number) => HTMLElement | null | undefined;
  locale: Locale;
  onChange: (index: number) => void;
  onClose: () => void;
}): (() => void) => {
  const viewer: PhotoSwipe = new PhotoSwipeClass({
    dataSource: photos.map((photo) => ({
      ...toSlide(photo),
      width: photo.width,
      height: photo.height,
      alt: photo.alt,
    })),
    index,
    loop: false,
    bgOpacity: 1,
    mainClass: 'photo-viewer',
    // the focus goes to the photo shown last, not to the one that was tapped
    returnFocus: false,
    closeTitle: texts.close[locale],
    zoomTitle: texts.zoom[locale],
    arrowPrevTitle: texts.previous[locale],
    arrowNextTitle: texts.next[locale],
    closeSVG: icons.close,
    zoomSVG: icons.zoom,
    arrowPrevSVG: icons.previous,
    arrowNextSVG: icons.next,
    indexIndicatorSep: ' / ',
    imageClickAction: 'zoom',
    // a photo fits between the bars, next to the arrows where there is room for them
    paddingFn: ({ x }): Padding => ({
      top: viewer.topBar?.offsetHeight ?? 68,
      bottom: x < 768 ? 88 : 68,
      left: x < 768 ? 0 : 88,
      right: x < 768 ? 0 : 88,
    }),
  });

  // the small photo of the page until the large one is here
  viewer.addFilter('placeholderSrc', (source, content) => {
    const loaded = getTile(content.index)?.querySelector('img')?.currentSrc ?? '';
    return loaded === '' ? source : loaded;
  });
  viewer.addFilter(
    'thumbEl',
    // the type leaves out that PhotoSwipe fades when there is no thumbnail
    (thumbnail, _data, tileIndex) => getTile(tileIndex) ?? (thumbnail as HTMLElement),
  );
  viewer.addFilter('contentErrorElement', (_message, content) =>
    createRetryButton(locale, () => {
      viewer.refreshSlideContent(content.index);
      viewer.element?.focus();
    }),
  );

  viewer.on('uiRegister', () => {
    viewer.ui?.registerElement({
      name: 'caption',
      appendTo: 'wrapper',
      onInit: (element) => {
        viewer.on('change', () => {
          element.textContent = photos[viewer.currIndex]?.caption ?? '';
          element.scrollTop = 0;
        });
      },
    });
    viewer.ui?.registerElement({
      name: 'status',
      className: 'sr-only',
      appendTo: 'root',
      onInit: (element) => {
        element.setAttribute('role', 'status');
        viewer.on('change', () => {
          const position = texts.position[locale]
            .replace('{index}', String(viewer.currIndex + 1))
            .replace('{total}', String(photos.length));
          element.textContent = `${position}: ${photos[viewer.currIndex]?.alt ?? ''}`;
        });
      },
    });
  });

  viewer.on('change', () => {
    onChange(viewer.currIndex);
    // an arrow is switched off at either end, and would take the focus with it
    const focused = document.activeElement;
    if (focused instanceof HTMLButtonElement && focused.disabled) viewer.element?.focus();
  });
  viewer.on('bindEvents', () => {
    viewer.events.add(document.defaultView, 'online', () => {
      if (viewer.currSlide?.content.isError() === true)
        viewer.refreshSlideContent(viewer.currIndex);
    });
  });
  viewer.on('close', () => {
    getTile(viewer.currIndex)?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    onClose();
  });
  viewer.on('destroy', () => getTile(viewer.currIndex)?.focus({ preventScroll: true }));

  viewer.init();
  viewer.element?.setAttribute('aria-modal', 'true');
  viewer.element?.setAttribute('aria-label', texts.viewer[locale]);

  return () => {
    // PhotoSwipe ignores a close while it opens
    if (!viewer.opener.isOpen) viewer.on('openingAnimationEnd', () => viewer.close());
    viewer.close();
  };
};
