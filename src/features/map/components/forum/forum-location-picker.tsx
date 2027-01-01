'use client';

import { AppFooterController } from '@/components/footer/hide-footer-context';
import { SetHideHeader } from '@/components/header/hide-header-context';
import { forumMapText } from '@/features/map/components/forum/forum-map-texts';
import { useMap } from '@/features/map/components/maplibre-renderer/map-context-provider';
import { useLocateControl } from '@/features/map/hooks/use-locate-control';
import type { CampMapAnnotationPoint, CampMapAnnotationPolygon } from '@/features/map/types/types';
import {
  composerHrefFor,
  findNearestAnnotation,
  type NearbyAnnotation,
} from '@/features/map/utils/nearest-annotation';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import type { Locale } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { cn } from '@/utils/tailwindcss-override';
import { ArrowLeft, CheckCircle2, Crosshair, Loader2, LocateFixed, MapPin } from 'lucide-react';
import type { MapMouseEvent, Map as MaplibreMap } from 'maplibre-gl';
import { useRouter, useSearchParams } from 'next/navigation';
import type React from 'react';
import { useEffect, useState } from 'react';

/** The map's centre, followed as the map moves under the pin. */
const useMapCentre = (map: MaplibreMap | undefined): [number, number] | undefined => {
  const [centre, setCentre] = useState<[number, number] | undefined>();
  useEffect(() => {
    if (map === undefined) return;
    const update = (): void => {
      const { lng, lat } = map.getCenter();
      setCentre([lng, lat]);
    };
    update();
    map.on('moveend', update);
    return (): void => {
      map.off('moveend', update);
    };
  }, [map]);
  return centre;
};

/** The height of an element, followed as it changes; the setter goes on the element as `ref`. */
const useElementHeight = (): [
  (element: HTMLDivElement | null) => void,
  number,
  HTMLDivElement | null,
] => {
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const [height, setHeight] = useState(0);
  useEffect(() => {
    if (element === null) return;
    const observer = new ResizeObserver(() => setHeight(element.offsetHeight));
    observer.observe(element);
    return (): void => observer.disconnect();
  }, [element]);
  return [setElement, height, element];
};

/** How close the picker opens, close enough to tell one Toitoi from the next. */
const PICK_ZOOM = 17.5;

/**
 * Starts the picker at the spot the composer already had, if any, and lets a tap anywhere put
 * the pin there: the map glides so that the tapped point lies under the pin. The map's centre
 * is kept above the sheet, so the pin and the centre are the same point.
 */
const usePickerMap = (
  map: MaplibreMap | undefined,
  start: [number, number] | undefined,
  visible: { layer: HTMLDivElement | null; barHeight: number; sheetHeight: number },
): void => {
  const { layer, barHeight, sheetHeight } = visible;
  const startLongitude = start?.[0];
  const startLatitude = start?.[1];
  // The map's canvas lies under the picker's bar and sheet; padding it by what they cover keeps
  // its centre in the middle of what is left, which is where the pin is.
  useEffect(() => {
    if (map === undefined || layer === null) return;
    const canvas = map.getContainer().getBoundingClientRect();
    const area = layer.getBoundingClientRect();
    map.setPadding({
      top: Math.max(0, area.top + barHeight - canvas.top),
      bottom: Math.max(0, canvas.bottom - (area.bottom - sheetHeight)),
      left: 0,
      right: 0,
    });
    return (): void => {
      map.setPadding({ top: 0, left: 0, right: 0, bottom: 0 });
    };
  }, [map, layer, barHeight, sheetHeight]);
  useEffect(() => {
    if (map === undefined || startLongitude === undefined || startLatitude === undefined) return;
    map.jumpTo({
      center: [startLongitude, startLatitude],
      zoom: Math.max(map.getZoom(), PICK_ZOOM),
    });
  }, [map, startLongitude, startLatitude]);
  useEffect(() => {
    if (map === undefined) return;
    const onClick = (event: MapMouseEvent): void => {
      map.easeTo({ center: event.lngLat, duration: 250 });
    };
    map.on('click', onClick);
    return (): void => {
      map.off('click', onClick);
    };
  }, [map]);
};

/** The spot the composer handed over, `lng` and `lat` in the address. */
const startOf = (parameters: URLSearchParams): [number, number] | undefined => {
  const longitude = Number(parameters.get('lng'));
  const latitude = Number(parameters.get('lat'));
  if (parameters.get('lng') === null || !Number.isFinite(longitude) || !Number.isFinite(latitude)) {
    return undefined;
  }
  return [longitude, latitude];
};

/**
 * Picks the spot of a post. The pin stays in the middle and the map moves under it, which one
 * thumb can do precisely. The position of the phone only centres the map, through the locate
 * button; it is never taken on its own, because a child's position is not what a report is
 * about. A map entry near the pin is offered by name.
 */
export const ForumLocationPicker: React.FC<{
  annotationPoints: readonly CampMapAnnotationPoint[];
  annotationPolygons: readonly CampMapAnnotationPolygon[];
  topicId: string | null;
}> = ({ annotationPoints, annotationPolygons, topicId }) => {
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const router = useRouter();
  const parameters = useSearchParams();
  const map = useMap();
  const [measureSheet, sheetHeight] = useElementHeight();
  const [measureBar, barHeight] = useElementHeight();
  const [measureLayer, layerHeight, layer] = useElementHeight();
  usePickerMap(map, startOf(parameters), { layer, barHeight, sheetHeight });
  // the middle of what the bar and the sheet leave of the screen
  const pinTop = barHeight + (layerHeight - barHeight - sheetHeight) / 2;
  const { locate, state: locateState } = useLocateControl();
  const centre = useMapCentre(map);
  const nearby: NearbyAnnotation | undefined =
    centre === undefined
      ? undefined
      : findNearestAnnotation(centre, annotationPoints, annotationPolygons);
  const [useEntry, setUseEntry] = useState(true);
  const withEntry = useEntry && nearby !== undefined;

  return (
    // Over the whole app shell, like an open chat: picking is a task of its own, with its own
    // bar to go back, and its sheet with the button that ends it never sits under the tab bar.
    <div
      ref={measureLayer}
      className="pointer-events-none fixed inset-x-0 top-(--app-top-inset) bottom-0 z-[110] xl:left-(--app-content-left)"
    >
      <AppFooterController hideAppFooter />
      <SetHideHeader value />
      <div
        ref={measureBar}
        className="border-line pointer-events-auto flex h-[60px] items-center gap-1 border-b bg-white pr-2 pl-1"
      >
        <button
          type="button"
          onClick={() => router.back()}
          aria-label={forumMapText.cancel[locale]}
          className="focus-visible:focus-surface hover:bg-quiet flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-green-900"
        >
          <ArrowLeft className="h-[22px] w-[22px]" aria-hidden="true" />
        </button>
        <h1 className="font-heading text-heading min-w-0 flex-1 truncate pl-1 text-[17px] font-bold">
          {forumMapText.pickTitle[locale]}
        </h1>
        <button
          type="button"
          onClick={locate}
          aria-label={forumMapText.locate[locale]}
          aria-pressed={locateState === 'active'}
          aria-busy={locateState === 'searching'}
          className={cn(
            'flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full',
            locateState === 'active'
              ? 'bg-conveniat-green focus-visible:focus-surface-filled text-white'
              : 'hover:bg-quiet focus-visible:focus-surface text-green-900',
          )}
        >
          {locateState === 'searching' ? (
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          ) : (
            <LocateFixed className="h-5 w-5" aria-hidden="true" />
          )}
        </button>
      </div>
      {/* the pin over the centre of the map; its tip is the spot */}
      <div
        className="pointer-events-none absolute left-1/2 z-40 -translate-x-1/2 -translate-y-full"
        style={{ top: pinTop }}
      >
        <MapPin
          className="fill-conveniat-green h-11 w-11 text-white drop-shadow-md"
          strokeWidth={1.5}
          aria-hidden="true"
        />
      </div>
      <div
        className="pointer-events-none absolute left-1/2 z-30 h-1.5 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-green-950/30"
        style={{ top: pinTop }}
      />

      <div
        ref={measureSheet}
        className="bg-page pointer-events-auto absolute inset-x-0 bottom-0 z-50 flex flex-col gap-2.5 rounded-t-[20px] px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-[0_-4px_18px_rgba(0,0,0,0.12)]"
      >
        <p className="text-[13px] text-green-700">{forumMapText.pickHint[locale]}</p>
        <ul className="border-line divide-line divide-y overflow-hidden rounded-[14px] border bg-white">
          {nearby !== undefined && (
            <li>
              <button
                type="button"
                aria-pressed={withEntry}
                onClick={() => setUseEntry(true)}
                className="focus-visible:focus-surface hover:bg-quiet flex min-h-14 w-full cursor-pointer items-center gap-3 px-4 py-2 text-left"
              >
                <MapPin className="text-conveniat-green h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold text-green-900">
                    {nearby.title}
                  </span>
                  <span className="text-[12px] text-green-700">
                    {forumMapText.entryDistance[locale].replace(
                      '{m}',
                      String(nearby.distanceMetres),
                    )}
                  </span>
                </span>
                {withEntry && (
                  <CheckCircle2 className="text-conveniat-green h-5 w-5" aria-hidden="true" />
                )}
              </button>
            </li>
          )}
          <li>
            <button
              type="button"
              aria-pressed={!withEntry}
              onClick={() => setUseEntry(false)}
              className="focus-visible:focus-surface hover:bg-quiet flex min-h-14 w-full cursor-pointer items-center gap-3 px-4 py-2 text-left"
            >
              <Crosshair className="text-conveniat-green h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold text-green-900">
                  {forumMapText.exactlyHere[locale]}
                </span>
                <span className="text-[12px] text-green-700">
                  {forumMapText.withoutEntry[locale]}
                </span>
              </span>
              {!withEntry && (
                <CheckCircle2 className="text-conveniat-green h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </li>
        </ul>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => router.back()}
            className="bg-quiet hover:bg-chip focus-visible:focus-surface h-11 flex-1 cursor-pointer rounded-xl text-[15px] font-semibold text-green-900"
          >
            {forumMapText.cancel[locale]}
          </button>
          <button
            type="button"
            disabled={centre === undefined}
            onClick={() => {
              if (centre === undefined) return;
              router.replace(
                composerHrefFor(centre, withEntry ? nearby : undefined, topicId, {
                  report: parameters.get('report') === '1',
                  private: parameters.get('private') === '1',
                  picked: true,
                }),
              );
            }}
            className={cn(
              'bg-conveniat-green focus-visible:focus-surface-filled h-11 flex-[2] cursor-pointer rounded-xl text-[15px] font-semibold text-white hover:bg-green-700 disabled:opacity-50',
            )}
          >
            {forumMapText.useLocation[locale]}
          </button>
        </div>
      </div>
    </div>
  );
};
