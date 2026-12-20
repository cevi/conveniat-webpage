'use client';

import { languageOptions } from '@/config/language-options';
import type { Locale, StaticTranslationString } from '@/types/types';
import { switchLanguage } from '@/utils/switch-language';
import { Disclosure, DisclosureButton, DisclosurePanel, useClose } from '@headlessui/react';
import { ChevronDown, Languages } from 'lucide-react';
import type React from 'react';

const language: StaticTranslationString = {
  de: 'Sprache',
  en: 'Language',
  fr: 'Langue',
};

/**
 * Simple Drop Down Menu that allows to switch between languages.
 *
 * This is a client component.
 *
 */
export const MainMenuLanguageSwitcher: React.FC<{ locale: Locale }> = ({ locale }) => {
  const close = useClose();

  const handleLanguageChange = (lang: Locale): void => {
    switchLanguage(lang);
    close(); // close nav
  };

  return (
    <div className="w-full space-y-2 py-6">
      <Disclosure as="div" className="-mx-3">
        <DisclosureButton className="group flex w-full cursor-pointer items-center justify-between rounded-lg py-2 pr-3.5 pl-3 text-base/7 font-semibold text-gray-700 hover:bg-gray-50">
          <div className="flex items-center gap-2">
            <Languages aria-hidden="true" className="size-5" />
            {language[locale]}
          </div>
          <ChevronDown aria-hidden="true" className="size-5 flex-none group-data-open:rotate-180" />
        </DisclosureButton>
        <DisclosurePanel className="mt-2 mb-4 space-y-2">
          {languageOptions.map(({ value, label }) => (
            <DisclosureButton
              key={value}
              onClick={() => handleLanguageChange(value)}
              className="block w-full cursor-pointer rounded-lg py-2 pr-3 pl-6 text-left text-sm/7 font-semibold text-gray-500 hover:bg-gray-50"
            >
              {label}
            </DisclosureButton>
          ))}
        </DisclosurePanel>
      </Disclosure>
    </div>
  );
};
