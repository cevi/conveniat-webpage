'use client';
import { AppSearchBar } from '@/components/ui/app-search-bar';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { ListRow } from '@/components/ui/list-row';
import { QueryUnavailable } from '@/components/ui/query-unavailable';
import { SectionLabel } from '@/components/ui/section-label';
import { useMapPlaces } from '@/hooks/use-map-places';
import type { Locale, StaticTranslationString } from '@/types/types';
import { Check } from 'lucide-react';
import type React from 'react';
import { useState } from 'react';

const labels = {
  title: { de: 'Ort wählen', en: 'Choose a place', fr: 'Choisir un lieu' },
  search: { de: 'Ort suchen', en: 'Search places', fr: 'Chercher un lieu' },
  areas: { de: 'Flächen', en: 'Areas', fr: 'Zones' },
  points: { de: 'Orte', en: 'Places', fr: 'Lieux' },
  noMatch: {
    de: 'Auf der Karte gibt es keinen Ort mit diesem Namen.',
    en: 'There is no place with this name on the map.',
    fr: 'Il n’y a pas de lieu de ce nom sur la carte.',
  },
  loadFailed: {
    de: 'Die Orte konnten nicht geladen werden.',
    en: 'The places could not be loaded.',
    fr: 'Les lieux n’ont pas pu être chargés.',
  },
} satisfies Record<string, StaticTranslationString>;

/** Lowercase and without accents, so "fluss" and "Flüsse" find what a thumb meant. */
const normalize = (text: string): string =>
  text
    .normalize('NFD')
    .replaceAll(/\p{Diacritic}/gu, '')
    .toLowerCase();

/**
 * The places of the camp map to hold a block at, an area or a marker, with a search. A tap takes
 * the place and closes the sheet; the block is saved with the rest of the edit.
 */
export const PlacePickerSheet: React.FC<{
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedId: string | undefined;
  onSelect: (placeId: string) => void;
  locale: Locale;
}> = ({ open, onOpenChange, selectedId, onSelect, locale }) => {
  const [search, setSearch] = useState('');
  const placesQuery = useMapPlaces(locale, { enabled: open });
  const { data } = placesQuery;

  const matching = (places: { id: string; title: string }[]): { id: string; title: string }[] =>
    places
      .filter(({ title }) => normalize(title).includes(normalize(search.trim())))
      .toSorted((a, b) => a.title.localeCompare(b.title, locale, { numeric: true }));
  const groups = [
    {
      label: labels.areas,
      // an area nobody can tap on the Karte is ground, like the forest, and no place of a block
      places: matching(
        (data?.campMapAnnotationPolygons ?? []).filter(({ isInteractive }) => isInteractive),
      ),
    },
    { label: labels.points, places: matching(data?.campMapAnnotationPoints ?? []) },
  ].filter(({ places }) => places.length > 0);

  const changeOpen = (isOpen: boolean): void => {
    if (!isOpen) setSearch('');
    onOpenChange(isOpen);
  };

  return (
    <BottomSheet open={open} onOpenChange={changeOpen} title={labels.title[locale]} fullHeight>
      <AppSearchBar
        placeholder={labels.search[locale]}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        onClear={() => setSearch('')}
      />
      <QueryUnavailable
        query={placesQuery}
        errorTitle={labels.loadFailed[locale]}
        locale={locale}
      />
      {placesQuery.isLoading && (
        <div className="mt-4 space-y-2" aria-hidden="true">
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="bg-quiet h-12 animate-pulse rounded-xl" />
          ))}
        </div>
      )}
      {data !== undefined && groups.length === 0 && (
        <p role="status" className="mt-4 text-[15px] text-green-700">
          {labels.noMatch[locale]}
        </p>
      )}
      {groups.map(({ label, places }) => (
        <section key={label.de} className="mt-5">
          <SectionLabel>{label[locale]}</SectionLabel>
          <ul className="divide-line -mx-5 mt-1 divide-y">
            {places.map(({ id, title }) => (
              <li key={id}>
                <ListRow
                  className="min-h-12 px-5"
                  aria-pressed={id === selectedId}
                  onClick={() => {
                    onSelect(id);
                    changeOpen(false);
                  }}
                >
                  <span className="min-w-0 flex-1 text-[15px] text-green-900">{title}</span>
                  {id === selectedId && (
                    <Check
                      className="text-conveniat-green h-5 w-5 shrink-0"
                      strokeWidth={2.5}
                      aria-hidden="true"
                    />
                  )}
                </ListRow>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </BottomSheet>
  );
};
