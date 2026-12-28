import type { CampMapAnnotationPoint, CampMapAnnotationPolygon } from '@/features/map/types/types';
import type { StaticTranslationString } from '@/types/types';
import { quartierRufnameOf, shortQuartierName } from '@/utils/quartier-names';
import type { LucideIcon } from 'lucide-react';
import { BriefcaseMedical, GlassWater, Info, Recycle, Star, Toilet, Utensils } from 'lucide-react';

type MapAnnotation = CampMapAnnotationPoint | CampMapAnnotationPolygon;

export type MapFilterId =
  'wc' | 'water' | 'food' | 'recycling' | 'firstAid' | 'info' | 'favourites';

export interface MapFilter {
  id: MapFilterId;
  label: StaticTranslationString;
  /** the icon on the chip */
  Icon: LucideIcon;
  /** the icon an editor gave the markers of this category; the favourites come from the stars */
  markerIcon?: CampMapAnnotationPoint['icon'];
}

/** The filters under the search, in the order of their chips. */
const MAP_FILTERS: readonly MapFilter[] = [
  {
    id: 'wc',
    label: { de: 'WC', en: 'Toilets', fr: 'WC' },
    Icon: Toilet,
    markerIcon: 'Toilet',
  },
  {
    id: 'water',
    // the showers carry this icon as well, so it does not promise drinking water
    label: { de: 'Wasser', en: 'Water', fr: 'Eau' },
    Icon: GlassWater,
    markerIcon: 'GlassWater',
  },
  {
    id: 'food',
    label: { de: 'Essen', en: 'Food', fr: 'Repas' },
    Icon: Utensils,
    markerIcon: 'Utensils',
  },
  {
    id: 'recycling',
    label: { de: 'Recycling', en: 'Recycling', fr: 'Recyclage' },
    Icon: Recycle,
    markerIcon: 'Recycle',
  },
  {
    id: 'firstAid',
    label: { de: 'Erste Hilfe', en: 'First aid', fr: 'Premiers secours' },
    Icon: BriefcaseMedical,
    markerIcon: 'BriefcaseMedical',
  },
  {
    id: 'info',
    label: { de: 'Info', en: 'Info', fr: 'Info' },
    Icon: Info,
    markerIcon: 'HelpCircle',
  },
  {
    id: 'favourites',
    label: { de: 'Favoriten', en: 'Favourites', fr: 'Favoris' },
    Icon: Star,
  },
];

/** What a link holds stands in the running text; every other element is a line of its own. */
const INLINE_ELEMENTS: ReadonlySet<unknown> = new Set(['link', 'autolink']);

const textOfNode = (node: unknown): string => {
  if (typeof node !== 'object' || node === null) return '';
  if ('text' in node && typeof node.text === 'string') return node.text;
  if (!('children' in node) || !Array.isArray(node.children)) return ' ';
  const text = node.children.map((child: unknown) => textOfNode(child)).join('');
  return 'type' in node && INLINE_ELEMENTS.has(node.type) ? text : `${text} `;
};

/**
 * The text of a place's description, without its formatting. Drafts skip validation and a phone
 * may hold an older copy, so whatever is not rich text counts as no text.
 */
export const descriptionTextOf = (description: unknown): string =>
  typeof description === 'object' && description !== null && 'root' in description
    ? textOfNode(description.root).trim()
    : '';

/**
 * Whether a place answers a search: by its own name, by its Quartier's name, Rufname or short
 * name, "Quartier 5 - Greif", "Greif" or "Q5", or by what its description says.
 */
export const matchesSearch = (
  annotation: Pick<MapAnnotation, 'title' | 'quartier' | 'description'>,
  searchTerm: string,
): boolean => {
  const term = searchTerm.trim().toLowerCase();
  if (term === '') return true;
  const { title, quartier, description } = annotation;
  const texts = [title, descriptionTextOf(description)];
  if (quartier) {
    texts.push(quartier.name, quartierRufnameOf(quartier), shortQuartierName(quartier));
  }
  return texts.some((text) => text.toLowerCase().includes(term));
};

/**
 * Whether a place belongs to a filter. A category is about markers: an area carries an icon as
 * well, which the map never shows. A favourite can be either.
 */
export const matchesFilter = (
  annotation: MapAnnotation,
  filterId: MapFilterId | undefined,
  starredEntries: ReadonlySet<string>,
): boolean => {
  if (filterId === undefined) return true;
  if (filterId === 'favourites') return starredEntries.has(annotation.id);
  // only an area says whether it can be tapped
  const isMarker = !('isInteractive' in annotation);
  const markerIcon = MAP_FILTERS.find((filter) => filter.id === filterId)?.markerIcon;
  return isMarker && annotation.icon === markerIcon;
};

/** The filters that find at least one of these places. */
export const availableFiltersOf = (
  annotations: readonly MapAnnotation[],
  starredEntries: ReadonlySet<string>,
): MapFilter[] =>
  MAP_FILTERS.filter((filter) =>
    annotations.some((annotation) => matchesFilter(annotation, filter.id, starredEntries)),
  );
