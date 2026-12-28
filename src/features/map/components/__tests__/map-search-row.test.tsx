/**
 * @jest-environment jsdom
 */
import type { UnavailableQuery } from '@/components/ui/query-unavailable';
import { MapSearchRow } from '@/features/map/components/map-search-row';
import { fireEvent, render, screen } from '@testing-library/react';

jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));
jest.mock('@/features/map/hooks/use-fit-to-search-results', () => ({
  useFitToSearchResults: jest.fn(),
}));
jest.mock('@/features/map/hooks/use-locate-control', () => ({
  useLocateControl: (): object => ({ locate: jest.fn(), tryLocate: jest.fn(), state: 'idle' }),
  useLocateOnArrival: jest.fn(),
}));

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
const failed: UnavailableQuery = { ...loaded, data: undefined, isError: true, errorUpdateCount: 1 };
const paused: UnavailableQuery = { ...loaded, data: undefined, isPaused: true, isPending: true };

const search = (placesQuery: UnavailableQuery): void => {
  render(
    <MapSearchRow value="Greif" onSearch={jest.fn()} results={[]} placesQuery={placesQuery} />,
  );
};

describe('MapSearchRow', () => {
  it('says that a search among the loaded places found nothing', () => {
    search(loaded);

    expect(screen.getByText('Kein Ort gefunden für «Greif»')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Erneut versuchen' })).toBeNull();
  });

  it('does not claim so when the places could not be loaded, and tries again', () => {
    const refetch = jest.fn();
    search({ ...failed, refetch });

    expect(screen.queryByText(/Kein Ort gefunden/)).toBeNull();
    expect(screen.getByText('Die Orte konnten nicht geladen werden.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('does not claim so offline without saved places', () => {
    search(paused);

    expect(screen.queryByText(/Kein Ort gefunden/)).toBeNull();
    expect(screen.getByText('Offline: Die Orte sind nicht geladen.')).toBeInTheDocument();
  });

  it('keeps quiet when only the refresh of saved places failed', () => {
    search({ ...failed, data: loaded.data });

    expect(screen.queryByText('Die Orte konnten nicht geladen werden.')).toBeNull();
  });
});
