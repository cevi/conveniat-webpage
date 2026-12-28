/**
 * @jest-environment jsdom
 */
import type { ForumSpot } from '@/features/map/components/forum/forum-map-overlays';
import { ForumMapOverlays } from '@/features/map/components/forum/forum-map-overlays';
import { ForumReportsChip } from '@/features/map/components/forum/forum-reports-chip';
import { setForumReportsShown } from '@/features/map/components/forum/use-forum-reports-layer';
import { MapContext } from '@/features/map/components/maplibre-renderer/map-context-provider';
import type { CampMapAnnotationPoint } from '@/features/map/types/types';
import type { ForumPostSummary } from '@/lib/forum-shared';
import { createTestTrpc } from '@/trpc/test-trpc';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type * as maplibregl from 'maplibre-gl';
import { useSession } from 'next-auth/react';
import type React from 'react';
import { useCallback, useState } from 'react';

let address = '';
let forumEnabled = true;

jest.mock('next-auth/react', () => ({ useSession: jest.fn() }));
jest.mock('next/navigation', () => ({
  useSearchParams: (): URLSearchParams => new URLSearchParams(address),
}));
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));
jest.mock('@/features/map/components/forum/forum-location-picker', () => ({
  ForumLocationPicker: (): string => 'picker',
}));
jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);

// MapLibre's bundle does not load under Jest; a marker only has to put its element on the map
jest.mock('maplibre-gl', () => ({
  Marker: class {
    element: HTMLElement;
    constructor({ element }: { element: HTMLElement }) {
      this.element = element;
    }
    setLngLat([longitude, latitude]: [number, number]): this {
      this.element.dataset['spot'] = `${longitude}/${latitude}`;
      return this;
    }
    addTo(map: { getContainer: () => HTMLElement }): this {
      map.getContainer().append(this.element);
      return this;
    }
    remove(): void {
      this.element.remove();
    }
  },
}));

const LINKED_ID = '0b9f1f5e-7a53-4c0e-9a55-0f6f5c1d2e3a';
const SPOT: [number, number] = [8.301, 46.502];

const infopoint = {
  id: 'infopoint',
  title: 'Infopoint',
  geometry: { coordinates: [8.3011, 46.502] },
} as unknown as CampMapAnnotationPoint;

const postAt = (
  id: string,
  title: string,
  latitude: number,
  overrides: Partial<ForumPostSummary> = {},
): ForumPostSummary =>
  ({
    id,
    title,
    status: 'OPEN',
    likeCount: 4,
    likedByMe: false,
    location: { longitude: SPOT[0], latitude, annotationId: null },
    ...overrides,
  }) as ForumPostSummary;

type Listener = (event: unknown) => void;

/** A map without WebGL that keeps its listeners, for a test to fire. */
const createFakeMap = (): {
  map: maplibregl.Map;
  container: HTMLElement;
  fire: (type: string, event: object) => void;
  flyTo: jest.Mock;
} => {
  const listeners = new Map<string, Set<Listener>>();
  const container = document.createElement('div');
  document.body.append(container);
  const flyTo = jest.fn();
  const map = {
    on: (type: string, listener: Listener): void => {
      listeners.set(type, (listeners.get(type) ?? new Set()).add(listener));
    },
    off: (type: string, listener: Listener): void => {
      listeners.get(type)?.delete(listener);
    },
    getContainer: (): HTMLElement => container,
    getCanvas: (): HTMLElement => container,
    getCanvasContainer: (): HTMLElement => container,
    getZoom: (): number => 15,
    project: (): { x: number; y: number } => ({ x: 0, y: 0 }),
    flyTo,
  };
  return {
    map: map as unknown as maplibregl.Map,
    container,
    fire: (type, event) =>
      act(() => {
        for (const listener of listeners.get(type) ?? []) listener(event);
      }),
    flyTo,
  };
};

const lngLat = { lng: SPOT[0], lat: SPOT[1] };
let openReports: ForumPostSummary[];
const toggleReaction = jest.fn((input: unknown) => ({ input }));
// jsdom does not scroll
Element.prototype.scrollIntoView = jest.fn();

const onOpenSpot = jest.fn();

/** The Karte as far as the forum needs it: the chip in its row, and the open spot. */
const Karte: React.FC<{ points: CampMapAnnotationPoint[] }> = ({ points }) => {
  const [openSpot, setOpenSpot] = useState<ForumSpot | undefined>();
  const open = useCallback((spot: ForumSpot | undefined): void => {
    onOpenSpot(spot);
    setOpenSpot(spot);
  }, []);
  return (
    <>
      <ForumReportsChip />
      <ForumMapOverlays
        annotationPoints={points}
        annotationPolygons={[]}
        openSpot={openSpot}
        onOpenSpot={open}
      />
    </>
  );
};

const renderOverlays = (
  points: CampMapAnnotationPoint[] = [infopoint],
): ReturnType<typeof createFakeMap> => {
  const dashboard = { featureFlags: { forumEnabled } };
  const topics = [{ id: 'topic', name: 'Infrastruktur', allowsPrivateConversations: true }];
  const { trpc, queryClient, wrapper } = createTestTrpc({
    'appContent.getDashboardConfig': () => dashboard,
    'forum.getForumPostMapList': () => openReports,
    'forum.getForumTopicList': () => topics,
    'forum.getForumPost': () => postAt(LINKED_ID, 'Zaun ist kaputt', 46.51),
    'chat.toggleReaction': toggleReaction,
  });
  queryClient.setQueryData(
    trpc.appContent.getDashboardConfig.queryKey({ locale: 'de' }),
    dashboard as never,
  );
  queryClient.setQueryData(trpc.forum.getForumPostMapList.queryKey({}), openReports as never);
  queryClient.setQueryData(trpc.forum.getForumTopicList.queryKey({}), topics as never);
  const fake = createFakeMap();
  render(
    <MapContext.Provider value={fake.map}>
      <Karte points={points} />
    </MapContext.Provider>,
    { wrapper },
  );
  return fake;
};

const markersOn = (container: HTMLElement): (string | null)[] =>
  within(container)
    .queryAllByRole('button')
    .map((marker) => marker.textContent);

describe('the forum on the camp map', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    setForumReportsShown(false, { remember: false });
    document.body.replaceChildren();
    address = '';
    forumEnabled = true;
    openReports = [
      postAt('tap', 'Wasserhahn tropft', 46.502),
      postAt('cable', 'Kabel liegt über dem Weg', 46.5023, { status: 'IN_PROGRESS', likeCount: 1 }),
      postAt('far', 'Abfallkübel ist voll', 46.51),
    ];
    jest
      .mocked(useSession)
      .mockReturnValue({ status: 'authenticated' } as ReturnType<typeof useSession>);
  });

  it('shows the reports only while the chip is on, and remembers it', () => {
    const { container } = renderOverlays();
    const chip = screen.getByRole('button', { name: 'Meldungen' });
    expect(chip.getAttribute('aria-pressed')).toBe('false');
    expect(markersOn(container)).toEqual([]);

    fireEvent.click(chip);
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    expect(markersOn(container)).toEqual(['1', '1', '1']);
    expect(localStorage.getItem('conveniat:map-forum-layer')).toBe('on');

    fireEvent.click(chip);
    expect(markersOn(container)).toEqual([]);
  });

  it('has no chip while the forum is off, for a guest and while a spot is picked', () => {
    forumEnabled = false;
    renderOverlays();
    expect(screen.queryByRole('button', { name: 'Meldungen' })).toBeNull();

    forumEnabled = true;
    jest
      .mocked(useSession)
      .mockReturnValue({ status: 'unauthenticated' } as ReturnType<typeof useSession>);
    renderOverlays();
    expect(screen.queryByRole('button', { name: 'Meldungen' })).toBeNull();

    jest
      .mocked(useSession)
      .mockReturnValue({ status: 'authenticated' } as ReturnType<typeof useSession>);
    address = 'pickForum=1';
    renderOverlays();
    expect(screen.getByText('picker')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Meldungen' })).toBeNull();
  });

  it('opens the report a link names, though the reports were hidden', async () => {
    address = `forumPost=${LINKED_ID}`;
    const { container, flyTo } = renderOverlays();

    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByRole('link', { name: /Zaun ist kaputt/ })).toBeTruthy();
    expect(flyTo).toHaveBeenCalledWith(expect.objectContaining({ center: [SPOT[0], 46.51] }));
    expect(container.querySelectorAll('button').length).toBe(3);
    // the link shows them for this visit, the device keeps what the user chose
    expect(localStorage.getItem('conveniat:map-forum-layer')).toBeNull();
  });

  it('drops a pin where the map is pressed and lists the reports there first', () => {
    const { container, fire } = renderOverlays();
    fire('contextmenu', { lngLat, preventDefault: jest.fn() });

    expect(container.querySelector('[data-spot]')?.getAttribute('data-spot')).toBe('8.301/46.502');
    expect(onOpenSpot).toHaveBeenCalledWith({ coordinates: SPOT });

    const sheet = screen.getByRole('dialog', { name: 'Bei Infopoint' });
    expect(within(sheet).getByRole('heading', { name: '2 Meldungen hier' })).toBeTruthy();
    expect(
      within(sheet)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual([
      'Wasserhahn tropftOffen · 4 Personen betroffen',
      'Kabel liegt über dem WegIn Arbeit · 1 Person betroffen',
      'Problem melden',
      'Kernteam privat schreiben',
    ]);
    const hrefOf = (name: string): URL =>
      new URL(
        within(sheet).getByRole('link', { name }).getAttribute('href') ?? '',
        'http://localhost',
      );
    expect(hrefOf('Problem melden').pathname).toBe('/app/forum/new');
    expect(hrefOf('Problem melden').searchParams.get('annotation')).toBe('infopoint');
    expect(hrefOf('Problem melden').searchParams.get('private')).toBeNull();
    expect(hrefOf('Kernteam privat schreiben').searchParams.get('private')).toBe('1');

    fireEvent.click(within(sheet).getByRole('button', { name: 'Schliessen' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(container.querySelector('[data-spot]')).toBeNull();
  });

  it('says "Ich auch" to a report that is already there', async () => {
    const { fire } = renderOverlays();
    fire('contextmenu', { lngLat, preventDefault: jest.fn() });

    const [meToo] = screen.getAllByRole('button', { name: 'Ich auch' });
    if (meToo === undefined) throw new Error('no "Ich auch"');
    expect(meToo.getAttribute('aria-pressed')).toBe('false');

    openReports = openReports.map((post) =>
      post.id === 'tap' ? { ...post, likedByMe: true, likeCount: 5 } : post,
    );
    fireEvent.click(meToo);

    await waitFor(() => expect(meToo.getAttribute('aria-pressed')).toBe('true'));
    expect(toggleReaction).toHaveBeenCalledWith({ messageId: 'tap', emoji: '👍' });
    expect(screen.getByText('Offen · 5 Personen betroffen')).toBeTruthy();
  });

  it('keeps the sheet of a long touch open when the finger lifts', () => {
    jest.useFakeTimers();
    try {
      const { container, fire } = renderOverlays();
      // what the map does with a click: it opens the area under it, which takes the sheet's place
      const onMapClick = jest.fn();
      container.addEventListener('click', onMapClick);
      const canvas = document.createElement('canvas');
      container.append(canvas);
      const touch = { points: [{}], lngLat };

      fire('touchstart', touch);
      act(() => jest.advanceTimersByTime(500));
      // MapLibre's own long press, before the one of the page
      fire('contextmenu', { lngLat, preventDefault: jest.fn() });
      expect(screen.getByRole('dialog', { name: 'Bei Infopoint' })).toBeTruthy();
      act(() => jest.advanceTimersByTime(250));
      fire('touchend', touch);
      fireEvent.click(canvas);

      expect(onMapClick).not.toHaveBeenCalled();
      expect(screen.getByRole('dialog', { name: 'Bei Infopoint' })).toBeTruthy();
      expect(onOpenSpot).toHaveBeenCalledTimes(1);

      // the next tap is one on the map again, and so is a click after a right click
      fireEvent.click(canvas);
      expect(onMapClick).toHaveBeenCalledTimes(1);
      fire('contextmenu', { lngLat, preventDefault: jest.fn() });
      fireEvent.click(canvas);
      expect(onMapClick).toHaveBeenCalledTimes(2);
    } finally {
      jest.useRealTimers();
    }
  });

  it('takes a long touch as a press, but not one that moves the map', () => {
    jest.useFakeTimers();
    try {
      openReports = [];
      const { container, fire } = renderOverlays([]);
      const touch = { points: [{}], lngLat };

      fire('touchstart', touch);
      fire('touchmove', touch);
      act(() => jest.advanceTimersByTime(1000));
      expect(screen.queryByRole('dialog')).toBeNull();

      fire('touchstart', touch);
      act(() => jest.advanceTimersByTime(1000));
      const sheet = screen.getByRole('dialog', { name: 'Hier etwas melden' });
      expect(within(sheet).queryByRole('list')).toBeNull();
      expect(within(sheet).getByRole('link', { name: 'Problem melden' })).toBeTruthy();

      // the tap a browser makes of the lifted finger is not one on the map, the next one is
      const onMapClick = jest.fn();
      container.addEventListener('click', onMapClick);
      const canvas = document.createElement('canvas');
      container.append(canvas);
      fire('touchend', touch);
      fireEvent.click(canvas);
      expect(onMapClick).not.toHaveBeenCalled();
      fireEvent.click(canvas);
      expect(onMapClick).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });
});
