import { QuartierDot } from '@/components/quartier/quartier-badge';
import { Button } from '@/components/ui/buttons/button';
import { ShareLinkButton } from '@/components/ui/buttons/share-link-button';
import { SHEET_PEEK_ATTRIBUTE } from '@/components/ui/peek-sheet';
import { environmentVariables } from '@/config/environment-variables';
import { OpeningStatus } from '@/features/map/components/map-annotations/opening-status';
import { RunningBlockTeaser } from '@/features/map/components/map-annotations/running-block-teaser';
import { useShowWay } from '@/features/map/hooks/use-show-way';
import type {
  CampMapAnnotationPoint,
  CampMapAnnotationPolygon,
  MapQuartier,
} from '@/features/map/types/types';
import { getAnnotationFocusCoordinates } from '@/features/map/utils/annotation-focus';
import { useStar } from '@/hooks/use-star';
import type { Locale, StaticTranslationString } from '@/types/types';
import { quartierRufnameOf, shortQuartierName } from '@/utils/quartier-names';
import { cn } from '@/utils/tailwindcss-override';
import { Loader2, Navigation, Star } from 'lucide-react';
import type React from 'react';
import { useMemo } from 'react';

const labels = {
  showWay: { de: 'Weg anzeigen', en: 'Show route', fr: 'Afficher l’itinéraire' },
  placeOnly: {
    de: 'Ohne deinen Standort zeigt die Karte nur den Ort.',
    en: 'Without your location, the map only shows the place.',
    fr: 'Sans ta position, la carte ne montre que le lieu.',
  },
  favourite: { de: 'Favorit', en: 'Favourite', fr: 'Favori' },
} satisfies Record<string, StaticTranslationString>;

/** a labelled action under the name of the place: small enough for three beside each other */
const pillClassName =
  'h-11 shrink-0 gap-[5px] rounded-full pr-[11px] pl-[9px] text-[13.5px] font-semibold [&_svg]:size-[18px]';
const outlinedPillClassName =
  'focus-visible:focus-surface-tight border-line text-green-900 hover:border-green-300 hover:bg-white';

/** "Q5 Greif", or the full name of a Quartier without a number. */
const quartierText = (quartier: MapQuartier): string => {
  const short = shortQuartierName(quartier);
  const rufname = quartierRufnameOf(quartier);
  return short === rufname ? short : `${short} ${rufname}`;
};

interface AnnotationDrawerHeaderProperties {
  annotation: CampMapAnnotationPoint | CampMapAnnotationPolygon;
  locale: Locale;
  campCenter: [number, number] | undefined;
  /** makes room on the map before it shows the way */
  onShowWay: () => void;
}

/**
 * What the sheet shows of a place at its peek, under the name: its Quartier and whether it is
 * open, the block that runs there now, and what can be done with the place, each action named in
 * words.
 */
export const AnnotationDrawerHeader: React.FC<AnnotationDrawerHeaderProperties> = ({
  annotation,
  locale,
  campCenter,
  onShowWay,
}) => {
  const { isStarred, toggleStar } = useStar();
  const starred = isStarred(annotation.id);
  const position = useMemo(() => getAnnotationFocusCoordinates(annotation), [annotation]);
  const { showWay, state } = useShowWay(position, campCenter);
  const WayIcon = state === 'searching' ? Loader2 : Navigation;
  const { quartier } = annotation;
  // read defensively: a phone can restore a map from before the Quartier was an object
  const hasQuartier = typeof quartier?.name === 'string' && quartier.name !== '';

  return (
    <div {...{ [SHEET_PEEK_ATTRIBUTE]: '' }} className="pb-4">
      <div className="flex flex-wrap items-center gap-x-1.5 text-[13.5px] text-green-700">
        {hasQuartier && (
          <>
            <QuartierDot quartier={quartier} />
            {quartierText(quartier)}
          </>
        )}
        <OpeningStatus
          openingHours={annotation.openingHours}
          locale={locale}
          withSeparator={hasQuartier}
        />
      </div>

      <RunningBlockTeaser placeId={annotation.id} locale={locale} />

      <div className="mt-3 flex flex-wrap gap-[5px]">
        <Button
          variant="primary"
          aria-busy={state === 'searching'}
          onClick={() => {
            onShowWay();
            showWay();
          }}
          className={pillClassName}
        >
          <WayIcon
            className={cn(state === 'searching' && 'motion-safe:animate-spin')}
            aria-hidden="true"
          />
          {labels.showWay[locale]}
        </Button>
        <Button
          variant="outlined"
          aria-pressed={starred}
          onClick={() => toggleStar(annotation.id)}
          className={cn(
            pillClassName,
            outlinedPillClassName,
            starred && 'border-amber-700 bg-amber-50 text-amber-700 hover:bg-amber-50',
          )}
        >
          <Star className={cn(starred && 'fill-amber-700')} aria-hidden="true" />
          {labels.favourite[locale]}
        </Button>
        <ShareLinkButton
          url={`${environmentVariables.NEXT_PUBLIC_APP_HOST_URL}/app/map?locationId=${annotation.id}`}
          title={annotation.title}
          locale={locale}
          withLabel
          className={cn(pillClassName, outlinedPillClassName, 'border bg-white')}
        />
      </div>
      <p
        role="status"
        className={cn('mt-2 text-[13px] text-green-700', state !== 'unavailable' && 'sr-only')}
      >
        {state === 'unavailable' && labels.placeOnly[locale]}
      </p>
    </div>
  );
};
