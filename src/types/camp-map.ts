import type {
  CampMapAnnotation as CampMapAnnotationPayloadDocumentType,
  Image,
} from '@/features/payload-cms/payload-types';

/** The Quartier an area belongs to: "Quartier 7 - Phönix", number 7, Rufname "Phönix". */
export interface MapQuartier {
  name: string;
  number?: number | undefined;
  rufname?: string | undefined;
}

/** A usual problem of a place, to tap instead of describing it. */
export interface PlaceProblem {
  id: string;
  label: string;
  /** the name of its symbol, see `problemIconOf` */
  icon: string;
  /** what it is called in every language: a report keeps the language of whoever wrote it */
  allLabels: string[];
}

export interface CampMapAnnotationPoint {
  id: string;
  title: string;
  description: CampMapAnnotationPayloadDocumentType['description'];
  openingHours: CampMapAnnotationPayloadDocumentType['openingHours'];
  images: Image[];
  geometry: { coordinates: [number, number] };
  icon: CampMapAnnotationPayloadDocumentType['icon'];
  color: string;
  importance: 'high' | 'medium' | 'low';
  enableSupportChat?: boolean;
  /** absent where the editors chose no list, and in an older copy */
  problems?: PlaceProblem[] | undefined;
  hiddenOnDefaultMap?: boolean;
  /** Whether the title is rendered next to the marker once the map is zoomed in. */
  showLabel?: boolean;
  /** the Quartier whose area this is; absent for the other places and in an older copy */
  quartier?: MapQuartier | undefined;
}

export interface CampMapAnnotationPolygon {
  id: string;
  title: string;
  description: CampMapAnnotationPayloadDocumentType['description'];
  openingHours: CampMapAnnotationPayloadDocumentType['openingHours'];
  images: Image[];
  geometry: { coordinates: [number, number][] };
  icon: CampMapAnnotationPayloadDocumentType['icon'];
  color: string;
  isInteractive: boolean;
  importance: 'high' | 'medium' | 'low';
  enableSupportChat?: boolean;
  /** absent where the editors chose no list, and in an older copy */
  problems?: PlaceProblem[] | undefined;
  hiddenOnDefaultMap?: boolean;
  /** the Quartier whose area this is; absent for the other places and in an older copy */
  quartier?: MapQuartier | undefined;
}
