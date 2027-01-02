/**
 * @jest-environment jsdom
 */
import { OfflineBanner, OfflineNoteProvider } from '@/components/offline-banner';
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
let mockBuiltInNumber: string | undefined;
jest.mock('@/config/emergency-phone-number', () => ({
  get BUILT_IN_EMERGENCY_PHONE_NUMBER(): string | undefined {
    return mockBuiltInNumber;
  },
}));
const mockPush = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: (): object => ({ push: mockPush }) }));
const mockStartPhoneCall = jest.fn();
jest.mock('@/features/emergency/utils/start-phone-call', () => ({
  startPhoneCall: (...args: unknown[]): unknown => mockStartPhoneCall(...args),
}));
jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));
let authStatus = 'authenticated';
jest.mock('@/hooks/use-auth-status', () => ({ useAuthStatus: (): string => authStatus }));
const mockGetSession = jest.fn();
jest.mock('next-auth/react', () => ({ getSession: (): unknown => mockGetSession() }));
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
const noAnswer: ProcedureHandler = () => new Promise(() => {});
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

const slideToTheEnd = (): void => {
  fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowRight' });
};

const raised = { success: true, redirectUrl: '/app/chat/c1', chatId: 'c1' };

/** An alarm the server answers only when told to. */
const slowAlarm = (): { newAlert: ProcedureHandler; answer: () => void } => {
  const { promise, resolve } = Promise.withResolvers<object>();
  return {
    newAlert: () => promise,
    answer: () => resolve(raised),
  };
};

/** A phone that says where it is once `locate` is called, like after the person allowed it. */
const mockGeolocation = (): { locate: () => void } => {
  const { promise, resolve } = Promise.withResolvers<boolean>();
  const position = { coords: { latitude: 47.35, longitude: 8.72 }, timestamp: 0 };
  Object.defineProperty(navigator, 'geolocation', {
    value: {
      getCurrentPosition: (onSuccess: (found: object) => void): void => {
        void promise.then(() => onSuccess({ ...position, toJSON: () => position }));
      },
    },
    configurable: true,
  });
  return { locate: () => resolve(true) };
};

const wait = (milliseconds: number): Promise<void> =>
  act(() => jest.advanceTimersByTimeAsync(milliseconds));

describe('EmergencyComponent', () => {
  afterEach(() => {
    mockBuiltInNumber = undefined;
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

  it('offers the number of the build when the phone never loaded the settings', () => {
    mockBuiltInNumber = '+41 44 111 11 11';
    isOnline = false;
    act(() => onlineManager.setOnline(false));
    renderEmergency(() => [card]);

    for (const name of ['Einsatzzentrale, +41 44 111 11 11: Anrufen', 'Notfall anrufen']) {
      expect(screen.getByRole('link', { name })).toHaveAttribute('href', 'tel:+41441111111');
    }
  });

  it('prefers the number of the settings to the one of the build', async () => {
    mockBuiltInNumber = '+41 44 111 11 11';
    renderEmergency(
      () => [card],
      undefined,
      () => ({ emergencyPhoneNumber: '+41 44 000 00 00' }),
    );

    expect(
      await screen.findByRole('link', { name: 'Einsatzzentrale, +41 44 000 00 00: Anrufen' }),
    ).toBeInTheDocument();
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

  it('leads to the page that practises the alarm', async () => {
    renderEmergency(() => [card]);

    expect(await screen.findByRole('link', { name: /Alarm üben/ })).toHaveAttribute(
      'href',
      '/app/emergency/practice',
    );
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

  describe('how old the number is, offline', () => {
    const DAY = 24 * 60 * 60 * 1000;

    const showOffline = (settingsAge?: number, cardsAge?: number): void => {
      isOnline = false;
      onlineManager.setOnline(false);
      const {
        trpc,
        queryClient,
        wrapper: Wrapper,
      } = createTestTrpc({
        'emergency.getAlertSettings': noAnswer,
        'emergency.getEmergencyCards': noAnswer,
      });
      const save = (key: readonly unknown[], data: unknown, age: number | undefined): void => {
        if (age !== undefined) queryClient.setQueryData(key, data, { updatedAt: Date.now() - age });
      };
      save(
        trpc.emergency.getAlertSettings.queryKey(),
        { emergencyPhoneNumber: '+41 44 000 00 00' },
        settingsAge,
      );
      save(trpc.emergency.getEmergencyCards.queryKey(), [card], cardsAge);
      render(
        <Wrapper>
          <OfflineNoteProvider>
            <OfflineBanner locale="de" />
            <EmergencyComponent />
          </OfflineNoteProvider>
        </Wrapper>,
      );
    };

    beforeEach(() => {
      globalThis.ResizeObserver = class {
        observe(): void {}
        disconnect(): void {}
        unobserve(): void {}
      };
    });

    it('stands in the banner, also without the cards', () => {
      showOffline(DAY);
      expect(screen.getByText(/^Stand: gestern, /)).toBeInTheDocument();
      expect(
        screen.getByRole('link', { name: /Einsatzzentrale, \+41 44 000 00 00/ }),
      ).toBeVisible();
    });

    it('is that of the cards when they are older', () => {
      showOffline(0, DAY);
      expect(screen.getByText(/^Stand: gestern, /)).toBeInTheDocument();
    });

    it('is not there for the number of the build', () => {
      showOffline();
      expect(screen.getByRole('link', { name: /^Notruf, 112/ })).toBeVisible();
      expect(screen.queryByText(/^Stand: /)).toBeNull();
    });
  });

  describe('the slider', () => {
    /** Shows the page with the settings loaded, or without them when `isLoaded` is false. */
    const show = async (
      getAlertSettings: ProcedureHandler,
      newAlert: ProcedureHandler,
      isLoaded = getAlertSettings !== fail,
    ): Promise<ReturnType<typeof createTestTrpc> & { unmount: () => void; again: () => void }> => {
      const testTrpc = createTestTrpc({
        'emergency.getEmergencyCards': () => [card],
        'emergency.getAlertSettings': getAlertSettings,
        'emergency.newAlert': newAlert,
        'emergency.addAlertLocation': addAlertLocation,
        'chat.chatDetails': () => null,
        'chat.infiniteMessages': () => ({ items: [], nextCursor: undefined }),
      });
      const { unmount, rerender } = render(<EmergencyComponent />, { wrapper: testTrpc.wrapper });
      await screen.findByText('Verletzte Person');
      const knowsNumber = isLoaded || mockBuiltInNumber !== undefined;
      await screen.findByText(knowsNumber ? 'Einsatzzentrale' : 'Notruf');
      return { ...testTrpc, unmount, again: () => rerender(<EmergencyComponent />) };
    };
    const addAlertLocation = jest.fn();
    const slide = async (
      getAlertSettings: ProcedureHandler,
      newAlert: ProcedureHandler = () => raised,
    ): Promise<void> => {
      await show(getAlertSettings, newAlert);
      slideToTheEnd();
    };

    beforeEach(() => {
      jest.useFakeTimers({ advanceTimers: true });
      mockPush.mockClear();
      mockStartPhoneCall.mockClear();
      addAlertLocation.mockClear();
      authStatus = 'authenticated';
    });

    afterEach(() => {
      jest.useRealTimers();
      Reflect.deleteProperty(navigator, 'geolocation');
    });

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

      await wait(8000);
      expect(await screen.findByText('Alarm fehlgeschlagen – bitte anrufen')).toBeInTheDocument();
      expect(mockStartPhoneCall).toHaveBeenCalledWith('tel:+41440000000');
    });

    it.each([undefined, '+41 44 111 11 11'])(
      'calls nobody by itself without the settings',
      async (builtIn) => {
        mockBuiltInNumber = builtIn;
        await slide(fail);

        expect(await screen.findByText('Alarm wurde ausgelöst')).toBeInTheDocument();
        expect(mockStartPhoneCall).not.toHaveBeenCalled();
      },
    );

    it('calls after three seconds when the server does not answer the alarm', async () => {
      await slide(() => number, slowAlarm().newAlert);

      await wait(2500);
      expect(mockStartPhoneCall).not.toHaveBeenCalled();
      await wait(1000);
      expect(mockStartPhoneCall).toHaveBeenCalledWith('tel:+41440000000');
    });

    it('sends the alarm while the phone still asks for the location, and the location later', async () => {
      const { locate } = mockGeolocation();
      const newAlert = jest.fn(() => raised);
      await slide(() => ({ ...number, openChatAfterAlert: false }), newAlert);

      await wait(1200);
      expect(newAlert).toHaveBeenCalledWith(expect.objectContaining({ location: undefined }));
      // the call would cover the question
      expect(mockStartPhoneCall).not.toHaveBeenCalled();

      locate();
      await waitFor(() =>
        expect(addAlertLocation).toHaveBeenCalledWith({
          chatId: 'c1',
          location: { coords: { latitude: 47.35, longitude: 8.72 }, timestamp: 0 },
        }),
      );
      expect(mockStartPhoneCall).toHaveBeenCalledTimes(1);
    });

    it('calls after three seconds when nobody answers the question for the location', async () => {
      mockGeolocation();
      await slide(() => number);

      await wait(3200);
      expect(mockStartPhoneCall).toHaveBeenCalledTimes(1);
      expect(addAlertLocation).not.toHaveBeenCalled();
    });

    it('sends the location with the alarm when the phone knows it', async () => {
      mockGeolocation().locate();
      const newAlert = jest.fn(() => raised);
      await slide(() => number, newAlert);

      await waitFor(() => expect(mockStartPhoneCall).toHaveBeenCalled());
      expect(newAlert).toHaveBeenCalledWith(
        expect.objectContaining({
          location: { coords: { latitude: 47.35, longitude: 8.72 }, timestamp: 0 },
        }),
      );
      expect(addAlertLocation).not.toHaveBeenCalled();
    });

    it('sends the same alarm again when it did not get through', async () => {
      const newAlert = jest.fn<unknown, [unknown]>(() => raised);
      newAlert.mockImplementationOnce(fail);
      await slide(() => number, newAlert);

      await wait(1500);
      expect(newAlert).toHaveBeenCalledTimes(2);
      expect(newAlert.mock.calls[1]).toEqual(newAlert.mock.calls[0]);
      expect(newAlert.mock.calls[0]?.[0]).toHaveProperty('alertId', expect.any(String));
      expect(mockPush).toHaveBeenCalledWith('/app/chat/c1');
    });

    it('does not send an alarm again that the server refused', async () => {
      const newAlert = jest.fn((): object => {
        throw testTrpcError('BAD_REQUEST');
      });
      await slide(() => number, newAlert);

      expect(await screen.findByText('Alarm fehlgeschlagen – bitte anrufen')).toBeInTheDocument();
      expect(newAlert).toHaveBeenCalledTimes(1);
    });

    it('waits for the session that is still loading, and sends the alarm then', async () => {
      authStatus = 'loading';
      mockGetSession.mockReturnValue(Promise.withResolvers().promise);
      const newAlert = jest.fn(() => raised);
      const { again } = await show(() => number, newAlert);
      slideToTheEnd();

      await wait(500);
      expect(newAlert).not.toHaveBeenCalled();
      authStatus = 'authenticated';
      again();
      await waitFor(() => expect(newAlert).toHaveBeenCalledTimes(1));
    });

    it('sends the alarm also when the person leaves before the session is there', async () => {
      authStatus = 'loading';
      const session = Promise.withResolvers<object>();
      mockGetSession.mockReturnValue(session.promise);
      const newAlert = jest.fn(() => raised);
      const { unmount } = await show(() => number, newAlert);
      slideToTheEnd();

      unmount();
      session.resolve({ user: {} });
      await waitFor(() => expect(newAlert).toHaveBeenCalledTimes(1));
    });

    it('calls and sends no alarm when the session turns out to be missing', async () => {
      authStatus = 'loading';
      mockGetSession.mockResolvedValue(null);
      const newAlert = jest.fn(() => raised);
      await slide(() => number, newAlert);

      await waitFor(() => expect(mockStartPhoneCall).toHaveBeenCalledTimes(1));
      expect(newAlert).not.toHaveBeenCalled();
    });

    it('calls the number that arrives while the alarm is on its way', async () => {
      const settings = Promise.withResolvers<object>();
      const { newAlert, answer } = slowAlarm();
      await show(() => settings.promise, newAlert, false);
      slideToTheEnd();

      settings.resolve(number);
      await screen.findByText('Einsatzzentrale');
      answer();
      await waitFor(() => expect(mockStartPhoneCall).toHaveBeenCalledWith('tel:+41440000000'));
    });

    it('calls once, however late the answer to the alarm is', async () => {
      const { newAlert, answer } = slowAlarm();
      await slide(() => number, newAlert);

      await wait(3500);
      answer();
      await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/app/chat/c1'));
      expect(mockStartPhoneCall).toHaveBeenCalledTimes(1);
    });

    it('does not call when the person has already done so', async () => {
      const { newAlert, answer } = slowAlarm();
      await slide(() => number, newAlert);

      fireEvent.click(screen.getByRole('link', { name: /Einsatzzentrale/ }));
      await wait(3500);
      answer();
      await waitFor(() => expect(mockPush).toHaveBeenCalled());
      expect(mockStartPhoneCall).not.toHaveBeenCalled();
    });

    it('does not call when the person taps the number in the chat that opened', async () => {
      mockGeolocation();
      const { unmount } = await show(
        () => number,
        () => raised,
      );
      slideToTheEnd();
      await wait(1500);
      expect(mockPush).toHaveBeenCalledWith('/app/chat/c1');

      unmount();
      render(<a href="tel:+41440000000">Anrufknopf im Chat</a>);
      fireEvent.click(screen.getByText('Anrufknopf im Chat'));
      await wait(2500);
      expect(mockStartPhoneCall).not.toHaveBeenCalled();
    });

    it('calls but does not open the chat when the person has left the page', async () => {
      const { newAlert, answer } = slowAlarm();
      const { unmount } = await show(() => number, newAlert);
      slideToTheEnd();

      unmount();
      await wait(3500);
      answer();
      await wait(100);
      expect(mockStartPhoneCall).toHaveBeenCalledTimes(1);
      expect(mockPush).not.toHaveBeenCalled();
    });
  });
});
