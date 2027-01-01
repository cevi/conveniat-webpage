import { useMap } from '@/features/map/components/maplibre-renderer/map-context-provider';
import { getObstruction } from '@/features/map/utils/annotation-focus';
import type { LabelOffset } from '@/features/map/utils/place-labels';
import { placeLabels } from '@/features/map/utils/place-labels';
import { cn } from '@/utils/tailwindcss-override';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { LngLatBounds, Marker } from 'maplibre-gl';
import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface AlertPin {
  id: string;
  latitude: number;
  longitude: number;
  /** Whose alert it is, short. */
  name: string;
  /** What happened. */
  detail: string;
  hasNews: boolean;
  isClosed: boolean;
}

/** Room for the labels between the outermost pins and the edge of the map. */
const FIT_PADDING = { top: 110, bottom: 70, left: 100, right: 100 };

/**
 * Marks what covers the map at rest, the list of the alerts: a sheet over its lower part on a
 * phone, a panel on its left on a desktop. The pins are fitted into what it leaves free.
 */
export const ALERT_LIST_AREA_ATTRIBUTE = 'data-alert-list-area';
const MAX_FIT_ZOOM = 16;
/** Zoomed out further, a map with all pins no longer shows where the selected one is. */
const MIN_FIT_ZOOM = 13.5;
const SELECTED_ZOOM = 15;
/** The strip above a chat on a phone has no room for more than the selected pin. */
const STRIP_MAX_HEIGHT = 200;

const toLngLat = (pin: AlertPin): [number, number] => [pin.longitude, pin.latitude];

const isStrip = (map: MapLibreMap): boolean => map.getContainer().clientHeight < STRIP_MAX_HEIGHT;

/** How much of the map the list covers, from its left and from its bottom. */
const coveredPart = (map: MapLibreMap): { left: number; bottom: number } => {
  const list = document.querySelector(`[${ALERT_LIST_AREA_ATTRIBUTE}]`);
  if (list === null) return { left: 0, bottom: 0 };
  return getObstruction(map.getCanvas().getBoundingClientRect(), list.getBoundingClientRect());
};

const showPins = (map: MapLibreMap, pins: AlertPin[], selected: AlertPin | undefined): void => {
  const bounds = new LngLatBounds();
  for (const pin of pins) bounds.extend(toLngLat(pin));
  const { left, bottom } = coveredPart(map);
  const padding = {
    ...FIT_PADDING,
    left: FIT_PADDING.left + left,
    // MapLibre does not move at all when the padding leaves no room
    bottom: FIT_PADDING.bottom + Math.min(bottom, map.getContainer().clientHeight / 2),
  };
  const camera =
    pins.length > 0 && !isStrip(map)
      ? map.cameraForBounds(bounds, { padding, maxZoom: MAX_FIT_ZOOM })
      : undefined;

  if (selected !== undefined && (camera?.zoom ?? 0) < MIN_FIT_ZOOM) {
    map.jumpTo({ center: toLngLat(selected), zoom: SELECTED_ZOOM });
  } else if (camera !== undefined) {
    map.jumpTo(camera);
  }
};

const Pin: React.FC<{
  map: MapLibreMap;
  pin: AlertPin;
  isSelected: boolean;
  /** Where the label found room; without it, only the dot shows. */
  labelOffset: LabelOffset | undefined;
  registerLabel: (id: string, label: HTMLElement | null) => void;
  onSelect: (id: string) => void;
}> = ({ map, pin, isSelected, labelOffset, registerLabel, onSelect }) => {
  const [element] = useState(() => {
    const container = document.createElement('div');
    // MapLibre names and describes only a marker that does not do so itself
    container.setAttribute('role', 'presentation');
    return container;
  });
  const { id, latitude, longitude } = pin;
  const markerReference = useRef<Marker | undefined>(undefined);

  useEffect(() => {
    const marker = new Marker({ element }).setLngLat([longitude, latitude]).addTo(map);
    markerReference.current = marker;
    return (): void => {
      marker.remove();
    };
  }, [map, element, latitude, longitude]);

  useEffect(() => {
    const container = markerReference.current?.getElement();
    if (container) container.style.zIndex = isSelected ? '2' : '1';
  }, [isSelected]);

  const labelReference = useCallback(
    (label: HTMLElement | null): void => registerLabel(id, label),
    [registerLabel, id],
  );

  return createPortal(
    <button
      type="button"
      onClick={() => onSelect(id)}
      aria-current={isSelected ? 'true' : undefined}
      aria-label={`${pin.name}, ${pin.detail}`}
      title={labelOffset === undefined ? `${pin.name}, ${pin.detail}` : undefined}
      className="relative block size-[16px] cursor-pointer p-0 text-left text-green-900"
    >
      <span
        aria-hidden="true"
        className={cn('bg-danger absolute inset-0 rounded-full border-2 border-white shadow-md', {
          'bg-danger-text': !pin.hasNews && !pin.isClosed,
          'border-green-500 bg-white': pin.isClosed && !isSelected,
          'bg-conveniat-green scale-150': isSelected,
        })}
      />
      <span
        ref={labelReference}
        style={{ left: 7 + (labelOffset?.x ?? 0), top: 7 + (labelOffset?.y ?? 0) }}
        className={cn(
          'border-line absolute rounded-[10px] border bg-white px-[9px] py-[4px] text-[13px] leading-[17px] whitespace-nowrap shadow-md',
          {
            'border-danger': pin.hasNews,
            'border-conveniat-green bg-conveniat-green text-white': isSelected,
            invisible: labelOffset === undefined,
          },
        )}
      >
        <span className="block font-semibold">{pin.name}</span>
        <span className={cn('block', { 'text-green-700': !isSelected })}>{pin.detail}</span>
      </span>
    </button>,
    element,
  );
};

/** The alerts on their map: a dot where each was raised, and a label that says whose and what. */
export const AlertPins: React.FC<{
  pins: AlertPin[];
  selectedId: string | undefined;
  onSelect: (id: string) => void;
}> = ({ pins, selectedId, onSelect }) => {
  const map = useMap();
  const labels = useRef(new Map<string, HTMLElement>());
  const [offsets, setOffsets] = useState<ReadonlyMap<string, LabelOffset>>(new Map());

  const registerLabel = useCallback((id: string, label: HTMLElement | null): void => {
    if (label === null) labels.current.delete(id);
    else labels.current.set(id, label);
  }, []);

  // what the listeners of the map read; they stay the same while alerts come and go
  const latest = useRef({ pins, selectedId });
  useEffect(() => {
    latest.current = { pins, selectedId };
  });

  const placeAll = useCallback((): void => {
    if (!map) return;
    if (isStrip(map)) {
      setOffsets(new Map());
      return;
    }
    const rank = (pin: AlertPin): number => {
      if (pin.id === latest.current.selectedId) return 0;
      return pin.hasNews ? 1 : 2;
    };
    const { clientWidth: width, clientHeight: height } = map.getContainer();
    const toPlace = latest.current.pins
      .toSorted((a, b) => rank(a) - rank(b))
      .flatMap((pin) => {
        const label = labels.current.get(pin.id);
        if (label === undefined) return [];
        const { x, y } = map.project(toLngLat(pin));
        return [
          { id: pin.id, point: { x, y }, width: label.offsetWidth, height: label.offsetHeight },
        ];
      });
    // the buttons in the corner, and the list over the map
    const { left, bottom } = coveredPart(map);
    setOffsets(
      placeLabels(toPlace, { width, height }, [
        { x: width - 68, y: 0, width: 68, height: 120 },
        { x: 0, y: 0, width: left, height },
        { x: 0, y: height - bottom, width, height: bottom },
      ]),
    );
  }, [map]);

  const showAll = useCallback((): void => {
    if (!map) return;
    const { pins: all, selectedId: id } = latest.current;
    showPins(
      map,
      all,
      all.find((pin) => pin.id === id),
    );
  }, [map]);

  // the map has another size once a chat opens next to it, and on a phone it only shows then
  useEffect(() => {
    if (!map) return;
    map.on('resize', showAll);
    map.on('moveend', placeAll);
    return (): void => {
      map.off('resize', showAll);
      map.off('moveend', placeAll);
    };
  }, [map, showAll, placeAll]);

  // a new alert has to be in the picture, wherever the map was moved to
  const pinnedIds = pins.map((pin) => pin.id).join(' ');
  useEffect(() => showAll(), [showAll, pinnedIds]);

  const selectedPin = pins.find((pin) => pin.id === selectedId);
  const selectedPlace = selectedPin && toLngLat(selectedPin).join(' ');
  useEffect(() => {
    if (!map || selectedPlace === undefined) return;
    const [longitude = 0, latitude = 0] = selectedPlace.split(' ').map(Number);
    if (!map.getBounds().contains([longitude, latitude]) || isStrip(map)) showAll();
  }, [map, selectedPlace, showAll]);

  const labelTexts = pins
    .map((pin) => `${pin.id} ${pin.name} ${pin.detail} ${pin.hasNews}`)
    .join(',');
  useEffect(() => {
    // the labels are measured, so this has to follow the render that changed them
    // eslint-disable-next-line react-hooks/set-state-in-effect
    placeAll();
  }, [placeAll, labelTexts, selectedId]);

  if (!map) return <></>;
  return (
    <>
      {pins.map((pin) => (
        <Pin
          key={pin.id}
          map={map}
          pin={pin}
          isSelected={pin.id === selectedId}
          labelOffset={offsets.get(pin.id)}
          registerLabel={registerLabel}
          onSelect={onSelect}
        />
      ))}
    </>
  );
};
