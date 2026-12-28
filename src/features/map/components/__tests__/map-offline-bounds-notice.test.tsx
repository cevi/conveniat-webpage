/**
 * @jest-environment jsdom
 */

import { MapOfflineBoundsNotice } from '@/features/map/components/map-offline-bounds-notice';
import { MapContextProvider } from '@/features/map/components/maplibre-renderer/map-context-provider';
import type { InitialMapPose } from '@/features/map/types/types';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { Map as MapLibre } from 'maplibre-gl';
import type React from 'react';

let mockIsOnline = false;
jest.mock('@/hooks/use-online-status', () => ({ useOnlineStatus: (): boolean => mockIsOnline }));
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));

const pose: InitialMapPose = {
  initialMapCenter: [8.301_211, 46.502_822],
  zoom: 14.7,
  bearing: 53,
};
const noticeText = 'Offline ist nur der Lagerplatz verfügbar';

/** A map that only knows its centre; a flight arrives at once. */
const createFakeMap = (): {
  map: MapLibre;
  flyTo: jest.Mock;
  panTo: (center: [number, number]) => void;
} => {
  let [lng, lat] = pose.initialMapCenter;
  const listeners = new Set<() => void>();
  const panTo = (center: [number, number]): void => {
    [lng, lat] = center;
    for (const listener of listeners) listener();
  };
  const flyTo = jest.fn(({ center }: { center: [number, number] }) => panTo(center));
  const map = {
    getCenter: () => ({ lng, lat }),
    on: (_type: 'moveend', listener: () => void) => listeners.add(listener),
    off: (_type: 'moveend', listener: () => void) => listeners.delete(listener),
    flyTo,
  } as unknown as MapLibre;
  return { map, flyTo, panTo };
};

const Notice: React.FC<{ map: MapLibre }> = ({ map }) => (
  <MapContextProvider map={map}>
    <MapOfflineBoundsNotice initialMapPose={pose} />
  </MapContextProvider>
);

describe('MapOfflineBoundsNotice', () => {
  beforeEach(() => {
    mockIsOnline = false;
  });

  it('shows once the map is moved off the Lagerplatz offline, and leads back to it', () => {
    const { map, flyTo, panTo } = createFakeMap();
    render(<Notice map={map} />);
    expect(screen.queryByText(noticeText)).toBeNull();

    act(() => panTo([8.4, 46.6]));
    expect(screen.getByText(noticeText)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Zurück zum Lagerplatz' }));
    expect(flyTo).toHaveBeenCalledWith({ center: pose.initialMapCenter, zoom: 14.7, bearing: 53 });
    expect(screen.queryByText(noticeText)).toBeNull();
  });

  it('stays away online, and shows when the connection is lost out there', () => {
    mockIsOnline = true;
    const { map, panTo } = createFakeMap();
    const { rerender } = render(<Notice map={map} />);
    act(() => panTo([8.4, 46.6]));
    expect(screen.queryByText(noticeText)).toBeNull();

    mockIsOnline = false;
    rerender(<Notice map={map} />);
    expect(screen.getByText(noticeText)).toBeTruthy();
  });
});
