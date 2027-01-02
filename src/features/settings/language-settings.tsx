'use client';

import { segmentClassName, segmentedTrackClassName } from '@/components/ui/segmented-control';
import { languageOptions } from '@/config/language-options';
import { SettingsRow } from '@/features/settings/components/settings-row';
import type { Locale, StaticTranslationString } from '@/types/types';
import { switchLanguage } from '@/utils/switch-language';
import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';

const languageLabel: StaticTranslationString = {
  de: 'Sprache',
  en: 'Language',
  fr: 'Langue',
};

const seenByOthersText: StaticTranslationString = {
  de: 'Andere sehen im Chat, in welcher Sprache deine App ist.',
  en: 'Others see in the chat which language your app is in.',
  fr: 'Les autres voient dans le chat la langue de ton app.',
};

export const LanguageSettings: React.FC<{ locale: Locale }> = ({ locale }) => {
  return (
    <SettingsRow title={languageLabel[locale]} subtitle={seenByOthersText[locale]}>
      <div role="group" aria-label={languageLabel[locale]} className={segmentedTrackClassName}>
        {languageOptions.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            lang={value}
            onClick={() => switchLanguage(value)}
            aria-pressed={value === locale}
            className={cn(segmentClassName(value === locale), 'flex-1 text-sm font-semibold')}
          >
            {label}
          </button>
        ))}
      </div>
    </SettingsRow>
  );
};
