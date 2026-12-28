'use client';

import { useMap } from '@/features/map/components/maplibre-renderer/map-context-provider';
import type { CampMapAnnotationPoint, CampMapAnnotationPolygon } from '@/features/map/types/types';
import type { Obstruction } from '@/features/map/utils/annotation-focus';
import {
  ANNOTATION_DRAWER_ATTRIBUTE,
  ANNOTATION_FOCUS_MARGINS,
  getAnnotationFocusCoordinates,
  getFocusTargetPoint,
  getObstruction,
  getRecenteredMapCenterPoint,
  getUnobstructedRegion,
  isAnnotationComfortablyVisible,
  MAP_SEARCH_ATTRIBUTE,
} from '@/features/map/utils/annotation-focus';
import type * as maplibregl from 'maplibre-gl';
import { useEffect } from 'react';

const FLY_TO_DURATION_IN_MS = 1000;

/**
 * Measures how much of the map canvas the place details cover: the lower part under the sheet on a
 * phone, the left part under the panel on a desktop. The search and its chips cover the top on a
 * phone, and the column the panel stands in on a desktop.
 *
 * They are a sibling of the map container and the user can resize the sheet, so their actual size
 * is read from the DOM instead of being assumed.
 *
 * @returns the covered width and heights in CSS pixels, `0` where nothing covers the map
 */
export const measureObstruction = (map: maplibregl.Map): Obstruction => {
  const page = map.getContainer().parentElement ?? document;
  const details = page.querySelector(`[${ANNOTATION_DRAWER_ATTRIBUTE}]`);
  const search = page.querySelector(`[${MAP_SEARCH_ATTRIBUTE}]`);
  if (details === null && search === null) return { left: 0, bottom: 0 };

  const canvas = map.getCanvas().getBoundingClientRect();
  const covered =
    details === null
      ? { left: 0, bottom: 0 }
      : getObstruction(canvas, details.getBoundingClientRect());
  if (search === null) return covered;
  const searchBox = search.getBoundingClientRect();
  return searchBox.right < canvas.right
    ? { ...covered, left: Math.max(covered.left, searchBox.right - canvas.left) }
    : { ...covered, top: Math.max(0, searchBox.bottom - canvas.top) };
};

/**
 * Moves the map so that the currently opened annotation is visible beside the place details.
 *
 * Nothing happens as long as the annotation already sits comfortably inside the part of the map
 * that the details do not cover — the map is only moved when the annotation would otherwise be
 * hidden or clipped.
 *
 * The animation target is computed in screen space and turned back into coordinates with the map's
 * own `unproject()`. That keeps the movement correct for every zoom level and bearing; a fixed
 * offset in degrees (as used previously) is only correct for one specific zoom level and for a
 * north-up map, and pushes the annotation off-screen otherwise.
 *
 * @param annotation the annotation whose details are open
 * @param enabled set to `false` to disable the automatic movement entirely
 */
export const useFlyToAnnotation = (
  annotation: CampMapAnnotationPoint | CampMapAnnotationPolygon | undefined,
  enabled: boolean = true,
): void => {
  const map = useMap();

  useEffect(() => {
    if (!map || !annotation || !enabled) return;

    const coordinates = getAnnotationFocusCoordinates(annotation);
    if (!coordinates) return;

    /** Moves the map, once it has a size. Returns whether it could tell where to. */
    const focus = (): boolean => {
      const container = map.getContainer();
      // the page is hidden or not laid out yet; there is nothing meaningful to center into
      if (container.clientWidth <= 0 || container.clientHeight <= 0) return false;

      // A kept map shown again still has the size of its last visible frame until MapLibre
      // measures the page, a moment after this effect. Computed against that size, the flight
      // ends with the place where the drawer covers it.
      const canvas = map.getCanvas();
      if (
        canvas.clientWidth !== container.clientWidth ||
        canvas.clientHeight !== container.clientHeight
      ) {
        map.resize();
      }
      const canvasSize = { width: canvas.clientWidth, height: canvas.clientHeight };

      const unobstructedRegion = getUnobstructedRegion(canvasSize, measureObstruction(map));
      const annotationPoint = map.project(coordinates);

      if (
        isAnnotationComfortablyVisible(
          annotationPoint,
          unobstructedRegion,
          ANNOTATION_FOCUS_MARGINS,
        )
      ) {
        return true;
      }

      const targetPoint = getFocusTargetPoint(unobstructedRegion, ANNOTATION_FOCUS_MARGINS);
      const recenteredPoint = getRecenteredMapCenterPoint(
        map.project(map.getCenter()),
        annotationPoint,
        targetPoint,
      );

      map.flyTo({
        center: map.unproject([recenteredPoint.x, recenteredPoint.y]),
        animate: true,
        duration: FLY_TO_DURATION_IN_MS,
      });
      return true;
    };

    if (focus()) return;

    // A kept map whose page is still hidden can get the place it is asked to show before its page
    // is back, with no size to measure. It flies once MapLibre has measured the page again.
    const focusOnceLaidOut = (): void => {
      if (focus()) map.off('resize', focusOnceLaidOut);
    };
    map.on('resize', focusOnceLaidOut);
    return (): void => {
      map.off('resize', focusOnceLaidOut);
    };
  }, [map, annotation, enabled]);
};
