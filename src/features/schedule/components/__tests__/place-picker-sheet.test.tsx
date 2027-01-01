/**
 * @jest-environment jsdom
 */
import { PlacePickerSheet } from '@/features/schedule/components/place-picker-sheet';
import { createTestTrpc } from '@/trpc/test-trpc';
import { fireEvent, render, screen } from '@testing-library/react';

jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));

const onSelect = jest.fn();
const onOpenChange = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  const { trpc, queryClient, wrapper } = createTestTrpc();
  queryClient.setQueryData(trpc.map.getMapAnnotations.queryKey({ locale: 'de' }), {
    campMapAnnotationPolygons: [
      { id: 'meadow', title: 'Spielwiese', isInteractive: true },
      { id: 'forest', title: 'Waldboden', isInteractive: false },
    ],
    campMapAnnotationPoints: [{ id: 'bridge', title: 'Flüsterbrücke' }],
  } as never);
  render(
    <PlacePickerSheet
      open
      onOpenChange={onOpenChange}
      selectedId="meadow"
      onSelect={onSelect}
      locale="de"
    />,
    { wrapper },
  );
});

describe('the places an organiser picks from', () => {
  it('marks the current place and leaves out what the Karte only draws', () => {
    expect(screen.getByRole('button', { name: 'Spielwiese' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.queryByText('Waldboden')).toBeNull();
  });

  it('finds a place without its umlauts and takes it with one tap', () => {
    fireEvent.change(screen.getByPlaceholderText('Ort suchen'), { target: { value: 'flus' } });
    expect(screen.queryByText('Spielwiese')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Flüsterbrücke' }));
    expect(onSelect).toHaveBeenCalledWith('bridge');
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('says so when no place has the name', () => {
    fireEvent.change(screen.getByPlaceholderText('Ort suchen'), { target: { value: 'xyz' } });
    expect(screen.getByRole('status')).toHaveTextContent(/keinen Ort/);
  });
});
