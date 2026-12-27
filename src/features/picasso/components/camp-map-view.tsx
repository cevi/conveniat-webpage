'use client';

import {
  PHASE_META,
  SWISSTOPO_TILE_URLS,
  ULRICHEN_CENTER,
  ULRICHEN_MAX_BOUNDS,
  type SwisstopoLayerKey,
} from '@/features/picasso/constants';
import type {
  CampPhase,
  LocationCoordinates,
  PicassoBlock,
  PicassoPlan,
} from '@/features/picasso/types';
import {
  formatLv95,
  formatShortDate,
  getSwisstopoMapUrl,
} from '@/features/picasso/utils/time-and-stats';
import { configureMapLibreWorker } from '@/lib/maplibre-worker';
import { ExternalLink, Layers, MapPin, Plus, RotateCcw, Users } from 'lucide-react';
import type { StyleSpecification } from 'maplibre-gl';
import { Map as MapLibreMap, Marker, NavigationControl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';

interface CampMapViewProperties {
  plan: PicassoPlan;
  onEditBlock: (block: PicassoBlock) => void;
  onCreateBlockAtCoordinates: (coordinates: LocationCoordinates) => void;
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

export const CampMapView: React.FC<CampMapViewProperties> = ({
  plan,
  onEditBlock,
  onCreateBlockAtCoordinates,
}) => {
  const containerReference = useRef<HTMLDivElement | null>(null);
  const mapReference = useRef<MapLibreMap | null>(null);
  const [layer, setLayer] = useState<SwisstopoLayerKey>('pixelkarte');
  const [phaseFilter, setPhaseFilter] = useState<CampPhase | 'all'>('all');
  const [dayFilter, setDayFilter] = useState<string>('all');
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [clickModeCreate, setClickModeCreate] = useState(false);
  const [mapError, setMapError] = useState(false);

  const clickModeReference = useRef(clickModeCreate);
  const createCallbackReference = useRef(onCreateBlockAtCoordinates);

  useEffect(() => {
    clickModeReference.current = clickModeCreate;
  }, [clickModeCreate]);

  useEffect(() => {
    createCallbackReference.current = onCreateBlockAtCoordinates;
  }, [onCreateBlockAtCoordinates]);

  const dayById = useMemo(() => new Map(plan.days.map((day) => [day.id, day])), [plan.days]);

  const filteredBlocks = useMemo(
    () =>
      plan.blocks.filter((block) => {
        if (!block.locationCoordinates) return false;
        if (phaseFilter !== 'all' && block.phase !== phaseFilter) return false;
        if (dayFilter !== 'all' && block.dayId !== dayFilter) return false;
        return true;
      }),
    [plan.blocks, phaseFilter, dayFilter],
  );

  const unmappedCount = useMemo(
    () => plan.blocks.filter((block) => !block.locationCoordinates).length,
    [plan.blocks],
  );

  const selectedBlock = useMemo(
    () => filteredBlocks.find((block) => block.id === selectedBlockId) ?? null,
    [filteredBlocks, selectedBlockId],
  );

  useEffect(() => {
    const container = containerReference.current;
    if (!container) return;

    let mapInstance: MapLibreMap;
    try {
      configureMapLibreWorker();
      mapInstance = new MapLibreMap({
        container,
        style: buildRasterStyle('pixelkarte'),
        center: [ULRICHEN_CENTER.longitude, ULRICHEN_CENTER.latitude],
        zoom: 14.6,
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
      if (!clickModeReference.current) return;
      createCallbackReference.current({
        latitude: Number(event.lngLat.lat.toFixed(6)),
        longitude: Number(event.lngLat.lng.toFixed(6)),
      });
      setClickModeCreate(false);
    });

    mapReference.current = mapInstance;
    return (): void => {
      mapInstance.remove();
      mapReference.current = null;
    };
  }, []);

  useEffect(() => {
    mapReference.current?.setStyle(buildRasterStyle(layer));
  }, [layer]);

  useEffect(() => {
    const mapInstance = mapReference.current;
    if (!mapInstance) return;

    const markers: Marker[] = [];
    for (const block of filteredBlocks) {
      if (!block.locationCoordinates) continue;
      const isSelected = block.id === selectedBlockId;
      const pin = document.createElement('button');
      pin.type = 'button';
      pin.style.width = isSelected ? '26px' : '18px';
      pin.style.height = isSelected ? '26px' : '18px';
      pin.style.borderRadius = '9999px';
      pin.style.backgroundColor = block.color;
      pin.style.border = isSelected ? '3px solid #171c19' : '2.5px solid #ffffff';
      pin.style.boxShadow = '0 2px 8px rgba(0, 0, 0, 0.4)';
      pin.style.cursor = 'pointer';
      pin.title = `${block.title} (${block.startTime}–${block.endTime})`;
      pin.addEventListener('click', (event) => {
        event.stopPropagation();
        setSelectedBlockId(block.id);
      });

      const marker = new Marker({ element: pin })
        .setLngLat([block.locationCoordinates.longitude, block.locationCoordinates.latitude])
        .addTo(mapInstance);
      markers.push(marker);
    }

    return (): void => {
      for (const marker of markers) {
        marker.remove();
      }
    };
  }, [filteredBlocks, selectedBlockId]);

  const handleFocusBlock = (block: PicassoBlock): void => {
    setSelectedBlockId(block.id);
    if (!block.locationCoordinates) return;
    mapReference.current?.flyTo({
      center: [block.locationCoordinates.longitude, block.locationCoordinates.latitude],
      zoom: 16,
      duration: 450,
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white p-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={phaseFilter}
            onChange={(event) => setPhaseFilter(event.target.value as CampPhase | 'all')}
            className="rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-gray-800"
          >
            <option value="all">Alle Phasen</option>
            <option value="aufbau">Aufbaulager</option>
            <option value="lager">Hauptlager</option>
            <option value="abbau">Abbaulager</option>
          </select>

          <select
            value={dayFilter}
            onChange={(event) => setDayFilter(event.target.value)}
            className="rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-gray-800"
          >
            <option value="all">Alle Tage ({plan.days.length})</option>
            {plan.days.map((day) => (
              <option key={day.id} value={day.id}>
                {day.label} ({formatShortDate(day.date)})
              </option>
            ))}
          </select>

          <span className="rounded-full bg-green-100 px-2.5 py-1 text-xs font-medium text-green-800">
            {filteredBlocks.length} Blöcke auf Karte
          </span>
          {unmappedCount > 0 ? (
            <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs text-gray-600">
              {unmappedCount} ohne Koordinaten
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setClickModeCreate((current) => !current)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition ${
              clickModeCreate
                ? 'border-cevi-red bg-cevi-red text-white'
                : 'border-gray-300 bg-white text-gray-800 hover:bg-gray-50'
            }`}
          >
            <Plus className="h-4 w-4" />
            {clickModeCreate ? 'Jetzt Punkt auf Karte anklicken…' : 'Block auf Karte setzen'}
          </button>

          <button
            type="button"
            onClick={() =>
              setLayer((current) => (current === 'pixelkarte' ? 'luftbild' : 'pixelkarte'))
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-800 hover:bg-gray-50"
          >
            <Layers className="h-4 w-4" />
            {layer === 'pixelkarte' ? 'Luftbild' : 'Landeskarte'}
          </button>

          <button
            type="button"
            onClick={() =>
              mapReference.current?.flyTo({
                center: [ULRICHEN_CENTER.longitude, ULRICHEN_CENTER.latitude],
                zoom: 14.6,
                duration: 450,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-800 hover:bg-gray-50"
          >
            <RotateCcw className="h-4 w-4" />
            Ulrichen
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white lg:col-span-8">
          {mapError ? (
            <div className="p-6 text-sm text-gray-700">
              WebGL-Karte konnte in diesem Browser nicht geladen werden.
            </div>
          ) : (
            <div
              ref={containerReference}
              className={`h-[540px] w-full ${clickModeCreate ? 'cursor-crosshair' : ''}`}
            />
          )}
        </div>

        <div className="flex max-h-[540px] flex-col overflow-hidden rounded-xl border border-gray-200 bg-white lg:col-span-4">
          <div className="border-b border-gray-200 bg-gray-50 px-4 py-3">
            <h3 className="m-0 text-sm font-semibold text-gray-900">
              Verortete Blöcke ({filteredBlocks.length})
            </h3>
          </div>

          {selectedBlock ? (
            <div className="border-b border-gray-200 bg-green-50 p-3 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold text-gray-900">{selectedBlock.title}</div>
                  <div className="mt-0.5 text-gray-600">
                    {dayById.get(selectedBlock.dayId)?.label} · {selectedBlock.startTime}–
                    {selectedBlock.endTime}
                  </div>
                  {selectedBlock.location ? (
                    <div className="mt-0.5 text-gray-700">{selectedBlock.location}</div>
                  ) : null}
                  {selectedBlock.locationCoordinates ? (
                    <div className="mt-1 flex items-center gap-2 text-gray-600">
                      <span>LV95: {formatLv95(selectedBlock.locationCoordinates)}</span>
                      <a
                        href={getSwisstopoMapUrl(selectedBlock.locationCoordinates)}
                        target="_blank"
                        rel="noreferrer"
                        className="text-cevi-blue inline-flex items-center gap-0.5 font-medium hover:underline"
                      >
                        swisstopo <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => onEditBlock(selectedBlock)}
                  className="bg-conveniat-green shrink-0 rounded-md px-2.5 py-1 text-xs font-medium text-white hover:bg-green-700"
                >
                  Bearbeiten
                </button>
              </div>
            </div>
          ) : null}

          <div className="flex-1 divide-y divide-gray-100 overflow-y-auto">
            {filteredBlocks.length === 0 ? (
              <div className="p-4 text-sm text-gray-500">
                Keine verorteten Blöcke für diesen Filter. Klicke auf «Block auf Karte setzen» oder
                bearbeite einen Block, um einen Punkt auf der Karte zu wählen.
              </div>
            ) : (
              filteredBlocks.map((block) => {
                const day = dayById.get(block.dayId);
                const isSelected = block.id === selectedBlockId;
                return (
                  <button
                    key={block.id}
                    type="button"
                    onClick={() => handleFocusBlock(block)}
                    className={`flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left transition hover:bg-gray-50 ${
                      isSelected ? 'bg-green-50' : 'bg-white'
                    }`}
                  >
                    <span
                      className="mt-1 h-3 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: block.color }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-gray-900">
                        {block.title}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-gray-600">
                        <span>
                          {day?.label ?? ''} · {block.startTime}–{block.endTime}
                        </span>
                        <span className="inline-flex items-center gap-0.5">
                          <Users className="h-3 w-3" />
                          {block.requiredStaff}
                        </span>
                        <span
                          className="rounded px-1.5 py-0.5 text-[11px] font-medium"
                          style={{
                            backgroundColor: PHASE_META[block.phase].badgeBg,
                            color: PHASE_META[block.phase].badgeText,
                          }}
                        >
                          {PHASE_META[block.phase].shortLabel}
                        </span>
                      </div>
                      {block.location ? (
                        <div className="mt-0.5 flex items-center gap-1 truncate text-xs text-gray-500">
                          <MapPin className="h-3 w-3 shrink-0" />
                          <span className="truncate">{block.location}</span>
                        </div>
                      ) : null}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
