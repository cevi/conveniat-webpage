import type { Locale, StaticTranslationString } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';

const cancelledText: StaticTranslationString = { de: 'Abgesagt', en: 'Cancelled', fr: 'Annulé' };

/** Beside the struck title of a block or a Schichteinsatz that does not take place. */
export const CancelledPill: React.FC<{ locale: Locale; className?: string }> = ({
  locale,
  className,
}) => (
  <span
    className={cn(
      'bg-danger-soft text-danger-text inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs leading-4 font-semibold',
      className,
    )}
  >
    {cancelledText[locale]}
  </span>
);
