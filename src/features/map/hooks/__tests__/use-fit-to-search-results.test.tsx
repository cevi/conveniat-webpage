/**
 * @jest-environment jsdom
 */

jest.mock('maplibre-gl', () => ({
  LngLatBounds: jest.fn().mockImplementation(() => ({ extend: jest.fn().mockReturnThis() })),
}));

import { MapContextProvider } from '@/features/map/components/maplibre-renderer/map-context-provider';
import { useFitToSearchResults } from '@/features/map/hooks/use-fit-to-search-results';
import type { CampMapAnnotationPoint } from '@/features/map/types/types';
import { render } from '@testing-library/react';
import type { Map as MapLibre } from 'maplibre-gl';
import type React from 'react';
import { Activity } from 'react';

const place = (title: string): CampMapAnnotationPoint =>
  ({ id: title, title, geometry: { coordinates: [8.3, 46.5] } }) as CampMapAnnotationPoint;

const fitBounds = jest.fn();
const CAMP_BEARING = 53;
const container = document.createElement('div');
const map = {
  fitBounds,
  getBearing: () => CAMP_BEARING,
  getContainer: () => container,
  getCanvas: () => container,
} as unknown as MapLibre;

const Search: React.FC<{
  term: string;
  results: CampMapAnnotationPoint[];
  filterId?: string | undefined;
}> = ({ term, results, filterId }) => {
  useFitToSearchResults(term, results, filterId);
  return <></>;
};

const Page: React.FC<{
  mode: 'visible' | 'hidden';
  term: string;
  results: CampMapAnnotationPoint[];
  filterId?: string;
}> = ({ mode, term, results, filterId }) => (
  <MapContextProvider map={map}>
    <Activity mode={mode}>
      <Search term={term} results={results} filterId={filterId} />
    </Activity>
  </MapContextProvider>
);

describe('useFitToSearchResults', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    fitBounds.mockClear();
    globalThis.matchMedia = jest.fn().mockReturnValue({ matches: false });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('moves the map to what a search found', () => {
    render(<Page mode="visible" term="Bühne" results={[place('Bühne')]} />);
    jest.runAllTimers();

    expect(fitBounds).toHaveBeenCalledTimes(1);
  });

  it('stays where the user is when the results are refreshed or the page is shown again', () => {
    const { rerender } = render(<Page mode="visible" term="Bühne" results={[place('Bühne')]} />);
    jest.runAllTimers();

    rerender(<Page mode="visible" term="Bühne" results={[place('Bühne')]} />);
    jest.runAllTimers();
    rerender(<Page mode="hidden" term="Bühne" results={[place('Bühne')]} />);
    rerender(<Page mode="visible" term="Bühne" results={[place('Bühne')]} />);
    jest.runAllTimers();

    expect(fitBounds).toHaveBeenCalledTimes(1);
  });

  it('moves the map again once the search changes', () => {
    const { rerender } = render(<Page mode="visible" term="Bühne" results={[place('Bühne')]} />);
    jest.runAllTimers();

    rerender(<Page mode="visible" term="Infostand" results={[place('Infostand')]} />);
    jest.runAllTimers();

    expect(fitBounds).toHaveBeenCalledTimes(2);
  });

  it('keeps the map turned the way it is, for a search and for a filter', () => {
    const { rerender } = render(<Page mode="visible" term="WC" results={[place('WC 1')]} />);
    jest.runAllTimers();
    rerender(<Page mode="visible" term="" filterId="wc" results={[place('WC 1')]} />);
    jest.runAllTimers();

    expect(fitBounds).toHaveBeenCalledTimes(2);
    for (const [, options] of fitBounds.mock.calls as [unknown, { bearing?: number }][]) {
      expect(options.bearing).toBe(CAMP_BEARING);
    }
  });

  it('moves the map once for each filter, and not when the filter is taken away', () => {
    const { rerender } = render(
      <Page mode="visible" term="" filterId="wc" results={[place('WC 1')]} />,
    );
    jest.runAllTimers();
    rerender(<Page mode="visible" term="" filterId="wc" results={[place('WC 1')]} />);
    jest.runAllTimers();
    expect(fitBounds).toHaveBeenCalledTimes(1);

    rerender(<Page mode="visible" term="" filterId="water" results={[place('Wasser')]} />);
    jest.runAllTimers();
    expect(fitBounds).toHaveBeenCalledTimes(2);

    rerender(<Page mode="visible" term="" results={[place('WC 1'), place('Wasser')]} />);
    jest.runAllTimers();
    expect(fitBounds).toHaveBeenCalledTimes(2);
  });

  it('stays where it is while the next search is typed over a filter, and shows a search again', () => {
    const wc = [place('WC 1'), place('WC 2')];
    const { rerender } = render(<Page mode="visible" term="WC" filterId="wc" results={wc} />);
    jest.runAllTimers();
    expect(fitBounds).toHaveBeenCalledTimes(1);

    rerender(<Page mode="visible" term="" filterId="wc" results={[place('WC 1')]} />);
    jest.runAllTimers();
    expect(fitBounds).toHaveBeenCalledTimes(1);

    rerender(<Page mode="visible" term="WC" filterId="wc" results={wc} />);
    jest.runAllTimers();
    expect(fitBounds).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['above', 'a phone', { right: 390, bottom: 148 }, { top: 160, left: 40 }],
    ['beside', 'a desktop', { right: 380, bottom: 244 }, { top: 40, left: 420 }],
  ])('keeps what it found clear of the chips %s the map on %s', (_where, device, box, padding) => {
    const width = device === 'a phone' ? 390 : 1180;
    container.getBoundingClientRect = (): DOMRect => new DOMRect(0, 0, width, 690);
    const search = document.createElement('div');
    search.dataset['mapSearch'] = '';
    search.getBoundingClientRect = (): DOMRect => new DOMRect(0, 0, box.right, box.bottom);
    const page = document.createElement('div');
    page.append(container, search);

    render(<Page mode="visible" term="" filterId="wc" results={[place('WC 1')]} />);
    jest.runAllTimers();
    container.remove();

    const [, options] = fitBounds.mock.calls[0] as [unknown, { padding: object }];
    expect(options.padding).toMatchObject(padding);
  });
});
