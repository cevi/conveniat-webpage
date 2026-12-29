import { MapPreviewCard } from '@/components/map/map-preview-card';
import { MapUnavailableFallback } from '@/components/map/map-unavailable-fallback';
import type { ChatMessage } from '@/features/chat/api/types';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import type { StaticTranslationString } from '@/types/types';
import { i18nConfig, type Locale } from '@/types/types';
import { mapPositionHref } from '@/utils/map-position';
import type React from 'react';

const locationText: StaticTranslationString = {
  de: 'Standort',
  fr: 'Emplacement',
  en: 'Location',
};

const openInMapsText: StaticTranslationString = {
  de: 'In Karten-App öffnen',
  en: 'Open in maps app',
  fr: "Ouvrir dans l'application de cartes",
};

/** The coordinate on a map outside the app, for a device that cannot draw the Karte. */
const externalMapUrl = (latitude: number, longitude: number): string =>
  `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=15/${latitude}/${longitude}`;

/**
 * Shown instead of the map when it cannot be rendered (e.g. the browser
 * provides no WebGL context). The raw coordinates stay visible because a location
 * message may carry safety-critical information, for example in an emergency chat.
 *
 * @param latitude
 * @param longitude
 * @constructor
 */
export const LocationFallback: React.FC<{ latitude: number; longitude: number }> = ({
  latitude,
  longitude,
}) => {
  const locale = (useCurrentLocale(i18nConfig) as Locale | undefined) ?? 'de';

  return (
    <MapUnavailableFallback>
      <p className="font-mono text-sm text-gray-800">
        {latitude.toFixed(5)}, {longitude.toFixed(5)}
      </p>
      <a
        className="text-conveniat-green text-sm font-semibold underline"
        href={externalMapUrl(latitude, longitude)}
        target="_blank"
        rel="noopener noreferrer"
      >
        {openInMapsText[locale]}
      </a>
    </MapUnavailableFallback>
  );
};

/**
 * Renders a location message in the chat: a small map with a pin, which opens the Karte
 * at that position, or the coordinates where no map can be drawn.
 *
 * @param message
 * @constructor
 */
export const LocationMessage: React.FC<{ message: ChatMessage }> = ({ message }) => {
  const locale = useCurrentLocale(i18nConfig) as Locale;

  const payload = message.messagePayload as unknown as {
    location?: { latitude: number; longitude: number };
    latitude?: number;
    longitude?: number;
  };
  const location = payload.location ?? payload;

  const latitude = location.latitude;
  const longitude = location.longitude;

  if (latitude === undefined || longitude === undefined) return <></>;

  return (
    <div className="px-1.5">
      <MapPreviewCard
        title={locationText[locale]}
        href={mapPositionHref(latitude, longitude)}
        coordinates={[[longitude, latitude]]}
        locale={locale}
        unavailableFallback={
          <div className="border-line overflow-hidden rounded-[14px] border">
            <LocationFallback latitude={latitude} longitude={longitude} />
          </div>
        }
      />
    </div>
  );
};
