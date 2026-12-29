/**
 * @jest-environment jsdom
 */

import {
  MapLibreRenderer,
  MiniMapLibreRenderer,
} from '@/features/map/components/map-renderer-wrapper';
import { act, render, screen } from '@testing-library/react';
import type React from 'react';

jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));
// the `dynamic` of the App Router, which the bundler puts in this place
jest.mock('next/dynamic', () =>
  jest.requireActual<typeof import('next/dynamic')>('next/dist/shared/lib/app-dynamic'),
);
// the map itself never arrives, so what shows is the loading state
const mockNever = new Promise<never>(() => {});
jest.mock('@/features/map/components/maplibre-renderer/map-renderer', () => ({
  __esModule: true,
  default: (): never => jest.requireActual<typeof React>('react').use(mockNever),
}));
jest.mock('@/features/map/hooks/use-intersection-observer', () => ({
  useIntersectionObserver: (): boolean => true,
}));

const pose = { initialMapCenter: [8.3, 46.5] as [number, number], zoom: 14 };

describe('MapLibreRenderer while the map loads', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('says that the map is loading only once that takes longer than half a second', async () => {
    render(<MapLibreRenderer initialMapPose={pose} ceviLogoMarkers={[]} />);
    // the code is here, the map is not
    await act(async () => {});
    expect(screen.getByRole('status')).toHaveClass('bg-map-ground');
    expect(screen.queryByText('Karte wird geladen …')).toBeNull();

    act(() => jest.advanceTimersByTime(499));
    expect(screen.queryByText('Karte wird geladen …')).toBeNull();

    act(() => jest.advanceTimersByTime(1));
    expect(screen.getByText('Karte wird geladen …')).toBeTruthy();
  });

  it('shows the ground of a small map until it is there', async () => {
    const { container } = render(
      <MiniMapLibreRenderer initialMapPose={pose} ceviLogoMarkers={[]} />,
    );
    await act(async () => {});
    const [box] = container.children;
    expect(box?.firstElementChild).toHaveClass('bg-map-ground');
  });
});
