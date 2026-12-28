/**
 * @jest-environment jsdom
 */
import { EmergencyComponent } from '@/features/emergency/components/emergency-component';
import type { ProcedureHandler } from '@/trpc/test-trpc';
import { createTestTrpc, testTrpcError } from '@/trpc/test-trpc';
import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

let isOnline = true;

jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);
// the rich text of an opened card brings the converters of the whole site with it
jest.mock('@/features/payload-cms/components/content-blocks/lexical-rich-text-section', () => ({
  LexicalRichTextSection: (): null => null,
}));
const mockPush = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: (): object => ({ push: mockPush }) }));
const mockStartPhoneCall = jest.fn();
jest.mock('@/features/emergency/utils/start-phone-call', () => ({
  startPhoneCall: (...args: unknown[]): unknown => mockStartPhoneCall(...args),
}));
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));
jest.mock('@/hooks/use-auth-status', () => ({ useAuthStatus: (): string => 'authenticated' }));
jest.mock('@/hooks/use-online-status', () => ({
  useOnlineStatus: (): boolean => isOnline,
  recheckNetwork: jest.fn(),
}));

const card = {
  id: 'card',
  title: 'Verletzte Person',
  description: 'Ansprechen und Hilfe holen',
  section: 'guide',
  icon: 'BriefcaseMedical',
  phoneNumbers: [],
  documents: [],
  images: [],
};
const fail: ProcedureHandler = () => {
  throw testTrpcError('INTERNAL_SERVER_ERROR');
};

const renderEmergency = (
  getEmergencyCards: ProcedureHandler,
  saved?: object[],
  getAlertSettings: ProcedureHandler = fail,
): ReturnType<typeof createTestTrpc> => {
  const testTrpc = createTestTrpc({
    'emergency.getEmergencyCards': getEmergencyCards,
    'emergency.getAlertSettings': getAlertSettings,
  });
  if (saved !== undefined) {
    testTrpc.queryClient.setQueryData(
      testTrpc.trpc.emergency.getEmergencyCards.queryKey(),
      saved as never,
      { updatedAt: 1 },
    );
  }
  render(<EmergencyComponent />, { wrapper: testTrpc.wrapper });
  return testTrpc;
};

describe('EmergencyComponent', () => {
  afterEach(() => {
    isOnline = true;
    act(() => onlineManager.setOnline(true));
  });

  it('says that the cards could not be loaded, and still offers the alarm', async () => {
    renderEmergency(fail);

    expect(
      await screen.findByText('Die Notfallkarten konnten nicht geladen werden'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Erneut versuchen' })).toBeEnabled();
    expect(screen.queryByText('Keine Notfallkarten gefunden')).toBeNull();
    expect(screen.getByText('Alarmieren')).toBeInTheDocument();
  });

  it('says that the phone is offline, and offers the call', () => {
    isOnline = false;
    act(() => onlineManager.setOnline(false));
    renderEmergency(() => [card]);

    expect(screen.getByText('Du bist offline')).toBeInTheDocument();
    expect(screen.queryByText('Keine Notfallkarten gefunden')).toBeNull();
    expect(screen.getByRole('link', { name: 'Notruf, 112: Anrufen' })).toHaveAttribute(
      'href',
      'tel:112',
    );
    expect(screen.getByRole('link', { name: 'Notfall anrufen' })).toHaveAttribute(
      'href',
      'tel:112',
    );
  });

  it('says that there are no cards only when the server said so', async () => {
    renderEmergency(() => []);

    expect(await screen.findByText('Keine Notfallkarten gefunden')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Erneut versuchen' })).toBeNull();
  });

  it('keeps the saved cards when the refresh fails', async () => {
    const { calls, queryClient, trpc } = renderEmergency(fail, [card]);

    await waitFor(() =>
      expect(queryClient.getQueryState(trpc.emergency.getEmergencyCards.queryKey())?.status).toBe(
        'error',
      ),
    );
    expect(calls.map((call) => call.path)).toContain('emergency.getEmergencyCards');
    expect(screen.getByText('Verletzte Person')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Erneut versuchen' })).toBeNull();
  });

  it('names the number of the Einsatzzentrale once it knows it', async () => {
    renderEmergency(
      () => [card],
      undefined,
      () => ({ emergencyPhoneNumber: '+41 44 000 00 00' }),
    );

    expect(
      await screen.findByRole('link', { name: 'Einsatzzentrale, +41 44 000 00 00: Anrufen' }),
    ).toHaveAttribute('href', 'tel:+41440000000');
  });

  it('calls the Einsatzzentrale from anywhere on its row', async () => {
    renderEmergency(
      () => [card],
      undefined,
      () => ({ emergencyPhoneNumber: '+41 44 000 00 00' }),
    );

    for (const text of ['Einsatzzentrale', '+41 44 000 00 00']) {
      const shown = await screen.findByText(text);
      expect(shown.closest('a')).toHaveAttribute('href', 'tel:+41440000000');
    }
  });

  it('shows the cards by section, in the order the server sent them', async () => {
    renderEmergency(() => [
      { ...card, id: '1', title: 'Lagerregeln', section: 'info' },
      { ...card, id: '2', title: 'Unwetter', section: 'guide' },
      { ...card, id: '3', title: 'Externe Notrufe', section: 'call' },
      { ...card, id: '4', title: 'Brand', section: 'guide' },
    ]);
    await screen.findByText('Unwetter');

    const texts = [
      'Anrufen',
      'Notruf',
      'Externe Notrufe',
      'Was tun?',
      'Unwetter',
      'Brand',
      'Infos und Lagerregeln',
      'Lagerregeln',
    ];
    const shown = screen.getAllByText((text) => texts.includes(text));
    expect(shown.map((element) => element.textContent)).toEqual(texts);
  });

  it('leaves out the heading of a section without cards', async () => {
    renderEmergency(() => [card]);

    expect(await screen.findByText('Was tun?')).toBeInTheDocument();
    expect(screen.queryByText('Infos und Lagerregeln')).toBeNull();
  });

  it('puts a card without a section under the infos', async () => {
    renderEmergency(() => [{ ...card, section: null }]);

    expect(await screen.findByText('Infos und Lagerregeln')).toBeInTheDocument();
    expect(screen.getByText('Verletzte Person')).toBeInTheDocument();
    expect(screen.queryByText('Was tun?')).toBeNull();
  });

  it('dials a card with one number from its row', async () => {
    renderEmergency(() => [
      {
        ...card,
        title: 'Seelsorge',
        section: 'call',
        icon: 'HeartHandshake',
        phoneNumbers: [{ label: undefined, number: '044 111 22 33' }],
      },
    ]);

    expect(
      await screen.findByRole('link', { name: 'Seelsorge, 044 111 22 33: Anrufen' }),
    ).toHaveAttribute('href', 'tel:0441112233');
    expect(screen.getByText('044 111 22 33')).toBeInTheDocument();
  });

  it('opens a card with several numbers, and dials each from there', async () => {
    renderEmergency(() => [
      {
        ...card,
        title: 'Externe Notrufe',
        section: 'call',
        icon: 'Phone',
        phoneNumbers: [
          { label: 'Sanität', number: '144' },
          { label: 'Feuerwehr', number: '118' },
        ],
      },
    ]);
    const row = await screen.findByRole('button', { name: /Externe Notrufe/ });
    expect(screen.queryByRole('link', { name: /144/ })).toBeNull();

    fireEvent.click(row);

    expect(await screen.findByRole('link', { name: 'Sanität, 144: Anrufen' })).toHaveAttribute(
      'href',
      'tel:144',
    );
    expect(screen.getByRole('link', { name: 'Feuerwehr, 118: Anrufen' })).toHaveAttribute(
      'href',
      'tel:118',
    );
  });

  it('opens the PDF of a card in the language of the app, also without a connection', async () => {
    renderEmergency(() => [
      {
        ...card,
        documents: [{ id: 'pdf', title: 'Plan', filename: 'plan.pdf', url: '/api/documents/plan' }],
      },
    ]);
    fireEvent.click(await screen.findByRole('button', { name: /Verletzte Person.*PDF/ }));

    expect(await screen.findByRole('link', { name: 'PDF öffnen' })).toHaveAttribute(
      'href',
      '/api/documents/plan?locale=de&offline-file=1',
    );
  });

  it('renders a card that was saved before cards had sections and numbers', () => {
    isOnline = false;
    act(() => onlineManager.setOnline(false));
    renderEmergency(fail, [
      {
        id: 'old',
        title: 'Hitzschlag',
        description: 'In den Schatten',
        isExpandedByDefault: false,
        isNonMinifiable: true,
        documents: [],
        images: [],
      },
    ]);

    expect(screen.getByText('Infos und Lagerregeln')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Hitzschlag/ }));
    expect(screen.getByRole('dialog', { name: 'Hitzschlag' })).toBeInTheDocument();
  });

  describe('the slider', () => {
    /** Slides to the end, once the settings are there; `fail` for settings that cannot be loaded. */
    const slide = async (
      getAlertSettings: ProcedureHandler,
      newAlert: ProcedureHandler = () => ({ success: true, redirectUrl: '/app/chat/c1' }),
    ): Promise<string[]> => {
      mockPush.mockClear();
      mockStartPhoneCall.mockClear();
      const testTrpc = createTestTrpc({
        'emergency.getEmergencyCards': () => [card],
        'emergency.getAlertSettings': getAlertSettings,
        'emergency.newAlert': newAlert,
      });
      render(<EmergencyComponent />, { wrapper: testTrpc.wrapper });
      await screen.findByText('Verletzte Person');
      await screen.findByText(getAlertSettings === fail ? 'Notruf' : 'Einsatzzentrale');
      fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowRight' });
      await waitFor(() =>
        expect(testTrpc.calls.map((call) => call.path)).toContain('emergency.newAlert'),
      );
      return testTrpc.calls.map((call) => call.path);
    };
    const number = { emergencyPhoneNumber: '+41 44 000 00 00' };

    it('raises the alarm, calls the Einsatzzentrale and opens the chat', async () => {
      await slide(() => number);

      await waitFor(() => expect(mockStartPhoneCall).toHaveBeenCalledWith('tel:+41440000000'));
      expect(mockPush).toHaveBeenCalledWith('/app/chat/c1');
    });

    it('only opens the chat when the call is switched off', async () => {
      await slide(() => ({ ...number, callAfterAlert: false }));

      await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/app/chat/c1'));
      expect(mockStartPhoneCall).not.toHaveBeenCalled();
    });

    it('stays on the page when the chat is not to open, and says that the alarm is out', async () => {
      await slide(() => ({ ...number, openChatAfterAlert: false }));

      expect(await screen.findByText('Alarm wurde ausgelöst')).toBeInTheDocument();
      expect(mockStartPhoneCall).toHaveBeenCalledTimes(1);
      expect(mockPush).not.toHaveBeenCalled();
    });

    it('calls also when the alarm could not be sent', async () => {
      await slide(() => number, fail);

      expect(await screen.findByText('Alarm fehlgeschlagen – bitte anrufen')).toBeInTheDocument();
      expect(mockStartPhoneCall).toHaveBeenCalledWith('tel:+41440000000');
    });

    it('never calls 112 by itself', async () => {
      await slide(fail);

      await waitFor(() => expect(mockPush).toHaveBeenCalled());
      expect(mockStartPhoneCall).not.toHaveBeenCalled();
    });
  });
});
