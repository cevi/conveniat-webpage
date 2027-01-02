'use client';

import { searchButtonText, useMenuSearch } from '@/components/menu/search';
import { AppSearchBar } from '@/components/ui/app-search-bar';
import { segmentClassName, segmentedTrackClassName } from '@/components/ui/segmented-control';
import { languageOptions } from '@/config/language-options';
import type { Locale, StaticTranslationString } from '@/types/types';
import { switchLanguage } from '@/utils/switch-language';
import { cn } from '@/utils/tailwindcss-override';
import type React from 'react';
import { useState } from 'react';

const languageLabel: StaticTranslationString = {
  de: 'Sprache',
  en: 'Language',
  fr: 'Langue',
};

/**
 * The language and the search, the first row of the app's menu. The languages are all in sight,
 * so somebody who cannot read the menu finds theirs without opening anything.
 */
export const AppMenuTools: React.FC<{ locale: Locale; actionURL: string }> = ({
  locale,
  actionURL,
}) => {
  const search = useMenuSearch(locale, actionURL);
  const [searchInput, setSearchInput] = useState('');

  const onSubmit = (event: React.SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault();
    search(searchInput);
  };

  return (
    <div className="flex items-center gap-2">
      <div
        role="group"
        aria-label={languageLabel[locale]}
        className={cn(segmentedTrackClassName, 'shrink-0')}
      >
        {languageOptions.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            lang={value}
            aria-label={label}
            aria-pressed={value === locale}
            onClick={() => switchLanguage(value)}
            className={cn(
              segmentClassName(value === locale),
              'w-11 text-[14px] font-semibold uppercase',
            )}
          >
            {value}
          </button>
        ))}
      </div>

      <form role="search" onSubmit={onSubmit} className="min-w-0 flex-1">
        <AppSearchBar
          onPage
          placeholder={searchButtonText[locale]}
          value={searchInput}
          onChange={(event) => setSearchInput(event.target.value)}
          onClear={() => setSearchInput('')}
        />
      </form>
    </div>
  );
};
