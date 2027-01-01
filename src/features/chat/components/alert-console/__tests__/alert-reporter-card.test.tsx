/**
 * @jest-environment jsdom
 */
import {
  AlertReporterCard,
  CallReporterButton,
} from '@/features/chat/components/alert-console/alert-reporter-card';
import { render, screen } from '@testing-library/react';

const mockReporter = jest.fn();
jest.mock('@/features/chat/hooks/use-alert-reporter', () => ({
  useAlertReporter: (): unknown => mockReporter(),
}));

const person = {
  name: 'Anna Beispiel v/o Mungo',
  hof: 'Cevi Uster, Quartier 3',
  funktion: 'Lagerleitung Hof',
};

const renderBoth = (): void => {
  render(
    <>
      <CallReporterButton chatId="chat" locale="de" />
      <AlertReporterCard chatId="chat" locale="de" />
    </>,
  );
};

describe('who raised an alert', () => {
  it('names the person, shows their number and calls them', () => {
    mockReporter.mockReturnValue({ ...person, phoneNumber: '+41795550123' });
    renderBoth();

    expect(screen.getByRole('heading').textContent).toBe('Anna Beispiel v/o Mungo hat alarmiert');
    expect(screen.getByText('Cevi Uster, Quartier 3')).toBeTruthy();
    expect(screen.getByText('Lagerleitung Hof')).toBeTruthy();
    expect(screen.getByText('+41 79 555 01 23')).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Anna Beispiel v/o Mungo anrufen' }).getAttribute('href'),
    ).toBe('tel:+41795550123');
  });

  it('keeps the place of the call while the number loads', () => {
    // still loading
    mockReporter.mockImplementation(() => {});
    renderBoth();

    expect(screen.getByRole('button', { name: 'Anrufen' })).toBeDisabled();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('says that no number was left, and offers no call', () => {
    mockReporter.mockReturnValue({ ...person, hof: '', funktion: '', phoneNumber: null });
    renderBoth();

    expect(screen.getByText('Keine Handynummer hinterlegt')).toBeTruthy();
    expect(screen.getByText('Keinem Hof zugeteilt')).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('says to somebody who only reads the alerts who sees the number', () => {
    mockReporter.mockReturnValue(person);
    renderBoth();

    expect(screen.getByText('Die Handynummer sieht nur die Einsatzzentrale')).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });
});
