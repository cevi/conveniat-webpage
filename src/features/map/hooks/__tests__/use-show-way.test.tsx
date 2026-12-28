/**
 * @jest-environment jsdom
 */

import { MapContext } from '@/features/map/components/maplibre-renderer/map-context-provider';
import type { ShowWayState } from '@/features/map/hooks/use-show-way';
import { useShowWay } from '@/features/map/hooks/use-show-way';
import { ANNOTATION_DRAWER_ATTRIBUTE } from '@/features/map/utils/annotation-focus';
import { act, renderHook } from '@testing-library/react';
import type * as maplibregl from 'maplibre-gl';
import { GeolocateControl } from 'maplibre-gl';

// maplibre-gl is ESM only and needs WebGL: a control whose GPS the test plays, and bounds that
// remember their points
jest.mock('maplibre-gl', () => ({
  GeolocateControl: class {
    public _watchState = 'OFF';
    public _lastKnownPosition: unknown = undefined;
    private readonly listeners = new Map<string, Set<(event: unknown) => void>>();
    public on(type: string, listener: (event: unknown) => void): void {
      this.listeners.set(type, (this.listeners.get(type) ?? new Set()).add(listener));
    }
    public off(type: string, listener: (event: unknown) => void): void {
      this.listeners.get(type)?.delete(listener);
    }
    public fire(type: string, event: unknown): void {
      for (const listener of this.listeners.get(type) ?? []) listener(event);
    }
    /** switches a control that is off to looking, and any other off */
    public trigger(): boolean {
      this._watchState = this._watchState === 'OFF' ? 'WAITING_ACTIVE' : 'OFF';
      return true;
    }
  },
  LngLatBounds: class {
    public points: unknown[] = [];
    public extend(point: unknown): this {
      this.points.push(point);
      return this;
    }
  },
}));

const PLACE: [number, number] = [8.301, 46.502];
const CAMP_CENTER: [number, number] = [8.301_211, 46.502_822];
const FAR_USER = { coords: { longitude: 8.5417, latitude: 47.3769 } };
const USER = { coords: { longitude: 8.299, latitude: 46.504 } };
const BEARING = 53;

const rectangle = (top: number, bottom: number): DOMRect =>
  ({ top, bottom, left: 0, right: 390 }) as DOMRect;

/** A map with the locate control and the sheet of the place over it. */
const setUp = (
  watchState: GeolocateControl['_watchState'],
  lastKnownPosition?: typeof USER,
): {
  control: GeolocateControl;
  trigger: jest.SpyInstance;
  fitBounds: jest.Mock;
  result: { current: { showWay: () => void; state: ShowWayState } };
  unmount: () => void;
} => {
  const control = new GeolocateControl({});
  control._watchState = watchState;
  control._lastKnownPosition = lastKnownPosition;
  const trigger = jest.spyOn(control, 'trigger');

  const wrapper = document.createElement('div');
  const container = document.createElement('div');
  const details = document.createElement('div');
  details.setAttribute(ANNOTATION_DRAWER_ATTRIBUTE, '');
  details.getBoundingClientRect = (): DOMRect => rectangle(464, 700);
  wrapper.append(container, details);

  const fitBounds = jest.fn();
  const map = {
    _controls: [control],
    getContainer: () => container,
    getCanvas: () => ({ getBoundingClientRect: (): DOMRect => rectangle(0, 700) }),
    getCenter: () => ({ lng: 8.3, lat: 46.5 }),
    getBearing: () => BEARING,
    getZoom: () => 16,
    jumpTo: jest.fn(),
    fitBounds,
  } as unknown as maplibregl.Map;

  const { result, unmount } = renderHook(() => useShowWay(PLACE, CAMP_CENTER), {
    wrapper: ({ children }) => <MapContext.Provider value={map}>{children}</MapContext.Provider>,
  });
  return { control, trigger, fitBounds, result, unmount };
};

const both = expect.objectContaining({ points: [PLACE, [8.299, 46.504]] }) as unknown;
const placeAlone = expect.objectContaining({ points: [PLACE] }) as unknown;

describe('useShowWay', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: {} });
  });
  afterEach(() => {
    jest.useRealTimers();
    Reflect.deleteProperty(navigator, 'geolocation');
  });

  it('shows the user and the place beside the sheet, with the map turned as it is', () => {
    const { result, trigger, fitBounds } = setUp('BACKGROUND', USER);
    act(() => result.current.showWay());

    // a tap on a control that knows the user would switch it off
    expect(trigger).not.toHaveBeenCalled();
    expect(fitBounds).toHaveBeenCalledWith(
      both,
      expect.objectContaining({
        bearing: BEARING,
        padding: expect.objectContaining({ bottom: 56 + 236, left: 56 }) as unknown,
      }),
    );
    expect(result.current.state).toBe('idle');
  });

  it('looks for the user first, and shows both with the first fix only', () => {
    const { result, control, trigger, fitBounds } = setUp('OFF');
    act(() => result.current.showWay());
    expect(trigger).toHaveBeenCalledTimes(1);
    expect(result.current.state).toBe('searching');
    expect(fitBounds).not.toHaveBeenCalled();

    act(() => {
      control.fire('geolocate', USER);
      control.fire('geolocate', USER);
    });
    expect(fitBounds).toHaveBeenCalledTimes(1);
    expect(fitBounds).toHaveBeenCalledWith(both, expect.anything());
    expect(result.current.state).toBe('idle');
  });

  it('waits for a control that is already looking, and restarts one that lost its fix', () => {
    const looking = setUp('WAITING_ACTIVE');
    act(() => looking.result.current.showWay());
    expect(looking.trigger).not.toHaveBeenCalled();

    const lost = setUp('ACTIVE_ERROR');
    act(() => lost.result.current.showWay());
    expect(lost.trigger).toHaveBeenCalledTimes(2);
    expect(lost.control._watchState).toBe('WAITING_ACTIVE');
  });

  it('shows the place alone when the position is refused', () => {
    const { result, control, fitBounds } = setUp('OFF');
    act(() => result.current.showWay());
    act(() => {
      control.fire('error', { code: 1 });
    });
    expect(result.current.state).toBe('unavailable');
    expect(fitBounds).toHaveBeenCalledWith(placeAlone, expect.anything());
  });

  it('stays at the camp for a user far away, and leaves the control to say so', () => {
    const { result, trigger, fitBounds } = setUp('BACKGROUND', FAR_USER);
    act(() => result.current.showWay());

    expect(trigger).toHaveBeenCalledTimes(1);
    // a move of its own does not end the control's following, which would take the notice away
    expect(fitBounds).toHaveBeenCalledWith(placeAlone, expect.anything(), {
      geolocateSource: true,
    });
    expect(result.current.state).toBe('idle');
  });

  it('gives up on a phone that finds no position', () => {
    const { result, fitBounds } = setUp('OFF');
    act(() => result.current.showWay());
    act(() => jest.advanceTimersByTime(20_000));
    expect(result.current.state).toBe('unavailable');
    expect(fitBounds).toHaveBeenCalledWith(placeAlone, expect.anything());
  });

  it('does without a browser that has no geolocation', () => {
    Reflect.deleteProperty(navigator, 'geolocation');
    const { result, trigger, fitBounds } = setUp('OFF');
    act(() => result.current.showWay());
    expect(trigger).not.toHaveBeenCalled();
    expect(fitBounds).toHaveBeenCalledWith(placeAlone, expect.anything());
  });

  it('no longer moves the map once the place is closed', () => {
    const { result, control, fitBounds, unmount } = setUp('OFF');
    act(() => result.current.showWay());
    unmount();
    control.fire('geolocate', USER);
    expect(fitBounds).not.toHaveBeenCalled();
  });
});
