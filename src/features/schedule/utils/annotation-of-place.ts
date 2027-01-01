import type { CampMapAnnotation } from '@/features/payload-cms/payload-types';
import type { CampMapAnnotationPoint, CampMapAnnotationPolygon } from '@/types/camp-map';

/**
 * A place of the camp map in the shape a block holds its own place in, so that a page shows the
 * place somebody just picked as it will show it once it is saved.
 */
export const annotationOfPlace = (
  places:
    | {
        campMapAnnotationPoints: CampMapAnnotationPoint[];
        campMapAnnotationPolygons: CampMapAnnotationPolygon[];
      }
    | undefined,
  placeId: string | undefined,
): CampMapAnnotation | undefined => {
  const point = places?.campMapAnnotationPoints.find(({ id }) => id === placeId);
  if (point !== undefined) {
    const { id, title, icon, color, images, geometry } = point;
    return {
      id,
      title,
      icon,
      color,
      images,
      annotationType: 'marker',
      geometry: geometry.coordinates,
    } as unknown as CampMapAnnotation;
  }
  const area = places?.campMapAnnotationPolygons.find(({ id }) => id === placeId);
  if (area === undefined) return undefined;
  const { id, title, icon, color, images, geometry } = area;
  return {
    id,
    title,
    icon,
    color,
    images,
    annotationType: 'polygon',
    polygonCoordinates: geometry.coordinates,
  } as unknown as CampMapAnnotation;
};
