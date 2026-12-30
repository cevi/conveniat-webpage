/**
 * @jest-environment jsdom
 */

const mockMap = jest.fn();
const mockRemove = jest.fn();
const mockAddSource = jest.fn();
let mockHasWebGl = true;

jest.mock('maplibre-gl', () => ({
  Map: jest.fn().mockImplementation((options: unknown) => {
    if (!mockHasWebGl) throw new Error('Failed to initialize WebGL');
    mockMap(options);
    return {
      once: (_: string, listener: () => void): void => listener(),
      addSource: mockAddSource,
      addLayer: jest.fn(),
      getSource: jest.fn(),
      hasImage: (): boolean => true,
      project: ([x]: [number, number]): { x: number } => ({ x }),
      getCenter: (): object => ({ toArray: (): number[] => [8.3, 46.5] }),
      getContainer: (): object => ({ clientWidth: 300, clientHeight: 144 }),
      getBounds: (): object => ({
        getWest: (): number => 8.29,
        getEast: (): number => 8.32,
        getSouth: (): number => 46.49,
        getNorth: (): number => 46.52,
      }),
      remove: mockRemove,
    };
  }),
  LngLatBounds: jest.fn().mockImplementation(() => ({ extend: jest.fn() })),
  getVersion: (): string => '6.13.0',
  setWorkerUrl: jest.fn(),
}));
jest.mock('maplibre-gl/dist/maplibre-gl.css', () => ({}));
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));
jest.mock('@/config/environment-variables', () => ({
  environmentVariables: { NEXT_PUBLIC_APP_HOST_URL: 'https://conveniat27.ch' },
}));
jest.mock('@/features/chat/components/chat-view/message/chat-image', () => ({
  ChatImage: (): undefined => undefined,
}));
jest.mock('@/features/chat/components/chat-view/message/image-message', () => ({
  ImageMessage: (): undefined => undefined,
}));

jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);

import { CampMapBearingProvider } from '@/context/camp-map-bearing-context';
import type { ChatMessage } from '@/features/chat/api/types';
import { LocationMessage } from '@/features/chat/components/chat-view/message/location-message';
import { MessageBubble } from '@/features/chat/components/chat-view/message/message-bubble';
import {
  createTestTrpc,
  testTrpcError,
  type ProcedureHandler,
  type TestTrpc,
} from '@/trpc/test-trpc';
import { act, render, screen, waitFor, type RenderResult } from '@testing-library/react';
import type React from 'react';

const MARKER_ID = '6650c1f2a9e47d0013b8a5e4';
const AREA_ID = '6650c1f2a9e47d0013b8a5e5';
const linkTo = (id: string): string => `https://conveniat27.ch/app/map?locationId=${id}`;

const annotations = {
  campMapAnnotationPoints: [
    {
      id: MARKER_ID,
      title: 'Infopoint',
      geometry: { coordinates: [8.3, 46.5] },
      quartier: { name: 'Quartier 5 - Greif', number: 5, rufname: 'Greif' },
    },
  ],
  campMapAnnotationPolygons: [
    {
      id: AREA_ID,
      title: 'Bar',
      geometry: {
        coordinates: [
          [8.3, 46.5],
          [8.31, 46.5],
          [8.31, 46.51],
        ],
      },
    },
  ],
};

const messageOf = (messagePayload: unknown, type = 'TEXT_MSG'): ChatMessage =>
  ({
    id: 'message',
    createdAt: new Date(2027, 6, 26, 13, 21),
    messagePayload,
    status: 'STORED',
    type,
  }) as unknown as ChatMessage;

/** The cards tell the observer who they are; the test decides what is on the screen. */
let reportOnScreen: ((isIntersecting: boolean) => void) | undefined;

const neverAnswers = (): Promise<never> => new Promise(() => {});
let testTrpc: TestTrpc;

/** Draws a message; `stored` is what the device holds, `handlers` what the server answers. */
const renderMessage = (
  payload: unknown,
  {
    stored = {},
    handlers = {},
  }: {
    stored?: { places?: unknown; blocks?: unknown; shifts?: unknown };
    handlers?: Record<string, ProcedureHandler>;
  } = {},
): RenderResult => {
  testTrpc = createTestTrpc({
    'map.getMapAnnotations': neverAnswers,
    'schedule.getScheduleEntries': neverAnswers,
    'schedule.getHelperShift': neverAnswers,
    ...handlers,
  });
  const { trpc, queryClient } = testTrpc;
  const store = (queryKey: readonly unknown[], data: unknown): void => {
    // stored so long ago that a query asks again
    if (data !== undefined) queryClient.setQueryData(queryKey, data, { updatedAt: 1 });
  };
  store(trpc.map.getMapAnnotations.queryKey({ locale: 'de' }), stored.places);
  store(trpc.schedule.getScheduleEntries.queryKey(), stored.blocks);
  store(trpc.schedule.getHelperShifts.queryKey(), stored.shifts);
  return render(
    <MessageBubble
      message={messageOf(typeof payload === 'string' ? { text: payload } : payload)}
      isCurrentUser
      locale="de"
      showMeta
    />,
    { wrapper: testTrpc.wrapper },
  );
};

const renderText = (text: string, places: unknown = annotations): RenderResult =>
  renderMessage(text, { stored: { places: places === 'nothing' ? undefined : places } });

beforeEach(() => {
  jest.clearAllMocks();
  mockHasWebGl = true;
  globalThis.IntersectionObserver = jest
    .fn()
    .mockImplementation((callback: (entries: { isIntersecting: boolean }[]) => void) => {
      reportOnScreen = (isIntersecting): void => act(() => callback([{ isIntersecting }]));
      return { observe: jest.fn(), disconnect: jest.fn() };
    });
});

const landmark = (id: string): object => ({
  id,
  title: id,
  icon: 'Stage',
  importance: 'high',
  geometry: { coordinates: [8.3, 46.5] },
});

const pinOnMap = (container: HTMLElement): Element | null =>
  container.querySelector('svg[viewBox="-2 -2 28 36"]');

describe('a message with a link to a place on the camp map', () => {
  it('shows the place as a card below the text, without the address and without a request', () => {
    const { container } = renderText(`Wir treffen uns um 14:00 hier: ${linkTo(MARKER_ID)}`);

    const card = screen.getByRole('link', { name: /Infopoint/ });
    expect(card.getAttribute('href')).toBe(`/app/map?locationId=${MARKER_ID}`);
    expect(card.textContent).toContain('Auf der Karte öffnen');
    expect(container.textContent).toContain('Wir treffen uns um 14:00 hier:');
    expect(container.textContent).not.toContain('https://');
    expect(testTrpc.calls).toEqual([]);
  });

  it('holds a map only while the card is on the screen', async () => {
    renderText(linkTo(MARKER_ID));
    expect(mockMap).not.toHaveBeenCalled();

    reportOnScreen?.(true);
    await waitFor(() => expect(mockMap).toHaveBeenCalledTimes(1));
    expect(mockMap.mock.calls[0]).toEqual([
      expect.objectContaining({ style: '/vector-map/camp_style.json', interactive: false }),
    ]);
    expect(mockAddSource).not.toHaveBeenCalled();

    reportOnScreen?.(false);
    expect(mockRemove).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['turned like the Karte in the app', 53],
    ['north up where nothing says how the Karte lies', undefined],
  ])('shows the map %s', async (_, bearing) => {
    const { wrapper: TrpcProvider } = createTestTrpc({ 'map.getMapAnnotations': neverAnswers });
    render(
      <LocationMessage message={messageOf({ location: { latitude: 46.5, longitude: 8.3 } })} />,
      {
        wrapper: ({ children }: { children: React.ReactNode }) => (
          <TrpcProvider>
            {bearing === undefined ? (
              children
            ) : (
              <CampMapBearingProvider bearing={bearing}>{children}</CampMapBearingProvider>
            )}
          </TrpcProvider>
        ),
      },
    );
    reportOnScreen?.(true);

    await waitFor(() => expect(mockMap).toHaveBeenCalledTimes(1));
    const [[options]] = mockMap.mock.calls as [[{ fitBoundsOptions: { bearing: number } }]];
    expect(options.fitBoundsOptions.bearing).toBe(bearing ?? 0);
  });

  it('shows the landmarks around the place, and not the place itself a second time', async () => {
    renderText(linkTo(MARKER_ID), {
      campMapAnnotationPoints: [landmark(MARKER_ID), landmark('stage'), landmark('info')],
      campMapAnnotationPolygons: [],
    });
    reportOnScreen?.(true);

    await waitFor(() => expect(mockAddSource).toHaveBeenCalledTimes(1));
    const [[, source]] = mockAddSource.mock.calls as [
      [string, { data: { features: { properties: { role: string } }[] } }],
    ];
    const roles = source.data.features.map(({ properties }) => properties.role);
    expect(roles.filter((role) => role === 'landmark')).toHaveLength(2);
  });

  it('marks a marker with a pin and an area with its outline and name alone', async () => {
    const marker = renderText(linkTo(MARKER_ID));
    expect(pinOnMap(marker.container)).not.toBeNull();
    marker.unmount();

    const area = renderText(linkTo(AREA_ID));
    reportOnScreen?.(true);
    // on the map and below it
    await waitFor(() => expect(screen.getAllByText('Bar')).toHaveLength(2));
    expect(pinOnMap(area.container)).toBeNull();
  });

  it('draws the outline of an area', async () => {
    renderText(linkTo(AREA_ID));
    expect(screen.getByRole('link', { name: /Bar/ })).toBeTruthy();

    reportOnScreen?.(true);
    await waitFor(() => expect(mockAddSource).toHaveBeenCalledTimes(1));
    const ring = annotations.campMapAnnotationPolygons[0]?.geometry.coordinates ?? [];
    const [[, source]] = mockAddSource.mock.calls as [
      [string, { data: { geometry: { coordinates: unknown } } }],
    ];
    expect(source.data.geometry.coordinates).toEqual([[...ring, ring[0]]]);
  });

  it.each([
    ['a deleted place', 'deleted', annotations],
    ['places not loaded yet', MARKER_ID, 'nothing'],
    ['an unreadable copy on the device', MARKER_ID, { campMapAnnotationPoints: 'x' }],
    [
      'a place without a position',
      MARKER_ID,
      { campMapAnnotationPoints: [{ id: MARKER_ID, title: 'Infopoint' }] },
    ],
  ])('keeps the link for %s', (_, id, cached) => {
    renderText(`Hier: ${linkTo(id)}`, cached);

    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(1);
    expect(links[0]?.textContent).toBe(linkTo(id));
  });

  it('keeps the link where the places cannot be read at all', () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    // no client was created for this test, so reading the cache throws
    render(
      <MessageBubble
        message={messageOf({ text: `Hier: ${linkTo(MARKER_ID)}` })}
        isCurrentUser
        locale="de"
        showMeta
      />,
    );

    expect(screen.getByRole('link').textContent).toBe(linkTo(MARKER_ID));
    errorSpy.mockRestore();
  });

  it('still leads to the Karte on a device that cannot draw a map', async () => {
    mockHasWebGl = false;
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    renderText(linkTo(MARKER_ID));
    reportOnScreen?.(true);

    await screen.findByText('Die Karte kann auf diesem Gerät nicht angezeigt werden.');
    expect(screen.getByRole('link').getAttribute('href')).toBe(`/app/map?locationId=${MARKER_ID}`);
    warnSpy.mockRestore();
  });
});

const BLOCK_ID = '6650c1f2a9e47d0013b8a5e6';
const SHIFT_ID = '6650c1f2a9e47d0013b8a5e7';
const blockLink = `https://conveniat27.ch/app/schedule?id=${BLOCK_ID}`;
const shiftLink = `https://conveniat27.ch/app/helper-portal?id=${SHIFT_ID}`;

const blockAt = (time: string): object => ({
  id: BLOCK_ID,
  title: 'Turnierformen',
  timeslot: { date: '2027-07-27T10:00:00.000Z', time },
  location: { id: MARKER_ID, title: 'Spielwiese Mitte' },
});
const shift = {
  id: SHIFT_ID,
  title: 'Bühne aufbauen',
  meetingPoint: 'Bühne, Seite Materialzelt',
  timeslot: { date: '2027-07-28T10:00:00.000Z', time: '09:00 - 12:00' },
};

describe('a message with a link to a programme block or a shift', () => {
  it('shows the block with its day, time and place below the text', () => {
    const { container } = renderMessage(`Das Turnier beginnt später.\n${blockLink}`, {
      stored: { blocks: [blockAt('14:15 - 15:45')] },
    });

    const card = screen.getByRole('link', { name: /Turnierformen/ });
    expect(card.getAttribute('href')).toBe(`/app/schedule?id=${BLOCK_ID}`);
    expect(card.textContent).toContain('Di, 27. Juli · 14:15–15:45');
    expect(card.textContent).toContain('Spielwiese Mitte');
    expect(container.textContent).toMatch(/^Das Turnier beginnt später\.Turnierformen/);
    expect(container.textContent).not.toContain('https://');
  });

  it.each([
    ['a marker', { annotationType: 'marker', geometry: [8.3, 46.5] }, false],
    [
      'an area',
      {
        annotationType: 'polygon',
        geometry: [8.3, 46.5],
        polygonCoordinates: [
          { longitude: 8.3, latitude: 46.5 },
          { longitude: 8.31, latitude: 46.5 },
          { longitude: 8.31, latitude: 46.51 },
        ],
      },
      true,
    ],
  ])('shows where the block takes place on the map, for %s', async (_, position, isArea) => {
    const location = { id: MARKER_ID, title: 'Spielwiese Mitte', ...position };
    renderMessage(blockLink, {
      stored: { blocks: [{ ...blockAt('14:15 - 15:45'), location }] },
    });
    reportOnScreen?.(true);

    await waitFor(() => expect(mockMap).toHaveBeenCalledTimes(1));
    expect(mockAddSource).toHaveBeenCalledTimes(isArea ? 1 : 0);
    const card = screen.getByRole('link', { name: /Turnierformen/ });
    expect(card.getAttribute('href')).toBe(`/app/schedule?id=${BLOCK_ID}`);
    expect(card.textContent).toContain('Di, 27. Juli · 14:15–15:45');
    expect(card.textContent).not.toContain('Auf der Karte öffnen');
  });

  it('shows the block without a map on a device that cannot draw one', async () => {
    mockHasWebGl = false;
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const location = { id: MARKER_ID, title: 'Spielwiese Mitte', geometry: [8.3, 46.5] };
    renderMessage(blockLink, {
      stored: { blocks: [{ ...blockAt('14:15 - 15:45'), location }] },
    });
    reportOnScreen?.(true);

    await waitFor(() => expect(screen.queryByText('© swisstopo')).toBeNull());
    expect(screen.getByRole('link', { name: /Turnierformen/ })).toBeTruthy();
    warnSpy.mockRestore();
  });

  it('shows the new time of a block that was moved after the phone stored it', async () => {
    renderMessage(blockLink, {
      stored: { blocks: [blockAt('14:15 - 15:45')] },
      handlers: { 'schedule.getScheduleEntries': () => [blockAt('14:45 - 16:15')] },
    });
    expect(screen.getByText('Di, 27. Juli · 14:15–15:45')).toBeTruthy();
    expect(await screen.findByText('Di, 27. Juli · 14:45–16:15')).toBeTruthy();
  });

  it('shows a shift that only the server knows, as a full one is missing in the list', async () => {
    renderMessage(shiftLink, {
      stored: { shifts: [] },
      handlers: { 'schedule.getHelperShift': () => shift },
    });

    const card = await screen.findByRole('link', { name: /Bühne aufbauen/ });
    expect(card.getAttribute('href')).toBe(`/app/helper-portal?id=${SHIFT_ID}`);
    expect(card.textContent).toContain('Mi, 28. Juli · 09:00–12:00');
    expect(card.textContent).toContain('Bühne, Seite Materialzelt');
  });

  it('shows the shift of the stored list while the server does not answer', () => {
    renderMessage(shiftLink, { stored: { shifts: [shift] } });
    expect(screen.getByRole('link', { name: /Bühne aufbauen/ })).toBeTruthy();
  });

  it('lists several targets as rows, in the order of the text', () => {
    renderMessage(`${shiftLink} ${blockLink} ${linkTo(MARKER_ID)}`, {
      stored: { places: annotations, blocks: [blockAt('14:15 - 15:45')], shifts: [shift] },
    });
    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      `/app/helper-portal?id=${SHIFT_ID}`,
      `/app/schedule?id=${BLOCK_ID}`,
      `/app/map?locationId=${MARKER_ID}`,
    ]);
  });

  it('keeps the link of a deleted shift', async () => {
    renderMessage(shiftLink, { handlers: { 'schedule.getHelperShift': () => null } });
    await waitFor(() => expect(testTrpc.queryClient.isFetching()).toBe(0));
    expect(screen.getByRole('link').textContent).toBe(shiftLink);
  });

  it('never asks the server for a shift whose id is not one', () => {
    renderMessage('https://conveniat27.ch/app/helper-portal?id=abc');
    expect(testTrpc.calls).toEqual([]);
    expect(screen.getByRole('link').textContent).toContain('id=abc');
  });
});

const announcementOf = (...targets: unknown[]): unknown => ({
  de: { text: '*Turnier*\n\nEs beginnt später.', targets },
});

describe('an announcement with a target', () => {
  const HOUR = 60 * 60 * 1000;
  const slot = { date: '2027-07-27T10:00:00.000Z', time: '14:15 - 15:45' };
  const blockTarget = {
    kind: 'block',
    id: BLOCK_ID,
    title: 'Turnierformen',
    ...slot,
    place: 'Spielwiese Mitte',
    placeId: MARKER_ID,
  };
  const sentAt = messageOf({}).createdAt.getTime();

  afterEach(() => jest.restoreAllMocks());

  it('shows the copy of the announcement on a phone that has no programme', () => {
    renderMessage(announcementOf(blockTarget));

    const card = screen.getByRole('link', { name: /Turnierformen/ });
    expect(card.getAttribute('href')).toBe(`/app/schedule?id=${BLOCK_ID}`);
    expect(card.textContent).toContain('Di, 27. Juli · 14:15–15:45');
    expect(card.textContent).toContain('Spielwiese Mitte');
    expect(card.textContent).not.toContain('Seither geändert');
  });

  it('shows the new time of a moved block, and that it changed', async () => {
    renderMessage(announcementOf(blockTarget), {
      handlers: { 'schedule.getScheduleEntries': () => [blockAt('14:45 - 16:15')] },
    });

    await screen.findByText('Seither geändert');
    expect(screen.getByText('Di, 27. Juli · 14:45–16:15')).toBeTruthy();
  });

  it('says nothing about a change while the block is what it was', async () => {
    renderMessage(announcementOf(blockTarget), {
      handlers: { 'schedule.getScheduleEntries': () => [blockAt('14:15 - 15:45')] },
    });

    await waitFor(() => expect(testTrpc.queryClient.isFetching()).toBe(0));
    expect(screen.queryByText('Seither geändert')).toBeNull();
  });

  it('says that a target was deleted, and leads nowhere', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(sentAt + HOUR);
    renderMessage(
      announcementOf({ kind: 'shift', id: SHIFT_ID, title: 'Bühne aufbauen', ...slot }),
      { handlers: { 'schedule.getHelperShift': () => null } },
    );

    await screen.findByText('Diesen Schichteinsatz gibt es nicht mehr.');
    expect(screen.getByText('Bühne aufbauen')).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('does not take a target for deleted that the list may not have yet', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(sentAt + 1000);
    renderMessage(announcementOf(blockTarget), {
      handlers: { 'schedule.getScheduleEntries': () => [] },
    });

    await waitFor(() => expect(testTrpc.queryClient.isFetching()).toBe(0));
    expect(screen.getByRole('link', { name: /Turnierformen/ })).toBeTruthy();
  });

  it('shows a block once that the text links to as well', () => {
    renderMessage({ de: { text: `Hier: ${blockLink}`, targets: [blockTarget] } });
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });

  it('leads to a page of the website, and ignores what it cannot read', () => {
    renderMessage(
      announcementOf({ kind: 'page', id: 'p', title: 'Merkblatt', path: '/merkblatt' }, 'x', {
        kind: 'new-kind',
        id: 'n',
        title: 'Neu',
      }),
    );
    expect(screen.getByRole('link').getAttribute('href')).toBe('/merkblatt');
    expect(testTrpc.calls).toEqual([]);
  });
});

/** The bubble of an own message. */
const bubbleOf = (container: HTMLElement): Element | null =>
  container.querySelector('.bg-conveniat-green');

describe('where a card stands', () => {
  it('is below the bubble and not in it', () => {
    const { container } = renderText(`Wir treffen uns hier: ${linkTo(MARKER_ID)}`);

    expect(bubbleOf(container)?.textContent).toContain('Wir treffen uns hier:');
    expect(bubbleOf(container)?.contains(screen.getByRole('link'))).toBe(false);
  });

  it('is alone when the message is only the link', () => {
    const { container } = renderText(linkTo(MARKER_ID));

    expect(screen.getByRole('link', { name: /Infopoint/ })).toBeTruthy();
    expect(bubbleOf(container)).toBeNull();
  });

  it('puts the quote and the status of a reply that is only a link on the page, without a bubble', () => {
    const { container, rerender } = renderText('Hallo');
    testTrpc.queryClient.setQueryData(
      testTrpc.trpc.map.getMapAnnotations.queryKey({ locale: 'de' }),
      annotations as never,
    );
    rerender(
      <MessageBubble
        message={messageOf({ text: linkTo(MARKER_ID) })}
        isCurrentUser
        locale="de"
        showMeta
        renderQuote={(isOnBrand) => <p>{isOnBrand ? 'Zitat auf Grün' : 'Zitat auf der Seite'}</p>}
        renderStatus={(isOnBrand) => (isOnBrand ? 'auf Grün' : 'unter der Karte')}
      />,
    );

    expect(bubbleOf(container)).toBeNull();
    expect(container.textContent).toContain('Zitat auf der Seite');
    expect(container.textContent).toContain('unter der Karte');
  });
});

describe('LocationMessage', () => {
  const location = messageOf({ location: { latitude: 46.5, longitude: 8.3 } }, 'LOCATION_MSG');

  it('shows the location as a card that opens it on the Karte', () => {
    render(<LocationMessage message={location} />);

    const card = screen.getByRole('link', { name: /Standort/ });
    expect(card.getAttribute('href')).toBe('/app/map?position=46.500000,8.300000');
    expect(card.getAttribute('target')).toBeNull();
  });

  it('keeps the coordinates readable on a device that cannot draw a map', async () => {
    mockHasWebGl = false;
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    render(<LocationMessage message={location} />);
    reportOnScreen?.(true);

    expect(await screen.findByText('46.50000, 8.30000')).toBeTruthy();
    // one link, not one inside another
    expect(screen.getByRole('link').textContent).toBe('In Karten-App öffnen');
    warnSpy.mockRestore();
  });
});

describe('an announcement with a forum post', () => {
  const POST_ID = '3f0c1c1e-8a55-4c39-9d53-0f0a4b8f2f11';
  const announcement = { de: { text: '*Regen*\n\nLest die Antwort.', forumPost: POST_ID } };
  const post = {
    id: POST_ID,
    title: 'Findet der Ritterkampf bei Regen statt?',
    topicName: 'Programm',
    status: 'OPEN',
    kind: 'QUESTION',
    answered: false,
  };
  const renderPost = (handler: ProcedureHandler): RenderResult =>
    renderMessage(announcement, { handlers: { 'forum.getForumPost': handler } });

  it('shows the title, the topic and that the question is answered', async () => {
    renderPost(() => ({ ...post, answered: true }));

    const card = await screen.findByRole('link', { name: /Ritterkampf/ });
    expect(card.getAttribute('href')).toBe(`/app/forum/${POST_ID}`);
    expect(card.textContent).toContain('Forum · Programm');
    expect(card.textContent).toContain('Beantwortet');
  });

  it.each([
    ['In Arbeit', { kind: 'PROBLEM', status: 'IN_PROGRESS' }],
    ['Erledigt', { kind: 'PROBLEM', status: 'DONE' }],
  ])('shows that a problem is %s', async (label, state) => {
    renderPost(() => ({ ...post, ...state }));
    expect(await screen.findByText(label)).toBeTruthy();
  });

  it('leads to the post while the phone does not know it yet', () => {
    renderPost(neverAnswers);
    const card = screen.getByRole('link', { name: /Beitrag im Forum/ });
    expect(card.getAttribute('href')).toBe(`/app/forum/${POST_ID}`);
  });

  it.each([
    [
      'the reader may not see or that is gone',
      (): never => {
        throw testTrpcError('NOT_FOUND', { reason: 'postGone' });
      },
    ],
    ['a moderator deleted', (): unknown => ({ ...post, removal: { kind: 'DELETED' } })],
  ])('names no title and leads nowhere for a post %s', async (_, handler) => {
    renderPost(handler);
    expect(await screen.findByText('Er wurde gelöscht, oder du siehst ihn nicht.')).toBeTruthy();
    expect(screen.queryByText(post.title)).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
  });
});
