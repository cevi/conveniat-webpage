'use client';

import { AppSearchBar } from '@/components/ui/app-search-bar';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { fieldInputClassName, formFieldClassName } from '@/components/ui/field';
import { ListRow } from '@/components/ui/list-row';
import { SectionLabel } from '@/components/ui/section-label';
import type { Locale, StaticTranslationString } from '@/types/types';
import { COUNTRY_DIAL_CODES } from '@/utils/country-dial-codes';
import type { PhoneNumberParts } from '@/utils/international-phone-number';
import {
  DEFAULT_DIAL_CODE,
  splitInternationalPhoneNumber,
} from '@/utils/international-phone-number';
import { cn } from '@/utils/tailwindcss-override';
import { Check, ChevronDown } from 'lucide-react';
import type React from 'react';
import { useMemo, useRef, useState } from 'react';

const dialCodeText: StaticTranslationString = {
  de: 'Vorwahl',
  en: 'Country code',
  fr: 'Indicatif',
};

const searchText: StaticTranslationString = {
  de: 'Land oder Vorwahl suchen',
  en: 'Search country or code',
  fr: 'Chercher un pays ou un indicatif',
};

const nearbyText: StaticTranslationString = {
  de: 'Schweiz und Nachbarn',
  en: 'Switzerland and neighbours',
  fr: 'Suisse et pays voisins',
};

const allText: StaticTranslationString = {
  de: 'Alle Länder',
  en: 'All countries',
  fr: 'Tous les pays',
};

const nothingFoundText: StaticTranslationString = {
  de: 'Kein Land gefunden.',
  en: 'No country found.',
  fr: 'Aucun pays trouvé.',
};

const numberText: StaticTranslationString = { de: 'Nummer', en: 'Number', fr: 'Numéro' };

const NEARBY_COUNTRIES = ['CH', 'DE', 'FR', 'IT', 'AT', 'LI'];

interface Country {
  iso: string;
  name: string;
  dialCode: string;
}

const countriesIn = (locale: Locale): Country[] => {
  const names = new Intl.DisplayNames([locale], { type: 'region' });
  return Object.entries(COUNTRY_DIAL_CODES)
    .map(([iso, dialCode]) => ({ iso, dialCode, name: names.of(iso) ?? iso }))
    .toSorted((a, b) => a.name.localeCompare(b.name, locale));
};

/** For a search that finds "Österreich" with "oster". */
const toSearchable = (text: string): string =>
  text
    .normalize('NFD')
    .replaceAll(/\p{Diacritic}/gu, '')
    .toLowerCase();

const matches = (country: Country, search: string): boolean => {
  const digits = search.replace(/^(?:\+|00)/, '');
  return /^\d+$/.test(digits)
    ? country.dialCode.startsWith(digits)
    : toSearchable(country.name).includes(toSearchable(search));
};

const CountryRows: React.FC<{
  countries: Country[];
  chosen: string;
  onChoose: (dialCode: string) => void;
}> = ({ countries, chosen, onChoose }) => (
  <ul className="divide-line -mx-5 divide-y">
    {countries.map(({ iso, name, dialCode }) => (
      <li key={iso}>
        <ListRow
          className="min-h-12 px-5 text-[15px] text-green-900"
          aria-pressed={dialCode === chosen}
          onClick={() => onChoose(dialCode)}
        >
          <span className="min-w-0 flex-1">{name}</span>
          {dialCode === chosen && (
            <Check className="text-conveniat-green h-5 w-5 shrink-0" aria-hidden="true" />
          )}
          <span className="shrink-0 text-green-700 tabular-nums">+{dialCode}</span>
        </ListRow>
      </li>
    ))}
  </ul>
);

const CountryList: React.FC<{
  locale: Locale;
  chosen: string;
  onChoose: (dialCode: string) => void;
}> = ({ locale, chosen, onChoose }) => {
  const [search, setSearch] = useState('');
  const countries = useMemo(() => countriesIn(locale), [locale]);
  const wanted = search.trim();
  const found = wanted === '' ? countries : countries.filter((c) => matches(c, wanted));
  const nearby = NEARBY_COUNTRIES.flatMap((iso) => countries.filter((c) => c.iso === iso));

  return (
    <>
      <div className="sticky top-0 z-10 bg-white pt-0.5 pb-3">
        <AppSearchBar
          placeholder={searchText[locale]}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onClear={() => setSearch('')}
        />
      </div>
      {wanted === '' && (
        <>
          <SectionLabel as="h3" className="mt-1 mb-1">
            {nearbyText[locale]}
          </SectionLabel>
          <CountryRows countries={nearby} chosen={chosen} onChoose={onChoose} />
          <SectionLabel as="h3" className="mt-5 mb-1">
            {allText[locale]}
          </SectionLabel>
        </>
      )}
      <CountryRows countries={found} chosen={chosen} onChoose={onChoose} />
      {found.length === 0 && (
        <p role="status" className="text-[15px] text-green-700">
          {nothingFoundText[locale]}
        </p>
      )}
    </>
  );
};

/**
 * A field for a phone number from any country: the calling code to choose in front, the number
 * behind it. A number that is typed, pasted or filled in with its calling code sets the code too.
 */
export const PhoneNumberField: React.FC<{
  /** the id of the number input, for a visible label */
  id?: string;
  locale: Locale;
  /** what the number is for, read out with the field */
  label: string;
  value: PhoneNumberParts;
  onChange: (value: PhoneNumberParts) => void;
  isInvalid?: boolean;
  /** the element that says what is wrong */
  errorId?: string | undefined;
  className?: string;
}> = ({ id, locale, label, value, onChange, isInvalid = false, errorId, className }) => {
  const [isChoosing, setIsChoosing] = useState(false);
  const frameReference = useRef<HTMLDivElement>(null);

  return (
    <div ref={frameReference} className={cn(formFieldClassName, className)}>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`${dialCodeText[locale]} +${value.dialCode}`}
        onClick={() => setIsChoosing(true)}
        className="hover:bg-quiet border-line flex min-h-[42px] min-w-[44px] shrink-0 cursor-pointer items-center gap-1 rounded-l-[11px] border-r pr-2 pl-3 text-[15px] text-green-900 tabular-nums outline-hidden transition-colors"
      >
        +{value.dialCode}
        <ChevronDown className="h-4 w-4 text-green-500" aria-hidden="true" />
      </button>
      <input
        id={id}
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        className={fieldInputClassName}
        aria-label={label}
        aria-invalid={isInvalid}
        aria-describedby={errorId}
        placeholder={value.dialCode === DEFAULT_DIAL_CODE ? '79 123 45 67' : numberText[locale]}
        maxLength={40}
        value={value.national}
        onChange={(event) => {
          const typed = event.target.value;
          onChange(
            splitInternationalPhoneNumber(typed) ?? { dialCode: value.dialCode, national: typed },
          );
        }}
      />
      <BottomSheet
        open={isChoosing}
        onOpenChange={setIsChoosing}
        title={dialCodeText[locale]}
        anchor={frameReference}
        fullHeight
      >
        <CountryList
          locale={locale}
          chosen={value.dialCode}
          onChoose={(dialCode) => {
            onChange({ ...value, dialCode });
            setIsChoosing(false);
          }}
        />
      </BottomSheet>
    </div>
  );
};
