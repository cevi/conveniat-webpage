/**
 * @jest-environment jsdom
 */
import {
  AlertReporterCard,
  CallReporterButton,
} from '@/features/chat/components/alert-console/alert-reporter-card';
import { fireEvent, render, screen, within } from '@testing-library/react';

const mockReporter = jest.fn();
jest.mock('@/features/chat/hooks/use-alert-reporter', () => ({
  useAlertReporter: (): unknown => mockReporter(),
}));

const mockAdd = jest.fn();
jest.mock('@/trpc/client', () => ({
  useTRPC: (): unknown => ({
    admin: { addMemberToChat: { mutationOptions: (): unknown => ({}) } },
  }),
}));
jest.mock('@tanstack/react-query', () => ({
  useQueryClient: (): unknown => ({}),
  useMutation: (): unknown => ({ mutate: mockAdd, isPending: false }),
}));
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));
jest.mock('@/hooks/use-is-desktop', () => ({ useIsDesktop: (): boolean => false }));

const uster = {
  id: 'hof-1',
  name: 'Cevi Uster',
  label: 'Cevi Uster, Quartier 3',
  avps: [
    { userId: 'avp-1', fullName: 'Anna Keller', nickname: 'Fuchs', isInChat: true },
    { userId: 'avp-2', fullName: 'Beat Huber', nickname: null, isInChat: false },
  ],
};

const person = {
  name: 'Anna Beispiel v/o Mungo',
  hof: 'Cevi Uster, Quartier 3',
  hoefe: [uster],
  funktion: 'Lagerleitung Hof',
};

const renderBoth = (canAddMembers = true): void => {
  render(
    <>
      <CallReporterButton chatId="chat" locale="de" />
      <AlertReporterCard chatId="chat" canAddMembers={canAddMembers} locale="de" />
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
    mockReporter.mockReturnValue({
      ...person,
      hof: '',
      hoefe: [],
      funktion: '',
      phoneNumber: null,
    });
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

  it('names the AVPs of the Hof, and adds one after saying what they get to read', () => {
    mockReporter.mockReturnValue(person);
    renderBoth();

    fireEvent.click(
      screen.getByRole('button', { name: /AVP: Anna Keller v\/o Fuchs, Beat Huber/ }),
    );
    const sheet = within(screen.getByRole('dialog', { name: 'AVP von Cevi Uster' }));
    expect(sheet.getByText(/liest den ganzen Chat/)).toBeTruthy();
    expect(sheet.getByText('Im Chat')).toBeTruthy();
    expect(sheet.queryByRole('button', { name: 'Anna Keller v/o Fuchs hinzufügen' })).toBeNull();

    fireEvent.click(sheet.getByRole('button', { name: 'Beat Huber hinzufügen' }));
    expect(mockAdd).toHaveBeenCalledWith({ chatId: 'chat', userId: 'avp-2' });
  });

  it('names the AVPs without a way to add them for somebody who may not', () => {
    mockReporter.mockReturnValue(person);
    renderBoth(false);

    expect(screen.getByText('AVP: Anna Keller v/o Fuchs, Beat Huber')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /AVP/ })).toBeNull();
  });

  it('says when the app knows no AVP of the Hof', () => {
    mockReporter.mockReturnValue({ ...person, hoefe: [{ ...uster, avps: [] }] });
    renderBoth();

    expect(screen.getByText('Keine AVP in der App bekannt')).toBeTruthy();
  });

  it('shows the Hof from a server that does not send its AVPs yet', () => {
    mockReporter.mockReturnValue({ ...person, hoefe: undefined });
    renderBoth();

    expect(screen.getByText('Cevi Uster, Quartier 3')).toBeTruthy();
  });

  it('says which language they use, also when it is the reader’s, and nothing when not known', () => {
    mockReporter.mockReturnValue({ ...person, language: 'de' });
    const { unmount } = render(<AlertReporterCard chatId="chat" canAddMembers locale="de" />);
    expect(screen.getByText('Deutsch')).toBeTruthy();
    unmount();

    mockReporter.mockReturnValue(person);
    render(<AlertReporterCard chatId="chat" canAddMembers locale="de" />);
    expect(screen.queryByText('Sprache:')).toBeNull();
  });
});
