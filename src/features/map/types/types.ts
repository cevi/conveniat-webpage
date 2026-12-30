export type {
  CampMapAnnotationPoint,
  CampMapAnnotationPolygon,
  MapQuartier,
  PlaceProblem,
} from '@/types/camp-map';

/**
 * Interface for the initial map pose.
 * This is used to define the initial center, zoom level and rotation of the map.
 */
export interface InitialMapPose {
  initialMapCenter: [number, number];
  zoom: number;
  /** Rotation in degrees clockwise from north. North up when omitted. */
  bearing?: number;
}

/**
 * Interface for a Cevi Logo Marker.
 */
export interface CeviLogoMarker {
  geometry: {
    coordinates: [number, number];
  };
  title: string;
}

export interface MapControlOptions {
  showSearch?: boolean;
  showNavigation?: boolean;
  showGeolocate?: boolean;
  showScale?: boolean;
  /** where a tap on the compass turns a map that already points north, in degrees */
  homeBearing?: number;
}
