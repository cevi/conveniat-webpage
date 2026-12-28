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

const mockQueryFunction = jest.fn();
let mockHasProvider = true;
jest.mock('@/trpc/client', () => ({
  useTRPC: (): unknown => {
    if (!mockHasProvider) throw new Error('no provider');
    return {
      map: {
        getMapAnnotations: {
          queryOptions: (input: unknown, options: object): object => ({
            queryKey: ['annotations', input],
            queryFn: mockQueryFunction,
            ...options,
          }),
        },
      },
    };
  },
}));

import { CampMapBearingProvider } from '@/context/camp-map-bearing-context';
import type { ChatMessage } from '@/features/chat/api/types';
import { LocationMessage } from '@/features/chat/components/chat-view/message/location-message';
import { MessageBubble } from '@/features/chat/components/chat-view/message/message-bubble';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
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

const renderText = (text: string, cached: unknown = annotations): RenderResult => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  if (cached !== 'nothing') queryClient.setQueryData(['annotations', { locale: 'de' }], cached);
  return render(
    <QueryClientProvider client={queryClient}>
      <MessageBubble message={messageOf({ text })} isCurrentUser locale="de" showMeta />
    </QueryClientProvider>,
  );
};

beforeEach(() => {
  jest.clearAllMocks();
  mockHasWebGl = true;
  mockHasProvider = true;
  mockQueryFunction.mockImplementation(() => new Promise(() => {}));
  globalThis.IntersectionObserver = jest
    .fn()
    .mockImplementation((callback: (entries: { isIntersecting: boolean }[]) => void) => {
      reportOnScreen = (isIntersecting): void => act(() => callback([{ isIntersecting }]));
      return { observe: jest.fn(), disconnect: jest.fn() };
    });
});

describe('a message with a link to a place on the camp map', () => {
  it('shows the place as a card in front of the text, without the address and without a request', () => {
    const { container } = renderText(`Wir treffen uns um 14:00 hier: ${linkTo(MARKER_ID)}`);

    const card = screen.getByRole('link', { name: /Infopoint/ });
    expect(card.getAttribute('href')).toBe(`/app/map?locationId=${MARKER_ID}`);
    expect(card.textContent).toContain('Auf der Karte öffnen');
    expect(container.textContent).toContain('Wir treffen uns um 14:00 hier:');
    expect(container.textContent).not.toContain('https://');
    expect(mockQueryFunction).not.toHaveBeenCalled();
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
    render(
      <LocationMessage message={messageOf({ location: { latitude: 46.5, longitude: 8.3 } })} />,
      {
        wrapper: ({ children }: { children: React.ReactNode }) =>
          bearing === undefined ? (
            children
          ) : (
            <CampMapBearingProvider bearing={bearing}>{children}</CampMapBearingProvider>
          ),
      },
    );
    reportOnScreen?.(true);

    await waitFor(() => expect(mockMap).toHaveBeenCalledTimes(1));
    const [[options]] = mockMap.mock.calls as [[{ fitBoundsOptions: { bearing: number } }]];
    expect(options.fitBoundsOptions.bearing).toBe(bearing ?? 0);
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
    mockHasProvider = false;
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    renderText(`Hier: ${linkTo(MARKER_ID)}`);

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

describe('LocationMessage', () => {
  const location = messageOf({ location: { latitude: 46.5, longitude: 8.3 } }, 'LOCATION_MSG');

  it('shows the location as a card that opens it on a map outside the app', () => {
    render(<LocationMessage message={location} />);

    const card = screen.getByRole('link', { name: /Standort/ });
    expect(card.getAttribute('href')).toContain('mlat=46.5&mlon=8.3');
    expect(card.getAttribute('target')).toBe('_blank');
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
