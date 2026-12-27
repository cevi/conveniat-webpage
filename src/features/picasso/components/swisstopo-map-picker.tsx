'use client';

import {
  SWISSTOPO_TILE_URLS,
  ULRICHEN_CENTER,
  ULRICHEN_MAX_BOUNDS,
  type SwisstopoLayerKey,
} from '@/features/picasso/constants';
import type { LocationCoordinates, PicassoBlock } from '@/features/picasso/types';
import { formatLv95, getSwisstopoMapUrl } from '@/features/picasso/utils/time-and-stats';
import { configureMapLibreWorker } from '@/lib/maplibre-worker';
import { ExternalLink, Layers, MapPin, RotateCcw, Trash2 } from 'lucide-react';
import type { StyleSpecification } from 'maplibre-gl';
import { Map as MapLibreMap, Marker, NavigationControl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type React from 'react';
import { useEffect, useRef, useState } from 'react';

interface SwisstopoMapPickerProperties {
  value: LocationCoordinates | undefined;
  onChange: (coordinates?: LocationCoordinates) => void;
  otherBlocks?: PicassoBlock[];
  activeColor?: string;
}

const buildRasterStyle = (layer: SwisstopoLayerKey): StyleSpecification => ({
  version: 8,
  sources: {
    swisstopo: {
      type: 'raster',
      tiles: [SWISSTOPO_TILE_URLS[layer]],
      tileSize: 256,
      attribution: '© swisstopo',
      maxzoom: 19,
    },
  },
  layers: [
    {
      id: 'swisstopo-layer',
      type: 'raster',
      source: 'swisstopo',
    },
  ],
});

const createPinElement = (color: string, isPrimary: boolean, title?: string): HTMLDivElement => {
  const element = document.createElement('div');
  element.style.width = isPrimary ? '22px' : '14px';
  element.style.height = isPrimary ? '22px' : '14px';
  element.style.borderRadius = '9999px';
  element.style.backgroundColor = color;
  element.style.border = isPrimary ? '3px solid #ffffff' : '2px solid #ffffff';
  element.style.boxShadow = isPrimary
    ? '0 3px 10px rgba(0, 0, 0, 0.4)'
    : '0 1px 4px rgba(0, 0, 0, 0.35)';
  element.style.cursor = isPrimary ? 'grab' : 'pointer';
  if (title) element.title = title;
  return element;
};

export const SwisstopoMapPicker: React.FC<SwisstopoMapPickerProperties> = ({
  value,
  onChange,
  otherBlocks = [],
  activeColor = '#c41333',
}) => {
  const containerReference = useRef<HTMLDivElement | null>(null);
  const mapReference = useRef<MapLibreMap | null>(null);
  const markerReference = useRef<Marker | null>(null);
  const onChangeReference = useRef(onChange);
  const [layer, setLayer] = useState<SwisstopoLayerKey>('pixelkarte');
  const [mapError, setMapError] = useState(false);

  useEffect(() => {
    onChangeReference.current = onChange;
  }, [onChange]);

  useEffect(() => {
    const container = containerReference.current;
    if (!container) return;

    let mapInstance: MapLibreMap;
    try {
      configureMapLibreWorker();
      const initialCenter: [number, number] = value
        ? [value.longitude, value.latitude]
        : [ULRICHEN_CENTER.longitude, ULRICHEN_CENTER.latitude];

      mapInstance = new MapLibreMap({
        container,
        style: buildRasterStyle('pixelkarte'),
        center: initialCenter,
        zoom: value ? 15.5 : 14.5,
        minZoom: 12,
        maxZoom: 18.5,
        maxBounds: ULRICHEN_MAX_BOUNDS,
      });
    } catch {
      queueMicrotask(() => {
        setMapError(true);
      });
      return;
    }

    mapInstance.addControl(new NavigationControl({ showCompass: false }), 'top-right');

    mapInstance.on('click', (event) => {
      onChangeReference.current({
        latitude: Number(event.lngLat.lat.toFixed(6)),
        longitude: Number(event.lngLat.lng.toFixed(6)),
      });
    });

    mapReference.current = mapInstance;

    return (): void => {
      markerReference.current?.remove();
      markerReference.current = null;
      mapInstance.remove();
      mapReference.current = null;
    };
    // Initialize map once on mount; value/layer updates are handled by dedicated effects.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch Swisstopo layer (Landeskarte vs Luftbild)
  useEffect(() => {
    const mapInstance = mapReference.current;
    if (!mapInstance) return;
    mapInstance.setStyle(buildRasterStyle(layer));
  }, [layer]);

  // Sync primary draggable marker
  useEffect(() => {
    const mapInstance = mapReference.current;
    if (!mapInstance) return;

    if (!value) {
      markerReference.current?.remove();
      markerReference.current = null;
      return;
    }

    if (markerReference.current) {
      markerReference.current.setLngLat([value.longitude, value.latitude]);
      const element = markerReference.current.getElement();
      element.style.backgroundColor = activeColor;
    } else {
      const marker = new Marker({
        element: createPinElement(activeColor, true, 'Gewählter Standort (ziehbar)'),
        draggable: true,
      })
        .setLngLat([value.longitude, value.latitude])
        .addTo(mapInstance);

      marker.on('dragend', () => {
        const position = marker.getLngLat();
        onChangeReference.current({
          latitude: Number(position.lat.toFixed(6)),
          longitude: Number(position.lng.toFixed(6)),
        });
      });

      markerReference.current = marker;
    }
  }, [value, activeColor]);

  // Render subtle context markers for other blocks that already have coordinates
  useEffect(() => {
    const mapInstance = mapReference.current;
    if (!mapInstance) return;

    const contextMarkers: Marker[] = [];
    for (const block of otherBlocks) {
      if (!block.locationCoordinates) continue;
      const pin = createPinElement(
        block.color,
        false,
        `${block.title} (${block.startTime}–${block.endTime})`,
      );
      pin.style.opacity = '0.7';
      const marker = new Marker({ element: pin })
        .setLngLat([block.locationCoordinates.longitude, block.locationCoordinates.latitude])
        .addTo(mapInstance);
      contextMarkers.push(marker);
    }

    return (): void => {
      for (const marker of contextMarkers) {
        marker.remove();
      }
    };
  }, [otherBlocks]);

  const handleRecenter = (): void => {
    mapReference.current?.flyTo({
      center: [ULRICHEN_CENTER.longitude, ULRICHEN_CENTER.latitude],
      zoom: 14.5,
      duration: 450,
    });
  };

  if (mapError) {
    return (
      <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-xs text-gray-700">
        Interaktive Karte konnte in diesem Browser nicht initialisiert werden (WebGL nicht
        verfügbar).
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 bg-gray-50 px-3 py-2 text-xs">
        <div className="flex items-center gap-1.5 font-medium text-gray-800">
          <MapPin className="text-cevi-red h-3.5 w-3.5" />
          <span>Klicke auf die Karte (Ulrichen / Obergoms), um den Standort zu setzen</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              setLayer((current) => (current === 'pixelkarte' ? 'luftbild' : 'pixelkarte'))
            }
            className="inline-flex items-center gap-1 rounded border border-gray-300 bg-white px-2 py-1 text-xs font-medium text-gray-700 hover:bg-gray-100"
          >
            <Layers className="h-3.5 w-3.5" />
            {layer === 'pixelkarte' ? 'Luftbild' : 'Landeskarte'}
          </button>
          <button
            type="button"
            onClick={handleRecenter}
            className="inline-flex items-center gap-1 rounded border border-gray-300 bg-white px-2 py-1 text-xs font-medium text-gray-700 hover:bg-gray-100"
            title="Auf Ulrichen zentrieren"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Zentrieren
          </button>
          {value ? (
            <button
              type="button"
              onClick={() => onChange()}
              className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-100"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Punkt entfernen
            </button>
          ) : null}
        </div>
      </div>

      <div ref={containerReference} className="h-[260px] w-full" />

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-200 bg-gray-50 px-3 py-1.5 text-xs text-gray-600">
        {value ? (
          <>
            <span>
              <strong>LV95:</strong> {formatLv95(value)} &nbsp;|&nbsp;{' '}
              <span className="text-gray-500">
                {value.latitude.toFixed(5)}, {value.longitude.toFixed(5)}
              </span>
            </span>
            <a
              href={getSwisstopoMapUrl(value)}
              target="_blank"
              rel="noreferrer"
              className="text-cevi-blue inline-flex items-center gap-1 font-medium hover:underline"
            >
              Auf map.geo.admin.ch öffnen
              <ExternalLink className="h-3 w-3" />
            </a>
          </>
        ) : (
          <span>Noch kein Kartenpunkt gesetzt – Klick in die Karte platziert den Pin.</span>
        )}
      </div>
    </div>
  );
};
