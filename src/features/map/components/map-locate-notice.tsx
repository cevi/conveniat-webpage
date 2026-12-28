'use client';

import type { LocateState } from '@/features/map/hooks/use-locate-control';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { LocateOff, MapPin, X } from 'lucide-react';
import type React from 'react';

const deniedTitle: StaticTranslationString = {
  de: 'Dein Standort ist blockiert',
  en: 'Location access is blocked',
  fr: 'Ta position est bloquée',
};

// names no menu: the way there differs between iOS, Android and the browsers
const deniedHint: StaticTranslationString = {
  de: 'Standortzugriff in den Geräteeinstellungen erlauben.',
  en: 'Allow location access in your device settings.',
  fr: 'Autorise l’accès à la position dans les réglages de ton appareil.',
};

const unavailableTitle: StaticTranslationString = {
  de: 'Dein Standort ist gerade nicht verfügbar',
  en: 'Your location is not available right now',
  fr: 'Ta position n’est pas disponible pour le moment',
};

const farFromCampTitle: StaticTranslationString = {
  de: 'Du bist {{km}} km vom Lagerplatz entfernt',
  en: 'You are {{km}} km from the campsite',
  fr: 'Tu es à {{km}} km du terrain de camp',
};

const dismissLabel: StaticTranslationString = {
  de: 'Hinweis schliessen',
  en: 'Dismiss notice',
  fr: 'Fermer le message',
};

/**
 * What came of looking for the user's position, when the map does not simply show it: a refusal or
 * a missing fix in red, a position far from the Lagerplatz as a neutral remark.
 */
export const MapLocateNotice: React.FC<{
  state: LocateState;
  distanceKm: number | undefined;
  onDismiss: () => void;
}> = ({ state, distanceKm, onDismiss }) => {
  const locale = useCurrentLocale(i18nConfig) as Locale;

  let title: string | undefined;
  if (state === 'denied') title = deniedTitle[locale];
  if (state === 'unavailable') title = unavailableTitle[locale];
  if (state === 'far' && distanceKm !== undefined) {
    title = farFromCampTitle[locale].replace('{{km}}', String(Math.round(distanceKm)));
  }
  if (title === undefined) return <></>;

  const isError = state !== 'far';
  const Icon = isError ? LocateOff : MapPin;

  return (
    <div
      className={cn(
        'mt-2 flex items-center gap-2.5 rounded-[14px] border py-1.5 pl-3.5 text-[13px] shadow-[0_2px_10px_rgba(0,0,0,0.15)]',
        isError
          ? 'bg-danger-soft border-danger-line text-danger-text'
          : 'bg-quiet border-line text-green-900',
      )}
    >
      <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{title}</p>
        {state === 'denied' && <p>{deniedHint[locale]}</p>}
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={dismissLabel[locale]}
        className={cn(
          'flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full',
          isError ? 'focus-visible:focus-surface-danger' : 'focus-visible:focus-surface',
        )}
      >
        <X className="h-[18px] w-[18px]" aria-hidden="true" />
      </button>
    </div>
  );
};
