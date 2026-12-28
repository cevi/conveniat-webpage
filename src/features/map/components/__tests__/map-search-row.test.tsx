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

import { MapSearchRow } from '@/features/map/components/map-search-row';
import { useMapFilter } from '@/features/map/hooks/use-map-filter';
import type { CampMapAnnotationPoint } from '@/features/map/types/types';
import { matchesFilter, matchesSearch } from '@/features/map/utils/map-filters';
import { fireEvent, render, screen } from '@testing-library/react';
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

const Karte: React.FC<{ starred?: ReadonlySet<string>; extraChips?: React.ReactNode }> = ({
  starred = new Set<string>(),
  extraChips,
}) => {
  const [term, setTerm] = useState('');
  const { filters, activeFilter, setActiveFilter } = useMapFilter(places, starred);
  return (
    <MapSearchRow
      value={term}
      onSearch={setTerm}
      results={places.filter(
        (place) => matchesFilter(place, activeFilter, starred) && matchesSearch(place, term),
      )}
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
});
