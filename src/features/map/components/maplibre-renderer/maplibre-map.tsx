// This new component will consume the map from context and run the hooks
import { ceviLogoMarkerElementFactory } from '@/features/map/components/maplibre-renderer/map-renderer';
import { useAnnotationPointMarkers } from '@/features/map/hooks/use-annotation-point-markers';
import { useAnnotationPolygons } from '@/features/map/hooks/use-annotation-polygons';
import { useCeviLogoMarkers } from '@/features/map/hooks/use-cevi-logo-markers';
import { useFlyToAnnotation } from '@/features/map/hooks/use-fly-to-annotation';
import { useHomeMarker } from '@/features/map/hooks/use-home-marker';
import { useMapControls } from '@/features/map/hooks/use-map-controls';
import { useQuartierLabels } from '@/features/map/hooks/use-quartier-labels';
import { useRunningPlaceIds } from '@/features/map/hooks/use-running-place-ids';
import type {
  CampMapAnnotationPoint,
  CampMapAnnotationPolygon,
  CeviLogoMarker,
  MapControlOptions,
} from '@/features/map/types/types';
import type React from 'react';

export const MaplibreMap: React.FC<{
  openAnnotation: CampMapAnnotationPoint | CampMapAnnotationPolygon | undefined;
  setOpenAnnotation: React.Dispatch<
    React.SetStateAction<CampMapAnnotationPoint | CampMapAnnotationPolygon | undefined>
  >;
  campMapAnnotationPoints: CampMapAnnotationPoint[];
  campMapAnnotationPolygons: CampMapAnnotationPolygon[];
  /** the areas of the whole map, also those a search leaves out */
  allAreas: CampMapAnnotationPolygon[];
  /** a search or a filter is on: what it found is drawn at every zoom level */
  isSearching?: boolean;
  /** the Karte, not one of the small maps */
  isCampMap?: boolean;
  ceviLogoMarkers: CeviLogoMarker[];
  mapControlOptions?: MapControlOptions | undefined;
  disableFlyTo?: boolean;
  /** the areas are only the ground behind the markers a filter found */
  dimAreas?: boolean;
}> = ({
  openAnnotation,
  setOpenAnnotation,
  campMapAnnotationPoints,
  campMapAnnotationPolygons,
  allAreas,
  isSearching = false,
  isCampMap = false,
  ceviLogoMarkers,
  mapControlOptions,
  disableFlyTo = false,
  dimAreas = false,
}) => {
  useFlyToAnnotation(openAnnotation, !disableFlyTo);
  useMapControls(mapControlOptions);
  useCeviLogoMarkers(ceviLogoMarkers, ceviLogoMarkerElementFactory);
  const runningPlaceIds = useRunningPlaceIds();
  useAnnotationPointMarkers(campMapAnnotationPoints, openAnnotation, setOpenAnnotation, {
    areas: allAreas,
    runningPlaceIds,
    showAllZoomLevels: isSearching,
  });
  useAnnotationPolygons(campMapAnnotationPolygons, openAnnotation, setOpenAnnotation, {
    // areas shown as the ground were not searched for, so they keep their zoom levels
    showAllZoomLevels: isSearching && !dimAreas,
    dimAreas,
  });
  useQuartierLabels(campMapAnnotationPolygons, dimAreas);
  useHomeMarker(campMapAnnotationPolygons, isCampMap, dimAreas);

  return <></>;
};
