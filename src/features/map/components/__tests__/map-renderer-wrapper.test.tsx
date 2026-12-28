/**
 * @jest-environment jsdom
 */

import { MapLibreRenderer } from '@/features/map/components/map-renderer-wrapper';
import { act, render, screen } from '@testing-library/react';
import type React from 'react';

jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));
// the map itself never arrives, so what shows is the loading state
jest.mock('next/dynamic', () => ({
  __esModule: true,
  default: (): unknown =>
    jest.requireActual<typeof React>('react').lazy(() => new Promise(() => {})),
}));
jest.mock('@/features/map/hooks/use-intersection-observer', () => ({
  useIntersectionObserver: (): boolean => true,
}));

describe('MapLibreRenderer while the map loads', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('says that the map is loading only once that takes longer than half a second', () => {
    render(
      <MapLibreRenderer
        initialMapPose={{ initialMapCenter: [8.3, 46.5], zoom: 14 }}
        ceviLogoMarkers={[]}
      />,
    );
    expect(screen.queryByText('Karte wird geladen …')).toBeNull();

    act(() => jest.advanceTimersByTime(499));
    expect(screen.queryByText('Karte wird geladen …')).toBeNull();

    act(() => jest.advanceTimersByTime(1));
    expect(screen.getByText('Karte wird geladen …')).toBeTruthy();
  });
});
