import { Button } from '@/components/ui/buttons/button';
import type { ShowWayState } from '@/features/map/hooks/use-show-way';
import type { Locale, StaticTranslationString } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { Loader2, Navigation } from 'lucide-react';
import type React from 'react';

const labels = {
  showWay: { de: 'Weg anzeigen', en: 'Show route', fr: 'Afficher l’itinéraire' },
  placeOnly: {
    de: 'Ohne deinen Standort zeigt die Karte nur den Ort.',
    en: 'Without your location, the map only shows the place.',
    fr: 'Sans ta position, la carte ne montre que le lieu.',
  },
} satisfies Record<string, StaticTranslationString>;

/** a labelled action under the name of the place: small enough for three beside each other */
export const pillClassName =
  'h-11 shrink-0 gap-[5px] rounded-full pr-[11px] pl-[9px] text-[13.5px] font-semibold [&_svg]:size-[18px]';

/** Shows the user and the place together on the map, with `useShowWay`. */
export const ShowWayButton: React.FC<{
  state: ShowWayState;
  locale: Locale;
  onClick: () => void;
}> = ({ state, locale, onClick }) => {
  const Icon = state === 'searching' ? Loader2 : Navigation;
  return (
    <Button
      variant="primary"
      aria-busy={state === 'searching'}
      onClick={onClick}
      className={pillClassName}
    >
      <Icon
        className={cn(state === 'searching' && 'motion-safe:animate-spin')}
        aria-hidden="true"
      />
      {labels.showWay[locale]}
    </Button>
  );
};

/** Says below the actions that the map shows the place alone, when the user is not found. */
export const ShowWayStatus: React.FC<{ state: ShowWayState; locale: Locale }> = ({
  state,
  locale,
}) => (
  <p
    role="status"
    className={cn('mt-2 text-[13px] text-green-700', state !== 'unavailable' && 'sr-only')}
  >
    {state === 'unavailable' && labels.placeOnly[locale]}
  </p>
);
