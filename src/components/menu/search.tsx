'use client';

import { localizedPagePath } from '@/features/payload-cms/utils/metadata-helper';
import type { Locale, StaticTranslationString } from '@/types/types';
import { useClose } from '@headlessui/react';
import { Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import type React from 'react';

export const searchButtonText: StaticTranslationString = {
  de: 'Suchen',
  en: 'Search',
  fr: 'Chercher',
};

/** Opens the search page with the results for a text, and closes the menu around the field. */
export const useMenuSearch = (
  locale: Locale,
  actionURL: string,
): ((searchInput: string) => void) => {
  const router = useRouter();
  const close = useClose();

  return (searchInput) => {
    if (searchInput === '') return;
    router.push(`${localizedPagePath(locale, actionURL.replace(/^\//, ''))}?q=${searchInput}`);
    router.refresh();
    close(); // close nav
  };
};

export const SearchComponent: React.FC<{ locale: Locale; actionURL: string }> = ({
  locale,
  actionURL,
}) => {
  const search = useMenuSearch(locale, actionURL);

  const onSubmit = (event: React.FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const searchData = new FormData(event.currentTarget);
    search(searchData.get('searchInput') as string);
  };

  return (
    <div className="w-full py-6">
      <form
        className="focus-within:ring-conveniat-green mx-2 flex overflow-hidden rounded-lg border border-[#cbd5d1] bg-white shadow-xs focus-within:ring-2"
        id="search-form"
        onSubmit={onSubmit}
      >
        <input
          id="search-input"
          name="searchInput"
          className="h-12 grow px-4 font-['Inter'] text-sm text-[#333] placeholder-[#999] focus:outline-hidden"
          type="text"
          placeholder={searchButtonText[locale]}
        />
        <button
          type="submit"
          className="bg-conveniat-green flex h-12 cursor-pointer items-center justify-center px-4 text-white transition-colors duration-300 hover:bg-[#3b4a3f]"
        >
          <span className="sr-only">{searchButtonText[locale]}</span>
          <Search className="text-lg" aria-hidden="true" />
        </button>
      </form>
    </div>
  );
};
