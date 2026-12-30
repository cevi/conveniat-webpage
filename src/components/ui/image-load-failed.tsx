'use client';

import type { Locale, StaticTranslationString } from '@/types/types';
import { retryButtonTranslation } from '@/utils/shared-translations';
import { cn } from '@/utils/tailwindcss-override';
import { ImageOff } from 'lucide-react';
import type React from 'react';

const notLoadedText: StaticTranslationString = {
  de: 'Bild nicht geladen',
  en: 'Image not loaded',
  fr: 'Image non chargée',
};

/**
 * Stands in for a photo that could not be loaded, in the space the photo would take. All of it
 * is the button that loads the photo again.
 */
export const ImageLoadFailed: React.FC<{
  onRetry: () => void;
  locale: Locale;
  onDark?: boolean;
  className?: string;
  style?: React.CSSProperties | undefined;
}> = ({ onRetry, locale, onDark = false, className, style }) => (
  <button
    type="button"
    onClick={(event) => {
      // the photo sits in a message bubble or in a viewer that closes on a tap
      event.stopPropagation();
      onRetry();
    }}
    className={cn(
      'focus-visible:focus-ring-inset font-body flex min-h-24 cursor-pointer flex-col items-center justify-center gap-1 p-2 text-center text-[13px] leading-tight',
      onDark ? 'bg-white/10 text-white' : 'bg-quiet text-green-700',
      className,
    )}
    style={style}
  >
    <ImageOff className="mb-1 size-7 shrink-0" strokeWidth={1.5} aria-hidden="true" />
    <span>{notLoadedText[locale]}</span>
    <span className="font-semibold underline underline-offset-2">
      {retryButtonTranslation[locale]}
    </span>
  </button>
);
