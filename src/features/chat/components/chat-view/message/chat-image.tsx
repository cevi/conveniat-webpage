/* eslint-disable @next/next/no-img-element */
'use client';
import { ImageLoadFailed } from '@/components/ui/image-load-failed';
import { ImageViewer } from '@/features/chat/components/chat-view/message/image-viewer';
import { useChatImageUrl } from '@/features/chat/hooks/use-chat-image-url';
import { useImageViewerHistory } from '@/features/chat/hooks/use-image-viewer-history';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import { useImageLoad } from '@/hooks/use-image-load';
import type { ChatImageDetails } from '@/lib/chat-images';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { previewBackground } from '@/utils/chat-image-preview';
import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';
import { useMemo, useState } from 'react';

const imageText: StaticTranslationString = {
  de: 'Bild',
  en: 'Image',
  fr: 'Image',
};

const openImageText: StaticTranslationString = {
  de: 'Bild gross anzeigen',
  en: 'Show image full screen',
  fr: "Afficher l'image en plein écran",
};

/** The shape kept free for an image whose size is not known, that of most phone photos. */
const UNKNOWN_SIZE: ChatImageDetails = { width: 1600, height: 1200 };

/** The least room an image gets, so that the way to load it again fits in. */
const MIN_WIDTH_PX = 160;

interface ChatImageProperties {
  /** Either an S3 key of a chat upload or a URL that can be rendered as is. */
  url: string;
  alt?: string | undefined;
  caption?: string | undefined;
  /** What the message knows of the image before it has loaded. */
  details?: ChatImageDetails | undefined;
}

/**
 * Renders a single image inside a chat bubble.
 *
 * A tap opens the image full screen, and the back gesture closes it again.
 *
 * The image has its space from the first frame on, in its own shape when the message says it, and
 * keeps it when the image cannot be loaded, so the messages around it stay where they are.
 */
export const ChatImage: React.FC<ChatImageProperties> = ({ url, alt, caption, details }) => {
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const viewer = useImageViewerHistory(url);
  const { displayUrl, isFetching, signAgain } = useChatImageUrl(url);
  const [loadedSize, setLoadedSize] = useState<ChatImageDetails>();
  const image = useImageLoad(displayUrl);

  // offline the query waits, and runs by itself once the connection is back
  const hasNoUrl = displayUrl === undefined && !isFetching;
  const hasFailed = hasNoUrl || image.status === 'failed';
  const retry = (): void => {
    // the signature may have expired
    signAgain();
    image.retry();
  };

  const altText = alt === undefined || alt === '' ? imageText[locale] : alt;
  const size = details ?? loadedSize ?? UNKNOWN_SIZE;
  const preview = useMemo(() => previewBackground(details?.preview), [details?.preview]);
  const frameStyle: React.CSSProperties = { aspectRatio: `${size.width} / ${size.height}` };

  return (
    <figure
      className="grid overflow-hidden rounded-lg"
      // as wide as the image wherever the bubble has the room for it, and never wider than that
      style={{ gridTemplateColumns: `minmax(0, ${Math.max(size.width, MIN_WIDTH_PX)}px)` }}
    >
      {hasFailed ? (
        <ImageLoadFailed onRetry={retry} locale={locale} className="w-full" style={frameStyle} />
      ) : (
        <button
          type="button"
          aria-label={openImageText[locale]}
          className={cn(
            'block w-full cursor-zoom-in',
            image.status === 'loading' &&
              preview === undefined &&
              'bg-quiet motion-safe:animate-pulse',
          )}
          style={
            image.status === 'loading' && preview !== undefined
              ? { ...frameStyle, backgroundImage: preview, backgroundSize: '100% 100%' }
              : frameStyle
          }
          disabled={displayUrl === undefined}
          onClick={(event) => {
            // the bubble would otherwise toggle its time
            event.stopPropagation();
            viewer.open();
          }}
        >
          {displayUrl !== undefined && (
            <img
              src={displayUrl}
              alt={altText}
              className="size-full object-cover"
              loading="lazy"
              onLoad={({ currentTarget }) => {
                setLoadedSize({
                  width: currentTarget.naturalWidth,
                  height: currentTarget.naturalHeight,
                });
                image.handleLoad();
              }}
              onError={image.handleError}
            />
          )}
        </button>
      )}
      {caption !== undefined && caption !== '' && (
        <figcaption className="mt-1 text-[0.7rem] leading-snug opacity-80">{caption}</figcaption>
      )}
      {viewer.isOpen && displayUrl !== undefined && (
        <ImageViewer
          src={displayUrl}
          alt={altText}
          caption={caption}
          locale={locale}
          onClose={viewer.close}
        />
      )}
    </figure>
  );
};
