'use client';
import { ForumLocationPicker } from '@/features/map/components/forum/forum-location-picker';
import {
  ForumSpotSheet,
  type ForumMapPost,
} from '@/features/map/components/forum/forum-spot-sheet';
import {
  setForumReportsShown,
  useForumAvailable,
  useForumReportsShown,
} from '@/features/map/components/forum/use-forum-reports-layer';
import { LocationPin } from '@/features/map/components/maplibre-renderer/dynamic-lucid-icon-renderer';
import { useMap } from '@/features/map/components/maplibre-renderer/map-context-provider';
import { measureObstruction } from '@/features/map/hooks/use-fly-to-annotation';
import type { CampMapAnnotationPoint, CampMapAnnotationPolygon } from '@/features/map/types/types';
import {
  ANNOTATION_FOCUS_MARGINS,
  getFocusTargetPoint,
  getUnobstructedRegion,
  isAnnotationComfortablyVisible,
} from '@/features/map/utils/annotation-focus';
import { findNearestAnnotation } from '@/features/map/utils/nearest-annotation';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import { distanceInMetres, FORUM_NEARBY_RADIUS_METRES } from '@/lib/forum-shared';
import { useTRPC } from '@/trpc/client';
import type { Locale } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { reactToDomElement } from '@/utils/react-to-dom-element';
import {
  Marker,
  type Map as MaplibreMap,
  type MapMouseEvent,
  type MapTouchEvent,
} from 'maplibre-gl';
import { useSearchParams } from 'next/navigation';
import type React from 'react';
import { useCallback, useEffect, useMemo, useRef } from 'react';

import { useQuery } from '@tanstack/react-query';

const LONG_PRESS_MS = 550;
/** posts closer than this share one marker */
const CLUSTER_METRES = 15;

interface Cluster {
  key: string;
  coordinates: [number, number];
  posts: ForumMapPost[];
}

/** A spot whose sheet is open: one somebody pressed, or the reports behind a marker. */
export interface ForumSpot {
  coordinates: [number, number];
  /** one of the reports behind the marker; missing for a pressed spot, which lists what is near */
  postId?: string;
  /** a link to a report brings the map this close at least */
  minZoom?: number;
}

const clusterPosts = (posts: readonly ForumMapPost[]): Cluster[] => {
  const clusters: Cluster[] = [];
  for (const post of posts) {
    if (post.location === null) continue;
    const { longitude, latitude } = post.location;
    const near = clusters.find(
      (cluster) =>
        distanceInMetres(
          { longitude: cluster.coordinates[0], latitude: cluster.coordinates[1] },
          { longitude, latitude },
        ) <= CLUSTER_METRES,
    );
    if (near === undefined) {
      clusters.push({ key: post.id, coordinates: [longitude, latitude], posts: [post] });
    } else {
      near.posts.push(post);
    }
  }
  return clusters;
};

const findClusterOf = (postId: string, clusters: readonly Cluster[]): Cluster | undefined =>
  clusters.find(({ posts }) => posts.some((post) => post.id === postId));

/**
 * The open reports at a pressed spot, the closest first: those within a few steps of it and those
 * about the map entry it belongs to, which an area can hold further away.
 */
const findPostsNear = (
  spot: [number, number],
  annotationId: string | undefined,
  posts: readonly ForumMapPost[],
): ForumMapPost[] =>
  posts
    .flatMap((post) => {
      if (post.location === null || post.status === 'DONE') return [];
      const distance = distanceInMetres({ longitude: spot[0], latitude: spot[1] }, post.location);
      const isHere =
        distance <= FORUM_NEARBY_RADIUS_METRES ||
        (annotationId !== undefined && post.location.annotationId === annotationId);
      return isHere ? [{ post, distance }] : [];
    })
    .toSorted((a, b) => a.distance - b.distance)
    .map(({ post }) => post);

/** The open posts with a place, as count markers; a tap opens the posts of that spot. */
const useForumMarkers = (
  map: MaplibreMap | undefined,
  clusters: readonly Cluster[],
  onOpen: (cluster: Cluster) => void,
): void => {
  useEffect(() => {
    if (map === undefined) return;
    const markers = clusters.map((cluster) => {
      const element = document.createElement('button');
      element.type = 'button';
      element.className =
        'bg-conveniat-green flex h-7 min-w-7 cursor-pointer items-center justify-center rounded-full border-2 border-white px-1.5 text-[13px] font-extrabold text-white shadow-[0_2px_6px_rgba(0,0,0,0.28)] before:absolute before:-inset-2';
      element.textContent = String(cluster.posts.length);
      element.setAttribute(
        'aria-label',
        `${cluster.posts.length} ${cluster.posts[0]?.title ?? ''}`,
      );
      element.addEventListener('click', (event) => {
        event.stopPropagation();
        onOpen(cluster);
      });
      return new Marker({ element }).setLngLat(cluster.coordinates).addTo(map);
    });
    return (): void => {
      for (const marker of markers) marker.remove();
    };
  }, [map, clusters, onOpen]);
};

/** A pin at the pressed spot, for as long as its sheet is open. */
const usePressedPin = (map: MaplibreMap | undefined, spot: [number, number] | undefined): void => {
  useEffect(() => {
    if (map === undefined || spot === undefined) return;
    const element = reactToDomElement(
      <div className="text-conveniat-green">
        <LocationPin color="currentColor" />
      </div>,
    );
    element.className = 'pointer-events-none z-[5]';
    const marker = new Marker({ element, anchor: 'bottom' }).setLngLat(spot).addTo(map);
    return (): void => {
      marker.remove();
    };
  }, [map, spot]);
};

/** Moves the map when the sheet of the open spot, or the search, would cover it. */
const useSpotInSight = (map: MaplibreMap | undefined, spot: ForumSpot | undefined): void => {
  useEffect(() => {
    if (map === undefined || spot === undefined) return;
    const { coordinates, minZoom } = spot;
    const { clientWidth: width, clientHeight: height } = map.getContainer();
    const region = getUnobstructedRegion({ width, height }, measureObstruction(map));
    if (
      minZoom === undefined &&
      isAnnotationComfortablyVisible(map.project(coordinates), region, ANNOTATION_FOCUS_MARGINS)
    ) {
      return;
    }
    const target = getFocusTargetPoint(region, ANNOTATION_FOCUS_MARGINS);
    map.flyTo({
      center: coordinates,
      zoom: Math.max(map.getZoom(), minZoom ?? 0),
      offset: [target.x - width / 2, target.y - height / 2],
    });
  }, [map, spot]);
};

/** A press whose finger lifts is a tap to the browser too, up to this long after. */
const CLICK_AFTER_PRESS_MS = 500;

/**
 * A long press on the map, or a right click on a desktop, hands the spot to `onPress`. A press
 * that moves is a pan, not a press. The click a browser may send when the finger lifts is kept from
 * the map, which would open the place under it, or close the sheet that has just opened.
 */
const useLongPress = (
  map: MaplibreMap | undefined,
  onPress: (spot: [number, number]) => void,
): void => {
  useEffect(() => {
    if (map === undefined) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let isTouched = false;
    let hasPressed = false;
    let liftedAt = Number.NEGATIVE_INFINITY;
    const cancel = (): void => {
      if (timer !== undefined) clearTimeout(timer);
      timer = undefined;
    };
    const onTouchEnd = (): void => {
      cancel();
      if (hasPressed) liftedAt = performance.now();
      isTouched = false;
      hasPressed = false;
    };
    const onClick = (event: MouseEvent): void => {
      if (performance.now() - liftedAt < CLICK_AFTER_PRESS_MS) event.stopPropagation();
      liftedAt = Number.NEGATIVE_INFINITY;
    };
    const onTouchStart = (event: MapTouchEvent): void => {
      cancel();
      isTouched = true;
      hasPressed = false;
      liftedAt = Number.NEGATIVE_INFINITY;
      if (event.points.length !== 1) return;
      const { lngLat } = event;
      timer = setTimeout(() => {
        hasPressed = true;
        onPress([lngLat.lng, lngLat.lat]);
      }, LONG_PRESS_MS);
    };
    const onContextMenu = (event: MapMouseEvent): void => {
      event.preventDefault();
      // MapLibre sends this for a long touch as well, just before the timer would fire
      cancel();
      hasPressed = isTouched;
      onPress([event.lngLat.lng, event.lngLat.lat]);
    };
    map.on('touchstart', onTouchStart);
    map.on('touchend', onTouchEnd);
    map.on('touchcancel', cancel);
    map.on('touchmove', cancel);
    map.on('movestart', cancel);
    map.on('contextmenu', onContextMenu);
    // before MapLibre, which listens on the same element
    const canvas = map.getCanvasContainer();
    canvas.addEventListener('click', onClick, { capture: true });
    return (): void => {
      cancel();
      map.off('touchstart', onTouchStart);
      map.off('touchend', onTouchEnd);
      map.off('touchcancel', cancel);
      map.off('touchmove', cancel);
      map.off('movestart', cancel);
      map.off('contextmenu', onContextMenu);
      canvas.removeEventListener('click', onClick, { capture: true });
    };
  }, [map, onPress]);
};

/** The post a link names, `?forumPost=<id>`, which the list of open reports may not hold. */
const useLinkedPost = (): ForumMapPost | undefined => {
  const trpc = useTRPC();
  const postId = useSearchParams().get('forumPost');
  const { data } = useQuery(
    trpc.forum.getForumPost.queryOptions(
      { postId: postId ?? '' },
      { enabled: postId !== null && /^[\da-f-]{36}$/i.test(postId) },
    ),
  );
  return data;
};

/** Close enough to tell the report a link names from its neighbours. */
const LINKED_POST_ZOOM = 17;

/** Shows the reports and opens the one a link names, once per visit of the page. */
const useOpenLinkedPost = (
  map: MaplibreMap | undefined,
  linkedPost: ForumMapPost | undefined,
  clusters: readonly Cluster[],
  onOpen: (cluster: Cluster, minZoom: number) => void,
): void => {
  const opened = useRef<string | undefined>(undefined);
  // Next.js hides a page that is left and keeps its state, so the same link has to work again
  useEffect(
    () => (): void => {
      opened.current = undefined;
    },
    [],
  );
  useEffect(() => {
    if (map === undefined || linkedPost === undefined || opened.current === linkedPost.id) return;
    const cluster = findClusterOf(linkedPost.id, clusters);
    if (cluster === undefined) return;
    opened.current = linkedPost.id;
    setForumReportsShown(true, { remember: false });
    onOpen(cluster, LINKED_POST_ZOOM);
  }, [map, linkedPost, clusters, onOpen]);
};

/**
 * The forum on the camp map: the open reports as a layer behind the chip "Meldungen", a long press
 * to report a spot, the spot picker of the composer (`?pickForum=1`), and links to a post's spot
 * (`?forumPost=`). Only for a signed-in user where the forum is on; the map itself stays public.
 */
export const ForumMapOverlays: React.FC<{
  annotationPoints: readonly CampMapAnnotationPoint[];
  annotationPolygons: readonly CampMapAnnotationPolygon[];
  /** the spot whose sheet is open; the map holds it, because a place and a spot are never both open */
  openSpot: ForumSpot | undefined;
  onOpenSpot: (spot?: ForumSpot) => void;
}> = ({ annotationPoints, annotationPolygons, openSpot, onOpenSpot }) => {
  const trpc = useTRPC();
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const map = useMap();
  const parameters = useSearchParams();
  const isPicking = parameters.get('pickForum') === '1';
  const topicId = parameters.get('topic');
  const available = useForumAvailable(locale);
  const shown = useForumReportsShown();

  const { data } = useQuery(
    trpc.forum.getForumPostMapList.queryOptions({}, { enabled: available }),
  );
  const linkedPost = useLinkedPost();
  const posts = useMemo((): ForumMapPost[] => {
    const open: ForumMapPost[] = Array.isArray(data) ? data : [];
    return linkedPost === undefined || open.some((post) => post.id === linkedPost.id)
      ? open
      : [...open, linkedPost];
  }, [data, linkedPost]);
  const clusters = useMemo(() => clusterPosts(posts), [posts]);
  const visibleClusters = useMemo(
    () => (shown && !isPicking ? clusters : []),
    [clusters, shown, isPicking],
  );

  const openCluster = useCallback(
    (cluster: Cluster, minZoom?: number): void =>
      onOpenSpot({
        coordinates: cluster.coordinates,
        postId: cluster.key,
        ...(minZoom !== undefined && { minZoom }),
      }),
    [onOpenSpot],
  );
  const press = useCallback(
    (coordinates: [number, number]): void => onOpenSpot({ coordinates }),
    [onOpenSpot],
  );

  useForumMarkers(available ? map : undefined, visibleClusters, openCluster);
  useLongPress(available && !isPicking ? map : undefined, press);
  usePressedPin(map, openSpot?.postId === undefined ? openSpot?.coordinates : undefined);
  useSpotInSight(available && !isPicking ? map : undefined, openSpot);
  useOpenLinkedPost(available && !isPicking ? map : undefined, linkedPost, clusters, openCluster);

  if (!available) return <></>;
  if (isPicking) {
    return (
      <ForumLocationPicker
        annotationPoints={annotationPoints}
        annotationPolygons={annotationPolygons}
        topicId={topicId}
      />
    );
  }

  const annotation =
    openSpot === undefined
      ? undefined
      : findNearestAnnotation(openSpot.coordinates, annotationPoints, annotationPolygons);
  let postsHere: ForumMapPost[] = [];
  if (openSpot?.postId !== undefined) {
    postsHere = findClusterOf(openSpot.postId, clusters)?.posts ?? [];
  } else if (openSpot !== undefined) {
    postsHere = findPostsNear(openSpot.coordinates, annotation?.id, posts);
  }

  return (
    <ForumSpotSheet
      spot={openSpot?.coordinates}
      annotation={annotation}
      posts={postsHere}
      topicId={topicId}
      onClose={() => onOpenSpot()}
    />
  );
};
