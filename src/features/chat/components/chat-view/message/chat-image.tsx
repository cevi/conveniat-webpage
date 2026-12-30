/* eslint-disable @next/next/no-img-element */
'use client';
import { ImageViewer } from '@/features/chat/components/chat-view/message/image-viewer';
import { useChatImageUrl } from '@/features/chat/hooks/use-chat-image-url';
import { useImageViewerHistory } from '@/features/chat/hooks/use-image-viewer-history';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { Loader2 } from 'lucide-react';
import type React from 'react';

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

interface ChatImageProperties {
  /** Either an S3 key of a chat upload or a URL that can be rendered as is. */
  url: string;
  alt?: string | undefined;
  caption?: string | undefined;
}

/**
 * Renders a single image inside a chat bubble.
 *
 * A tap opens the image full screen, and the back gesture closes it again.
 */
export const ChatImage: React.FC<ChatImageProperties> = ({ url, alt, caption }) => {
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const viewer = useImageViewerHistory(url);
  const { displayUrl, isLoading } = useChatImageUrl(url);

  if (isLoading) {
    return (
      <div className="bg-quiet flex h-48 w-64 items-center justify-center rounded-lg">
        <Loader2 className="h-6 w-6 animate-spin text-green-500" aria-hidden="true" />
      </div>
    );
  }

  if (displayUrl === undefined || displayUrl === '') return <></>;

  const altText = alt === undefined || alt === '' ? imageText[locale] : alt;

  return (
    <figure className="overflow-hidden rounded-lg">
      <button
        type="button"
        aria-label={openImageText[locale]}
        className="block w-full cursor-zoom-in"
        onClick={(event) => {
          // the bubble would otherwise toggle its time
          event.stopPropagation();
          viewer.open();
        }}
      >
        <img src={displayUrl} alt={altText} className="h-auto w-full object-cover" loading="lazy" />
      </button>
      {caption !== undefined && caption !== '' && (
        <figcaption className="mt-1 text-[0.7rem] leading-snug opacity-80">{caption}</figcaption>
      )}
      {viewer.isOpen && (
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
