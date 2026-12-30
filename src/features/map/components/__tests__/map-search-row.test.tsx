/**
 * @jest-environment jsdom
 */

jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));
jest.mock('@/features/map/hooks/use-fit-to-search-results', () => ({
  useFitToSearchResults: jest.fn(),
}));
jest.mock('@/features/map/hooks/use-locate-control', () => ({
  useLocateControl: (): unknown => ({ locate: jest.fn(), tryLocate: jest.fn(), state: 'idle' }),
  useLocateOnArrival: jest.fn(),
}));

import type { UnavailableQuery } from '@/components/ui/query-unavailable';
import { MapSearchRow } from '@/features/map/components/map-search-row';
import { useMapFilter } from '@/features/map/hooks/use-map-filter';
import type { CampMapAnnotationPoint } from '@/features/map/types/types';
import type { MapPlace } from '@/features/map/utils/map-filters';
import { matchesFilter, matchesSearch } from '@/features/map/utils/map-filters';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type React from 'react';
import { useState } from 'react';

// jsdom has no layout to observe
globalThis.ResizeObserver = class {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
};

const scrollIntoView = jest.fn();
Element.prototype.scrollIntoView = scrollIntoView;

const marker = (title: string, icon: string): CampMapAnnotationPoint =>
  ({ id: title, title, icon, geometry: { coordinates: [8.3, 46.5] } }) as CampMapAnnotationPoint;

const places = [
  marker('WC 1', 'Toilet'),
  marker('WC 2', 'Toilet'),
  marker('Infopoint', 'HelpCircle'),
];

const loaded: UnavailableQuery = {
  data: { campMapAnnotationPoints: places, campMapAnnotationPolygons: [] },
  isLoading: false,
  isPaused: false,
  isPending: false,
  isError: false,
  errorUpdateCount: 0,
  isFetching: false,
  refetch: jest.fn(),
};

const Karte: React.FC<{
  starred?: ReadonlySet<string>;
  extraChips?: React.ReactNode;
  loadedPlaces?: CampMapAnnotationPoint[];
  placesQuery?: UnavailableQuery;
  onChoose?: (place: MapPlace) => void;
}> = ({
  starred = new Set<string>(),
  extraChips,
  loadedPlaces = places,
  placesQuery = loaded,
  onChoose = jest.fn(),
}) => {
  const [term, setTerm] = useState('');
  const [isShown, setIsShown] = useState(false);
  const { filters, activeFilter, setActiveFilter } = useMapFilter(loadedPlaces, starred);
  return (
    <MapSearchRow
      value={term}
      onSearch={(next) => {
        setTerm(next);
        setIsShown(false);
      }}
      areas={[]}
      isListOpen={term !== '' && !isShown}
      onChoose={onChoose}
      shownTerm={isShown ? term : ''}
      onShowAll={() => setIsShown(true)}
      results={loadedPlaces.filter(
        (place) => matchesFilter(place, activeFilter, starred) && matchesSearch(place, term),
      )}
      placesQuery={placesQuery}
      filters={filters}
      activeFilter={activeFilter}
      onFilter={setActiveFilter}
      campCenter={[8.3, 46.5]}
      extraChips={extraChips}
    />
  );
};

const chip = (name: string): HTMLElement => screen.getByRole('button', { name });
const search = (term: string): void => {
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: term } });
};

const rows = (): (string | null)[] =>
  within(screen.getByRole('list', { name: 'Gefundene Orte' }))
    .getAllByRole('button')
    .map((row) => row.textContent);
const submit = (): boolean => fireEvent.submit(screen.getByRole('search'));

describe('MapSearchRow', () => {
  it('says how many places a filter found, until a second tap takes it away', () => {
    render(<Karte />);
    expect(chip('WC')).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(chip('WC'));
    expect(chip('WC')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('2 Orte')).toBeInTheDocument();

    fireEvent.click(chip('Info'));
    expect(chip('WC')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText('1 Ort')).toBeInTheDocument();

    fireEvent.click(chip('Info'));
    expect(chip('Info')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByText('1 Ort')).not.toBeInTheDocument();
  });

  describe('while typing', () => {
    it('lists what it finds, and says how many to a screen reader', () => {
      render(<Karte />);
      search('wc');
      expect(rows()).toEqual(['Alle 2 auf der Karte zeigen', 'WC 1', 'WC 2']);
      expect(screen.getByText('2 Orte')).toHaveAttribute('role', 'status');

      search('');
      expect(screen.queryByRole('list')).not.toBeInTheDocument();
    });

    it('chooses a place with a tap, and the only one with Enter', () => {
      const onChoose = jest.fn();
      render(<Karte onChoose={onChoose} />);
      search('wc');
      fireEvent.click(screen.getByRole('button', { name: 'WC 2' }));
      expect(onChoose).toHaveBeenLastCalledWith(places[1]);

      search('info');
      submit();
      expect(onChoose).toHaveBeenLastCalledWith(places[2]);
    });

    it('shows all of them with Enter, with the way back', () => {
      render(<Karte />);
      search('wc');
      submit();
      expect(screen.queryByRole('list')).not.toBeInTheDocument();
      expect(screen.getByText('2 Orte')).toBeInTheDocument();

      fireEvent.click(chip('Suche löschen'));
      expect(screen.getByRole('searchbox')).toHaveValue('');
      expect(screen.queryByText('2 Orte')).not.toBeInTheDocument();
    });

    it('walks through the list with the arrow keys, and back to the field', () => {
      render(<Karte />);
      search('wc');
      const field = screen.getByRole('searchbox');
      field.focus();
      fireEvent.keyDown(field, { key: 'ArrowDown' });
      expect(document.activeElement).toHaveTextContent('Alle 2 auf der Karte zeigen');
      fireEvent.keyDown(document.activeElement ?? field, { key: 'ArrowDown' });
      expect(document.activeElement).toHaveTextContent('WC 1');
      fireEvent.keyDown(document.activeElement ?? field, { key: 'ArrowUp' });
      fireEvent.keyDown(document.activeElement ?? field, { key: 'ArrowUp' });
      expect(document.activeElement).toBe(field);
    });

    it('keeps the list short when a letter finds the whole camp', () => {
      const many = Array.from({ length: 60 }, (_, index) => marker(`Zelt ${index + 1}`, 'Tent'));
      render(<Karte loadedPlaces={many} />);
      search('z');
      expect(rows()[0]).toBe('Alle 60 auf der Karte zeigen');
      expect(rows()).toHaveLength(21);
    });
  });

  it('brings a chosen chip into sight, which its cross made wider', () => {
    render(<Karte />);
    scrollIntoView.mockClear();
    fireEvent.click(chip('Info'));
    expect(scrollIntoView.mock.contexts).toEqual([chip('Info')]);

    fireEvent.click(chip('Info'));
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it('takes the filter away with "Zurücksetzen"', () => {
    render(<Karte />);
    fireEvent.click(chip('WC'));
    fireEvent.click(chip('Zurücksetzen'));

    expect(chip('WC')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByRole('button', { name: 'Zurücksetzen' })).not.toBeInTheDocument();
  });

  it('offers the way back from a search that finds nothing', () => {
    render(<Karte />);
    search('Bühne $&');
    expect(screen.getByText('Kein Ort gefunden für «Bühne $&»')).toBeInTheDocument();

    fireEvent.click(chip('Suche löschen'));
    expect(screen.getByRole('searchbox')).toHaveValue('');
    expect(screen.queryByText(/Kein Ort gefunden/)).not.toBeInTheDocument();
  });

  it('clears the search and the filter that find nothing together', () => {
    render(<Karte />);
    fireEvent.click(chip('WC'));
    search('Infopoint');
    fireEvent.click(chip('Zurücksetzen'));

    expect(screen.getByRole('searchbox')).toHaveValue('');
    expect(chip('WC')).toHaveAttribute('aria-pressed', 'false');
  });

  it('drops the favourites filter with the last favourite', () => {
    const { rerender } = render(<Karte starred={new Set(['Infopoint'])} />);
    fireEvent.click(chip('Favoriten'));
    expect(screen.getByText('1 Ort')).toBeInTheDocument();

    rerender(<Karte starred={new Set()} />);
    expect(screen.queryByRole('button', { name: 'Favoriten' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Orte?$/)).not.toBeInTheDocument();
  });

  it('puts more chips at the end of the row', () => {
    render(<Karte extraChips={<button type="button">Meldungen</button>} />);
    const row = screen.getByRole('group', { name: 'Orte filtern' });

    expect(row.lastElementChild).toHaveTextContent('Meldungen');
  });

  describe('when the places are not there', () => {
    const failed = { ...loaded, data: undefined, isError: true, errorUpdateCount: 1 };

    it('does not claim that a search found nothing, and tries again', () => {
      const refetch = jest.fn();
      render(<Karte loadedPlaces={[]} placesQuery={{ ...failed, refetch }} />);
      search('Greif');

      expect(screen.queryByText(/Kein Ort gefunden/)).not.toBeInTheDocument();
      expect(screen.getByText('Die Orte konnten nicht geladen werden.')).toBeInTheDocument();
      fireEvent.click(chip('Erneut versuchen'));
      expect(refetch).toHaveBeenCalledTimes(1);
    });

    it('says so offline without saved places', () => {
      render(
        <Karte
          loadedPlaces={[]}
          placesQuery={{ ...loaded, data: undefined, isPaused: true, isPending: true }}
        />,
      );
      search('Greif');

      expect(screen.queryByText(/Kein Ort gefunden/)).not.toBeInTheDocument();
      expect(screen.getByText('Offline: Die Orte sind nicht geladen.')).toBeInTheDocument();
    });

    it('keeps quiet when only the refresh of saved places failed', () => {
      render(<Karte placesQuery={{ ...failed, data: loaded.data }} />);

      expect(screen.queryByText('Die Orte konnten nicht geladen werden.')).not.toBeInTheDocument();
    });
  });
});
