/**
 * @jest-environment jsdom
 */

import { AnnotationDetailsDrawer } from '@/features/map/components/map-annotations/annotation-details-drawer';
import type { CampMapAnnotationPoint } from '@/features/map/types/types';
import { ANNOTATION_DRAWER_ATTRIBUTE } from '@/features/map/utils/annotation-focus';
import { createTestTrpc } from '@/trpc/test-trpc';
import type { Locale } from '@/types/types';
import { fireEvent, render, screen } from '@testing-library/react';

jest.mock('@/config/environment-variables', () => ({
  environmentVariables: { NEXT_PUBLIC_APP_HOST_URL: 'https://conveniat27.ch' },
}));
// ESM only, and this test has no map to show the way on
jest.mock('maplibre-gl', () => ({}));
jest.mock('@/hooks/use-star', () => ({
  useStar: (): object => ({ isStarred: (): boolean => false, toggleStar: jest.fn() }),
}));
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));
jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);
jest.mock('@/features/map/components/map-annotations/sections/description-section', () => ({
  AnnotationDescriptionSection: (): string => 'Beschreibung',
}));
jest.mock('next-auth/react', () => ({ useSession: jest.fn() }));
// reporting a problem from here is tested in `report-at-place.test.tsx`
jest.mock('@/features/map/hooks/use-forum-access', () => ({ useForumAccess: (): string => 'off' }));

const tent = {
  id: 'tent',
  title: 'Verpflegungszelt',
  openingHours: [{ id: 'daily', time: '07:00 - 20:00' }],
  images: [],
  geometry: { coordinates: [8.301, 46.502] },
  quartier: { name: 'Quartier 5 - Greif', number: 5, rufname: 'Greif' },
} as unknown as CampMapAnnotationPoint;

const block = (id: string, title: string, time: string): object => ({
  id,
  title,
  kind: 'program',
  location: { id: 'tent' },
  timeslot: { date: '2027-07-26T00:00:00.000Z', time },
});

const openPlace = (
  annotation: CampMapAnnotationPoint = tent,
  locale: Locale = 'de',
): { closeDrawer: jest.Mock } => {
  const schedule = [
    block('lunch', 'Mittagessen', '12:00 - 13:30'),
    block('dinner', 'Abendessen', '18:00 - 19:30'),
  ];
  const { trpc, queryClient, wrapper } = createTestTrpc({
    'schedule.getScheduleEntries': () => schedule,
    'schedule.getMyQuartiere': () => [],
  });
  queryClient.setQueryData(trpc.schedule.getScheduleEntries.queryKey(), schedule as never);
  queryClient.setQueryData(trpc.schedule.getMyQuartiere.queryKey(), [] as never);
  const closeDrawer = jest.fn();
  render(
    <AnnotationDetailsDrawer closeDrawer={closeDrawer} annotation={annotation} locale={locale} />,
    { wrapper },
  );
  return { closeDrawer };
};

/** A window as wide as a desktop, as the desktop check reads it. */
const onDesktop = (): void => {
  Object.defineProperty(globalThis, 'matchMedia', {
    configurable: true,
    value: (query: string) => ({
      matches: query === '(min-width: 1280px)',
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      addListener: jest.fn(),
    }),
  });
};

describe('AnnotationDetailsDrawer', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2027-07-26T12:34:00+02:00') });
  });

  afterEach(() => {
    jest.useRealTimers();
    Reflect.deleteProperty(globalThis, 'matchMedia');
  });

  it('shows the place at a glance: its Quartier, whether it is open, and what to do', () => {
    openPlace();

    const sheet = screen.getByRole('dialog', { name: 'Verpflegungszelt' });
    expect(sheet).toHaveTextContent('Q5 Greif');
    expect(sheet).toHaveTextContent('Jetzt geöffnet · bis 20:00');
    expect(screen.getByRole('button', { name: 'Weg anzeigen' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Favorit' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.getByRole('button', { name: 'Teilen' })).toBeInTheDocument();
  });

  it.each([
    ['de', '21:00', 'Geschlossen · öffnet Di 07:00'],
    ['en', '12:34', 'Open now · until 20:00'],
    ['fr', '12:34', 'Ouvert · jusqu’à 20:00'],
  ] as const)('says in %s at %s: %s', (locale, time, expected) => {
    jest.setSystemTime(new Date(`2027-07-26T${time}:00+02:00`));
    openPlace(tent, locale);
    expect(screen.getByRole('dialog')).toHaveTextContent(expected);
  });

  it('claims nothing about a place without opening hours', () => {
    openPlace({ ...tent, openingHours: [] });
    expect(screen.getByRole('dialog')).not.toHaveTextContent(/geöffnet|Geschlossen/);
  });

  it('leads with the block that runs now and lists only the others', () => {
    openPlace();
    expect(screen.getByRole('link', { name: /Läuft · Mittagessen/ })).toHaveAttribute(
      'href',
      '/app/schedule?date=2027-07-26&id=lunch',
    );
    expect(screen.getAllByText(/Mittagessen/)).toHaveLength(1);
    expect(screen.getByRole('link', { name: /Heute.*Abendessen/ })).toBeInTheDocument();
  });

  it('closes with Escape', () => {
    const { closeDrawer } = openPlace();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(closeDrawer).toHaveBeenCalledTimes(1);
  });

  it('is a sheet at its peek on a phone, which the map can measure', () => {
    openPlace();
    const area = document.querySelector<HTMLElement>(`[${ANNOTATION_DRAWER_ATTRIBUTE}]`);
    expect(area?.style.height).toBe('min(var(--sheet-peek, 236px), 45dvh)');
    expect(screen.getByRole('button', { name: 'Mehr anzeigen' })).toBeInTheDocument();
  });

  it('is a panel on the left on a desktop, with the same content', () => {
    onDesktop();
    openPlace();
    const area = document.querySelector<HTMLElement>(`[${ANNOTATION_DRAWER_ATTRIBUTE}]`);
    expect(area).toHaveClass('left-0', 'w-[380px]');
    expect(area?.style.height).toBe('');
    expect(screen.queryByRole('button', { name: 'Mehr anzeigen' })).toBeNull();
    expect(screen.getByRole('dialog')).toHaveTextContent('Jetzt geöffnet · bis 20:00');
    expect(screen.getByRole('button', { name: 'Weg anzeigen' })).toBeInTheDocument();
  });
});
