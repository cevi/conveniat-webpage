// This new component will consume the map from context and run the hooks
import { ceviLogoMarkerElementFactory } from '@/features/map/components/maplibre-renderer/map-renderer';
import { useAnnotationPointMarkers } from '@/features/map/hooks/use-annotation-point-markers';
import { useAnnotationPolygons } from '@/features/map/hooks/use-annotation-polygons';
import { useCeviLogoMarkers } from '@/features/map/hooks/use-cevi-logo-markers';
import { useFlyToAnnotation } from '@/features/map/hooks/use-fly-to-annotation';
import { useMapControls } from '@/features/map/hooks/use-map-controls';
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
  ceviLogoMarkers: CeviLogoMarker[];
  mapControlOptions?: MapControlOptions | undefined;
  disableFlyTo?: boolean;
  /** a search or a filter is on: what it found is drawn at every zoom level */
  showLowImportanceAtAllZooms?: boolean;
  /** the areas are only the ground behind the markers a filter found */
  dimAreas?: boolean;
}> = ({
  openAnnotation,
  setOpenAnnotation,
  campMapAnnotationPoints,
  campMapAnnotationPolygons,
  ceviLogoMarkers,
  mapControlOptions,
  disableFlyTo = false,
  showLowImportanceAtAllZooms = false,
  dimAreas = false,
}) => {
  useFlyToAnnotation(openAnnotation, !disableFlyTo);
  useMapControls(mapControlOptions);
  useCeviLogoMarkers(ceviLogoMarkers, ceviLogoMarkerElementFactory);
  useAnnotationPointMarkers(campMapAnnotationPoints, openAnnotation, setOpenAnnotation, {
    showLowImportanceAtAllZooms,
  });
  useAnnotationPolygons(campMapAnnotationPolygons, openAnnotation, setOpenAnnotation, {
    // areas shown as the ground were not searched for, so they keep their zoom levels
    showLowImportanceAtAllZooms: showLowImportanceAtAllZooms && !dimAreas,
    dimAreas,
  });

  return <></>;
};
