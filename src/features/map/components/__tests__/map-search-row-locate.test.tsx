/**
 * @jest-environment jsdom
 */

import type { UnavailableQuery } from '@/components/ui/query-unavailable';
import { MapSearchRow } from '@/features/map/components/map-search-row';
import { MapContextProvider } from '@/features/map/components/maplibre-renderer/map-context-provider';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { Map as MapLibre } from 'maplibre-gl';

jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));

// MapLibre's bundle does not load under Jest. The stand-in keeps the states of its control the
// hook relies on: it moves the map before it reports a position, a user moving the map ends the
// following but not the reports, a refusal switches it off, and any other error leaves it on.
const mockMoveToUser = jest.fn();
jest.mock('maplibre-gl', () => ({
  LngLatBounds: class {},
  GeolocateControl: class {
    listeners = new Map<string, (event: unknown) => void>();
    watchState: 'off' | 'following' | 'background' = 'off';
    lastPosition: unknown;

    _updateCamera = (position: unknown): void => {
      mockMoveToUser(position);
    };

    on(type: string, listener: (event: unknown) => void): void {
      this.listeners.set(type, listener);
    }

    fire(type: string, event: unknown = {}): void {
      this.listeners.get(type)?.(event);
    }

    trigger(): boolean {
      if (this.watchState === 'following') {
        this.watchState = 'off';
        this.fire('trackuserlocationend');
        return true;
      }
      const wasInBackground = this.watchState === 'background';
      this.watchState = 'following';
      if (wasInBackground) this._updateCamera(this.lastPosition);
      this.fire('trackuserlocationstart');
      if (wasInBackground) this.fire('userlocationfocus');
      return true;
    }

    succeed(longitude: number, latitude: number): void {
      const position = { coords: { longitude, latitude } };
      this.lastPosition = position;
      if (this.watchState === 'following') this._updateCamera(position);
      this.fire('geolocate', position);
    }

    fail(code: number): void {
      if (code === 1) this.watchState = 'off';
      this.fire('error', { code });
    }

    pan(): void {
      this.watchState = 'background';
      this.fire('trackuserlocationend');
    }
  },
}));

interface FakeControl {
  trigger: () => boolean;
  watchState: string;
  succeed: (longitude: number, latitude: number) => void;
  fail: (code: number) => void;
  pan: () => void;
}
let addedControl: FakeControl | undefined;

const control = (): FakeControl => {
  if (addedControl === undefined) throw new Error('the map has no locate control');
  return addedControl;
};

const map = {
  addControl: (added: unknown): void => {
    addedControl = added as FakeControl;
  },
  hasControl: (): boolean => false,
  getContainer: (): HTMLElement => document.body,
} as unknown as MapLibre;

// jsdom has no layout to observe
globalThis.ResizeObserver = class {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
};

const PERMISSION_DENIED = 1;
const POSITION_UNAVAILABLE = 2;
const deniedTitle = 'Dein Standort ist blockiert';
const unavailableTitle = 'Dein Standort ist gerade nicht verfügbar';
const farTitle = 'Du bist 99 km vom Lagerplatz entfernt';

const locateButton = (): HTMLElement => screen.getByRole('button', { name: 'Mein Standort' });
const dismiss = (): void => {
  fireEvent.click(screen.getByRole('button', { name: 'Hinweis schliessen' }));
};

const loaded: UnavailableQuery = {
  data: { campMapAnnotationPoints: [], campMapAnnotationPolygons: [] },
  isLoading: false,
  isPaused: false,
  isPending: false,
  isError: false,
  errorUpdateCount: 0,
  isFetching: false,
  refetch: jest.fn(),
};

describe('MapSearchRow locating the user', () => {
  beforeEach(() => {
    mockMoveToUser.mockClear();
    Object.defineProperty(navigator, 'geolocation', { value: {}, configurable: true });
    render(
      <MapContextProvider map={map}>
        <MapSearchRow
          value=""
          onSearch={jest.fn()}
          results={[]}
          areas={[]}
          isListOpen={false}
          onChoose={jest.fn()}
          shownTerm=""
          onShowAll={jest.fn()}
          placesQuery={loaded}
          filters={[]}
          activeFilter={undefined}
          onFilter={jest.fn()}
          campCenter={[8.301_211, 46.502_822]}
        />
      </MapContextProvider>,
    );
    fireEvent.click(locateButton());
  });

  it('says that the position is blocked until dismissed, and again after another try', () => {
    act(() => control().fail(PERMISSION_DENIED));
    expect(screen.getByText(deniedTitle)).toBeTruthy();
    expect(screen.getByText('Standortzugriff in den Geräteeinstellungen erlauben.')).toBeTruthy();

    dismiss();
    expect(screen.queryByText(deniedTitle)).toBeNull();

    fireEvent.click(locateButton());
    act(() => control().fail(PERMISSION_DENIED));
    expect(screen.getByText(deniedTitle)).toBeTruthy();
  });

  it('says it again when "Weg anzeigen" tried with the same control', () => {
    act(() => control().fail(PERMISSION_DENIED));
    dismiss();

    act(() => {
      control().trigger();
    });
    act(() => control().fail(PERMISSION_DENIED));
    expect(screen.getByText(deniedTitle)).toBeTruthy();
  });

  it('looks for the position again with one tap after it was unavailable', () => {
    act(() => control().fail(POSITION_UNAVAILABLE));
    expect(screen.getByText(unavailableTitle)).toBeTruthy();
    dismiss();

    fireEvent.click(locateButton());
    expect(control().watchState).toBe('following');
    expect(locateButton().getAttribute('aria-busy')).toBe('true');

    act(() => control().fail(POSITION_UNAVAILABLE));
    expect(screen.getByText(unavailableTitle)).toBeTruthy();
  });

  it('moves the map to a position at the camp, without a notice', () => {
    act(() => control().succeed(8.305, 46.505));

    expect(mockMoveToUser).toHaveBeenCalledTimes(1);
    expect(locateButton().getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByRole('button', { name: 'Hinweis schliessen' })).toBeNull();
  });

  it('keeps the map at the camp and names the distance when the user is far away', () => {
    act(() => control().succeed(8.5417, 47.3769));

    expect(mockMoveToUser).not.toHaveBeenCalled();
    expect(screen.getByText(farTitle)).toBeTruthy();

    dismiss();
    act(() => control().succeed(8.5418, 47.3769));
    expect(screen.queryByText(farTitle)).toBeNull();
  });

  it('drops the notice when the user moves the map, and shows it again on the next tap', () => {
    act(() => control().succeed(8.5417, 47.3769));
    act(() => control().pan());
    act(() => control().succeed(8.5418, 47.3769));
    expect(screen.queryByText(farTitle)).toBeNull();

    fireEvent.click(locateButton());
    expect(mockMoveToUser).not.toHaveBeenCalled();
    expect(screen.getByText(farTitle)).toBeTruthy();
  });
});
