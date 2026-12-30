/**
 * @jest-environment jsdom
 */

import { fireEvent, render, screen } from '@testing-library/react';

const toggleStar = jest.fn();
const setReminder = jest.fn();
let reminder = { isOn: true, isAutomatic: false };

jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));
jest.mock('@/hooks/use-star', () => ({
  useStar: (): unknown => ({ isStarred: (): boolean => true, toggleStar }),
}));
jest.mock('@/features/schedule/hooks/use-reminder', () => ({
  useReminder: (): unknown => ({ ...reminder, setReminder }),
}));
jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);

import { DetailStarButton } from '@/features/schedule/components/detail-star-button';
import { createTestTrpc } from '@/trpc/test-trpc';

/** The star on a block the user is not enrolled in. */
const renderStar = (): void => {
  const { wrapper } = createTestTrpc({ 'schedule.getMyEnrollments': () => [] });
  render(<DetailStarButton entryId="slot-q5" />, { wrapper });
};

const unstar = (): void => {
  fireEvent.click(screen.getByRole('button', { name: 'Aus Favoriten entfernen' }));
};

describe('DetailStarButton and the reminder', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    reminder = { isOn: true, isAutomatic: false };
  });

  it('asks before taking the star off a block with a reminder, and removes both on "Ja"', () => {
    renderStar();
    unstar();

    expect(toggleStar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Ja, entfernen' }));
    expect(toggleStar).toHaveBeenCalledWith('slot-q5');
    expect(setReminder).toHaveBeenCalledWith(false);
  });

  it('keeps the reminder on "Behalten" and takes only the star off', () => {
    renderStar();
    unstar();
    fireEvent.click(screen.getByRole('button', { name: 'Behalten' }));

    expect(toggleStar).toHaveBeenCalledWith('slot-q5');
    expect(setReminder).not.toHaveBeenCalled();
  });

  it('takes the star off at once when there is no reminder to ask about', () => {
    reminder = { isOn: false, isAutomatic: false };
    renderStar();
    unstar();

    expect(toggleStar).toHaveBeenCalledWith('slot-q5');
    expect(screen.queryByText('Erinnerung auch entfernen?')).toBeNull();
  });
});
