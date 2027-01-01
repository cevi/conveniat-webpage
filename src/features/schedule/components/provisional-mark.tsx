import type { Locale, StaticTranslationString } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { Info } from 'lucide-react';
import type React from 'react';

const texts = {
  pill: { de: 'Provisorisch', en: 'Provisional', fr: 'Provisoire' },
  day: {
    de: 'Dieser Tag ist noch provisorisch.',
    en: 'This day is still provisional.',
    fr: 'Ce jour est encore provisoire.',
  },
  block: {
    de: 'Dieser Block ist noch provisorisch.',
    en: 'This block is still provisional.',
    fr: 'Ce bloc est encore provisoire.',
  },
  canChange: {
    de: 'Zeit und Ort können sich noch ändern.',
    en: 'The time and place can still change.',
    fr: "L'heure et le lieu peuvent encore changer.",
  },
} as const satisfies Record<string, StaticTranslationString>;

/** On a block whose time and place can still change, while others of its day are fixed. */
export const ProvisionalPill: React.FC<{ locale: Locale; className?: string }> = ({
  locale,
  className,
}) => (
  <span
    className={cn(
      'border-line inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-xs leading-4 font-semibold text-green-700',
      className,
    )}
  >
    {texts.pill[locale]}
  </span>
);

/** Says once that the time and place can still change: for a whole day, or on a block's page. */
export const ProvisionalNote: React.FC<{
  about: 'day' | 'block';
  locale: Locale;
  className?: string;
}> = ({ about, locale, className }) => (
  <div
    className={cn(
      'bg-quiet flex items-start gap-2.5 rounded-[14px] px-3.5 py-3 text-[13px] leading-[18px] text-green-700',
      className,
    )}
  >
    <Info className="mt-px h-4 w-4 shrink-0" aria-hidden="true" />
    <p>
      <span className="font-semibold text-green-900">{texts[about][locale]}</span>{' '}
      {texts.canChange[locale]}
    </p>
  </div>
);
