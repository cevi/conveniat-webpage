import { QuartierDot } from '@/components/quartier/quartier-badge';
import { quartierHouseOf } from '@/components/quartier/quartier-houses';
import { ListRow } from '@/components/ui/list-row';
import type { CampMapAnnotationPolygon } from '@/features/map/types/types';
import type { MapPlace } from '@/features/map/utils/map-filters';
import { descriptionTextOf, placeNameOf } from '@/features/map/utils/map-filters';
import { HighlightedText } from '@/features/payload-cms/components/search/highlighted-text';
import { buildSnippet } from '@/features/payload-cms/search/search-text';
import { getAnnotationIcon } from '@/lib/camp-map/annotation-icons';
import { pinOf } from '@/lib/camp-map/pin-tiers';
import type { Locale, StaticTranslationString } from '@/types/types';
import { fitToVisualViewport } from '@/utils/fit-to-visual-viewport';
import { Map as MapIcon } from 'lucide-react';
import type React from 'react';
import { createElement } from 'react';

const listLabel: StaticTranslationString = {
  de: 'Gefundene Orte',
  en: 'Places found',
  fr: 'Lieux trouvés',
};

const showAllLabel: StaticTranslationString = {
  de: 'Alle {{count}} auf der Karte zeigen',
  en: 'Show all {{count}} on the map',
  fr: 'Afficher les {{count}} sur la carte',
};

/** One letter can find the whole camp. The rest is on the map, behind the first row. */
const MAX_ROWS = 20;
/** How much of a description stands around the word that was found, so one line shows it. */
const SNIPPET_RADIUS = 20;

/** The place as its pin on the map looks, or the house of its Quartier. */
const PlaceDot: React.FC<{ place: MapPlace; areas: readonly CampMapAnnotationPolygon[] }> = ({
  place,
  areas,
}) => {
  if (place.quartier && quartierHouseOf(place.quartier) !== undefined) {
    return <QuartierDot quartier={place.quartier} size="md" />;
  }
  return (
    <span
      aria-hidden="true"
      className="flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-full text-white"
      style={{
        backgroundColor: 'isInteractive' in place ? place.color : pinOf(place, areas).color,
      }}
    >
      {createElement(getAnnotationIcon(place.icon), { size: 18 })}
    </span>
  );
};

/**
 * What the search finds, in a list that grows under the chips while the map behind it stays where
 * it is. Above the keyboard, and never longer than the room it leaves.
 */
export const MapSearchList: React.FC<{
  places: readonly MapPlace[];
  term: string;
  /** the areas of the whole map, to tell a Quartierplatz */
  areas: readonly CampMapAnnotationPolygon[];
  locale: Locale;
  onChoose: (place: MapPlace) => void;
  onShowAll: () => void;
}> = ({ places, term, areas, locale, onChoose, onShowAll }) => {
  const words = [term.toLowerCase()];
  return (
    <ul
      ref={fitToVisualViewport}
      aria-label={listLabel[locale]}
      className="divide-line pointer-events-auto absolute inset-x-[16px] top-full max-h-[min(400px,calc(var(--visual-viewport-height,100dvh)-var(--app-logo-overhang,0px)-182px))] max-w-[420px] divide-y overflow-y-auto overscroll-contain rounded-[14px] bg-white shadow-[0_2px_10px_rgba(0,0,0,0.15)] xl:max-h-[min(400px,calc(100dvh-280px))]"
    >
      {places.length > 1 && (
        <li>
          <ListRow
            onClick={onShowAll}
            className="text-conveniat-green min-h-[48px] py-[6px] text-[15px] font-semibold"
          >
            <span className="flex h-[32px] w-[32px] shrink-0 items-center justify-center">
              <MapIcon className="h-[20px] w-[20px]" aria-hidden="true" />
            </span>
            {showAllLabel[locale].replace('{{count}}', String(places.length))}
          </ListRow>
        </li>
      )}
      {places.slice(0, MAX_ROWS).map((place) => {
        const description = descriptionTextOf(place.description);
        return (
          <li key={place.id}>
            <ListRow onClick={() => onChoose(place)} className="min-h-[56px] py-[7px]">
              <PlaceDot place={place} areas={areas} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] leading-[20px] font-semibold text-green-900">
                  <HighlightedText text={placeNameOf(place)} words={words} />
                </span>
                {description !== '' && (
                  <span className="block truncate text-[13px] leading-[18px] text-green-700">
                    <HighlightedText
                      text={buildSnippet(description, words, SNIPPET_RADIUS)}
                      words={words}
                    />
                  </span>
                )}
              </span>
            </ListRow>
          </li>
        );
      })}
    </ul>
  );
};
