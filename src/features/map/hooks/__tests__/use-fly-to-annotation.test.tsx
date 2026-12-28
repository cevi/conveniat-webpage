/**
 * @jest-environment jsdom
 */

import { MapContext } from '@/features/map/components/maplibre-renderer/map-context-provider';
import { useFlyToAnnotation } from '@/features/map/hooks/use-fly-to-annotation';
import type { CampMapAnnotationPoint, CampMapAnnotationPolygon } from '@/features/map/types/types';
import {
  ANNOTATION_DRAWER_ATTRIBUTE,
  ANNOTATION_FOCUS_MARGINS,
} from '@/features/map/utils/annotation-focus';
import { renderHook } from '@testing-library/react';
import type * as maplibregl from 'maplibre-gl';

const CANVAS_WIDTH = 400;
const CANVAS_HEIGHT = 700;
/** a sheet over the lower part of the map canvas, as on a phone */
const DRAWER_HEIGHT = 400;

interface FakeMapOptions {
  center: [number, number];
  zoom: number;
  bearing: number;
  drawerHeight?: number;
  /** the details are a panel of this width docked to the left, as on a desktop */
  panelWidth?: number;
  /** the page is hidden: the container has no size until the page is shown */
  hidden?: boolean;
  /** the canvas still has another size than its container, MapLibre has not measured it yet */
  staleCanvasHeight?: number;
}

const stubRectangle = (
  element: Element,
  top: number,
  bottom: number,
  right: number = CANVAS_WIDTH,
): void => {
  element.getBoundingClientRect = (): DOMRect =>
    ({
      top,
      right,
      bottom,
      left: 0,
      width: right,
      height: bottom - top,
      x: 0,
      y: top,
    }) as DOMRect;
};

/**
 * Minimal stand-in for a MapLibre map.
 *
 * `project`/`unproject` implement the same linear, rotated screen transform MapLibre uses for an
 * unpitched map (the map is created with pitch disabled), which is what makes the fly-to
 * computation verifiable without WebGL.
 */
const createFakeMap = ({
  center,
  zoom,
  bearing,
  drawerHeight = DRAWER_HEIGHT,
  panelWidth,
  hidden = false,
  staleCanvasHeight,
}: FakeMapOptions): {
  map: maplibregl.Map;
  flyTo: jest.Mock;
  resize: jest.Mock;
  /** shows the page: MapLibre measures it and fires `resize` */
  show: () => void;
  project: (coordinates: [number, number]) => { x: number; y: number };
  /** coordinate that currently projects onto the given canvas position */
  coordinatesAt: (point: { x: number; y: number }) => [number, number];
} => {
  const pixelsPerDegree = (256 * 2 ** zoom) / 360;
  const bearingInRadians = (bearing * Math.PI) / 180;
  const cosine = Math.cos(bearingInRadians);
  const sine = Math.sin(bearingInRadians);

  let currentCenter = center;

  // MapLibre accepts both tuples and `LngLat` objects
  const toWorld = (
    coordinates: [number, number] | { lng: number; lat: number },
  ): { x: number; y: number } => {
    const [longitude, latitude] = Array.isArray(coordinates)
      ? coordinates
      : [coordinates.lng, coordinates.lat];
    return { x: longitude * pixelsPerDegree, y: -latitude * pixelsPerDegree };
  };

  const project = (
    coordinates: [number, number] | { lng: number; lat: number },
  ): { x: number; y: number } => {
    const world = toWorld(coordinates);
    const worldCenter = toWorld(currentCenter);
    const deltaX = world.x - worldCenter.x;
    const deltaY = world.y - worldCenter.y;
    return {
      x: CANVAS_WIDTH / 2 + deltaX * cosine + deltaY * sine,
      y: CANVAS_HEIGHT / 2 - deltaX * sine + deltaY * cosine,
    };
  };

  const unproject = ([x, y]: [number, number]): { lng: number; lat: number } => {
    const screenX = x - CANVAS_WIDTH / 2;
    const screenY = y - CANVAS_HEIGHT / 2;
    const deltaX = screenX * cosine - screenY * sine;
    const deltaY = screenX * sine + screenY * cosine;
    const worldCenter = toWorld(currentCenter);
    return {
      lng: (worldCenter.x + deltaX) / pixelsPerDegree,
      lat: -(worldCenter.y + deltaY) / pixelsPerDegree,
    };
  };

  const wrapper = document.createElement('div');
  const container = document.createElement('div');
  const canvas = document.createElement('canvas');
  wrapper.append(container);
  container.append(canvas);
  document.body.append(wrapper);

  let shown = !hidden;
  let canvasHeight = staleCanvasHeight ?? CANVAS_HEIGHT;
  const resizeListeners = new Set<() => void>();
  Object.defineProperty(container, 'clientWidth', { get: () => (shown ? CANVAS_WIDTH : 0) });
  Object.defineProperty(container, 'clientHeight', { get: () => (shown ? CANVAS_HEIGHT : 0) });
  Object.defineProperty(canvas, 'clientWidth', { get: () => CANVAS_WIDTH });
  Object.defineProperty(canvas, 'clientHeight', { get: () => canvasHeight });
  stubRectangle(canvas, 0, CANVAS_HEIGHT);

  if (drawerHeight > 0) {
    const drawer = document.createElement('div');
    drawer.setAttribute(ANNOTATION_DRAWER_ATTRIBUTE, '');
    if (panelWidth === undefined) {
      stubRectangle(drawer, CANVAS_HEIGHT - drawerHeight, CANVAS_HEIGHT);
    } else {
      stubRectangle(drawer, 0, CANVAS_HEIGHT, panelWidth);
    }
    wrapper.append(drawer);
  }

  const resize = jest.fn((): void => {
    canvasHeight = CANVAS_HEIGHT;
  });

  const flyTo = jest.fn(({ center: newCenter }: { center: { lng: number; lat: number } }) => {
    currentCenter = [newCenter.lng, newCenter.lat];
  });

  const map = {
    getCanvas: () => canvas,
    getContainer: () => container,
    getCenter: () => ({ lng: currentCenter[0], lat: currentCenter[1] }),
    project,
    unproject,
    flyTo,
    resize,
    on: (event: string, listener: () => void): void => {
      if (event === 'resize') resizeListeners.add(listener);
    },
    off: (event: string, listener: () => void): void => {
      if (event === 'resize') resizeListeners.delete(listener);
    },
  } as unknown as maplibregl.Map;

  const show = (): void => {
    shown = true;
    for (const listener of resizeListeners) listener();
  };

  const coordinatesAt = (point: { x: number; y: number }): [number, number] => {
    const { lng, lat } = unproject([point.x, point.y]);
    return [lng, lat];
  };

  return { map, flyTo, resize, show, project, coordinatesAt };
};

const pointAnnotation = (coordinates: [number, number]): CampMapAnnotationPoint =>
  ({ id: 'annotation', title: 'Annotation', geometry: { coordinates } }) as CampMapAnnotationPoint;

const renderFlyToHook = (
  map: maplibregl.Map,
  annotation?: CampMapAnnotationPoint | CampMapAnnotationPolygon,
  enabled = true,
): void => {
  renderHook(() => useFlyToAnnotation(annotation, enabled), {
    wrapper: ({ children }) => <MapContext.Provider value={map}>{children}</MapContext.Provider>,
  });
};

/** the visible part of the map, i.e. everything the drawer does not cover */
const expectWithinVisibleRegion = (point: { x: number; y: number }): void => {
  const visibleHeight = CANVAS_HEIGHT - DRAWER_HEIGHT;
  expect(point.x).toBeGreaterThanOrEqual(ANNOTATION_FOCUS_MARGINS.left);
  expect(point.x).toBeLessThanOrEqual(CANVAS_WIDTH - ANNOTATION_FOCUS_MARGINS.right);
  expect(point.y).toBeGreaterThanOrEqual(ANNOTATION_FOCUS_MARGINS.top);
  expect(point.y).toBeLessThanOrEqual(visibleHeight - ANNOTATION_FOCUS_MARGINS.bottom);
};

describe('useFlyToAnnotation', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  // the previous implementation shifted the center by a fixed 0.00225°, which is only sensible at
  // one specific zoom level and for a north-up map — see issue #1444
  it.each([
    { zoom: 12, bearing: 0 },
    { zoom: 15, bearing: 0 },
    { zoom: 18, bearing: 0 },
    { zoom: 20, bearing: 0 },
    { zoom: 18, bearing: 90 },
    { zoom: 18, bearing: 180 },
    { zoom: 18, bearing: 233 },
  ])(
    'brings the annotation into the visible region at zoom $zoom / bearing $bearing',
    ({ zoom, bearing }) => {
      const center: [number, number] = [8.301_211, 46.502_822];
      const { map, flyTo, project } = createFakeMap({ center, zoom, bearing });
      // the annotation sits in the center of the canvas, i.e. behind the drawer
      const annotation = pointAnnotation(center);

      renderFlyToHook(map, annotation);

      expect(flyTo).toHaveBeenCalledTimes(1);
      expectWithinVisibleRegion(project(center));
    },
  );

  it('flies to a place asked for while the page is hidden once the page is shown', () => {
    const center: [number, number] = [8.301_211, 46.502_822];
    const { map, flyTo, show, project } = createFakeMap({
      center,
      zoom: 17,
      bearing: 0,
      hidden: true,
    });

    renderFlyToHook(map, pointAnnotation(center));
    expect(flyTo).not.toHaveBeenCalled();

    show();
    show();

    expect(flyTo).toHaveBeenCalledTimes(1);
    expectWithinVisibleRegion(project(center));
  });

  it('measures a map shown again before working out where to fly', () => {
    const center: [number, number] = [8.301_211, 46.502_822];
    const { map, flyTo, resize, project } = createFakeMap({
      center,
      zoom: 17,
      bearing: 0,
      staleCanvasHeight: 300,
    });

    renderFlyToHook(map, pointAnnotation(center));

    expect(resize).toHaveBeenCalledTimes(1);
    expect(flyTo).toHaveBeenCalledTimes(1);
    expectWithinVisibleRegion(project(center));
  });

  it('centers the annotation in the region left over by the drawer', () => {
    const center: [number, number] = [8.301_211, 46.502_822];
    const { map, project } = createFakeMap({ center, zoom: 17, bearing: 42 });

    renderFlyToHook(map, pointAnnotation(center));

    const projected = project(center);
    // horizontally centered between the left edge and the column of map buttons on the right
    expect(projected.x).toBeCloseTo(
      (ANNOTATION_FOCUS_MARGINS.left + CANVAS_WIDTH - ANNOTATION_FOCUS_MARGINS.right) / 2,
      5,
    );
    // vertically centered within the visible strip, offset by the asymmetric margins
    const visibleHeight = CANVAS_HEIGHT - DRAWER_HEIGHT;
    const expectedY =
      (ANNOTATION_FOCUS_MARGINS.top + (visibleHeight - ANNOTATION_FOCUS_MARGINS.bottom)) / 2;
    expect(projected.y).toBeCloseTo(expectedY, 5);
  });

  it('centers the annotation beside the panel docked to the left', () => {
    const { map, flyTo, project, coordinatesAt } = createFakeMap({
      center: [8.301_211, 46.502_822],
      zoom: 17,
      bearing: 53,
      panelWidth: 180,
    });
    const behindPanel = coordinatesAt({ x: 90, y: 300 });

    renderFlyToHook(map, pointAnnotation(behindPanel));

    expect(flyTo).toHaveBeenCalledTimes(1);
    const projected = project(behindPanel);
    expect(projected.x).toBeCloseTo(
      (180 + ANNOTATION_FOCUS_MARGINS.left + CANVAS_WIDTH - ANNOTATION_FOCUS_MARGINS.right) / 2,
      5,
    );
    // the panel leaves the whole height of the map free
    expect(projected.y).toBeCloseTo(
      (ANNOTATION_FOCUS_MARGINS.top + CANVAS_HEIGHT - ANNOTATION_FOCUS_MARGINS.bottom) / 2,
      5,
    );
  });

  it('leaves an annotation in the lower part of the map alone beside the panel', () => {
    const { map, flyTo, coordinatesAt } = createFakeMap({
      center: [8.301_211, 46.502_822],
      zoom: 17,
      bearing: 0,
      panelWidth: 180,
    });

    renderFlyToHook(map, pointAnnotation(coordinatesAt({ x: 280, y: 600 })));

    expect(flyTo).not.toHaveBeenCalled();
  });

  it('does not move the map when the annotation is already visible', () => {
    const { map, flyTo, coordinatesAt } = createFakeMap({
      center: [8.301_211, 46.502_822],
      zoom: 18,
      bearing: 0,
    });
    // in the middle of the strip that stays visible next to the drawer
    const visible = coordinatesAt({ x: CANVAS_WIDTH / 2, y: (CANVAS_HEIGHT - DRAWER_HEIGHT) / 2 });

    renderFlyToHook(map, pointAnnotation(visible));

    expect(flyTo).not.toHaveBeenCalled();
  });

  it('moves annotations that are only hidden behind the drawer', () => {
    const { map, flyTo, project, coordinatesAt } = createFakeMap({
      center: [8.301_211, 46.502_822],
      zoom: 16,
      bearing: 0,
    });
    const hidden = coordinatesAt({ x: CANVAS_WIDTH / 2, y: CANVAS_HEIGHT - 50 });

    renderFlyToHook(map, pointAnnotation(hidden));

    expect(flyTo).toHaveBeenCalledTimes(1);
    expectWithinVisibleRegion(project(hidden));
  });

  it('uses the full canvas when no drawer is open', () => {
    const center: [number, number] = [8.301_211, 46.502_822];
    const { map, flyTo } = createFakeMap({ center, zoom: 18, bearing: 0, drawerHeight: 0 });

    renderFlyToHook(map, pointAnnotation(center));

    expect(flyTo).not.toHaveBeenCalled();
  });

  it('focuses the centroid of a polygon annotation', () => {
    const { map, flyTo, project } = createFakeMap({
      center: [8.3, 46.5],
      zoom: 18,
      bearing: 25,
    });
    // a square centered on the map center, i.e. its centroid is hidden behind the drawer
    const polygon = {
      id: 'polygon',
      title: 'Polygon',
      geometry: {
        coordinates: [
          [8.2995, 46.4995],
          [8.3005, 46.4995],
          [8.3005, 46.5005],
          [8.2995, 46.5005],
        ],
      },
    } as CampMapAnnotationPolygon;

    renderFlyToHook(map, polygon);

    expect(flyTo).toHaveBeenCalledTimes(1);
    expectWithinVisibleRegion(project([8.3, 46.5]));
  });

  it('does nothing when disabled or without an annotation', () => {
    const { map, flyTo } = createFakeMap({ center: [8.3, 46.5], zoom: 18, bearing: 0 });

    renderFlyToHook(map, pointAnnotation([8.3, 46.5]), false);
    renderFlyToHook(map);

    expect(flyTo).not.toHaveBeenCalled();
  });
});
