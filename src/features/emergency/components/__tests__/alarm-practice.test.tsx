/**
 * @jest-environment jsdom
 */
import { AlarmPractice } from '@/features/emergency/components/alarm-practice';
import type { ProcedureHandler } from '@/trpc/test-trpc';
import { createTestTrpc } from '@/trpc/test-trpc';
import { fireEvent, render, screen } from '@testing-library/react';

jest.mock(
  '@/trpc/client',
  () =>
    jest.requireActual<typeof import('@/trpc/test-trpc')>('@/trpc/test-trpc').mockTrpcClientModule,
);
const mockRouter = { back: jest.fn(), replace: jest.fn(), push: jest.fn() };
jest.mock('next/navigation', () => ({ useRouter: (): typeof mockRouter => mockRouter }));
const mockStartPhoneCall = jest.fn();
jest.mock('@/features/emergency/utils/start-phone-call', () => ({
  startPhoneCall: (...args: unknown[]): unknown => mockStartPhoneCall(...args),
}));
let authStatus = 'authenticated';
jest.mock('@/hooks/use-auth-status', () => ({ useAuthStatus: (): string => authStatus }));
let isOnline = true;
jest.mock('@/hooks/use-online-status', () => ({ useOnlineStatus: (): boolean => isOnline }));

type Answer = { accuracy: number } | { code: number } | 'none';

/** A phone that answers the question for its location like this, or not at all. */
const mockGeolocation = (answer: Answer): jest.Mock => {
  const getCurrentPosition = jest.fn(
    (onSuccess: (found: object) => void, onError: (error: object) => void): void => {
      if (answer === 'none') return;
      if ('code' in answer) onError(answer);
      else onSuccess({ coords: { latitude: 47.35, longitude: 8.72, ...answer } });
    },
  );
  Object.defineProperty(navigator, 'geolocation', {
    value: { getCurrentPosition },
    configurable: true,
  });
  return getCurrentPosition;
};

const number = { emergencyPhoneNumber: '+41 44 000 00 00' };

const show = async (
  getAlertSettings: ProcedureHandler = () => number,
): Promise<ReturnType<typeof createTestTrpc>> => {
  const testTrpc = createTestTrpc({ 'emergency.getAlertSettings': getAlertSettings });
  render(<AlarmPractice locale="de" />, { wrapper: testTrpc.wrapper });
  await screen.findByText('Einsatzzentrale +41 44 000 00 00');
  return testTrpc;
};

const slideToTheEnd = (): void => {
  fireEvent.keyDown(screen.getByRole('slider', { name: 'Alarm üben' }), { key: 'ArrowRight' });
};

describe('AlarmPractice', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    authStatus = 'authenticated';
    isOnline = true;
    mockGeolocation({ accuracy: 12.4 });
  });

  afterEach(() => {
    Reflect.deleteProperty(navigator, 'geolocation');
  });

  it('sends nothing and calls nobody', async () => {
    const { calls } = await show();
    slideToTheEnd();

    expect(await screen.findByText('Es wurde nichts gesendet.')).toBeInTheDocument();
    expect(await screen.findByText('Standort gefunden')).toBeInTheDocument();
    expect(calls.map(({ path }) => path)).toEqual(['emergency.getAlertSettings']);
    expect(mockStartPhoneCall).not.toHaveBeenCalled();
    expect(mockRouter.push).not.toHaveBeenCalled();
  });

  it('asks for the location only once the person has slid', async () => {
    const getCurrentPosition = mockGeolocation({ accuracy: 12.4 });
    await show();
    expect(getCurrentPosition).not.toHaveBeenCalled();

    slideToTheEnd();
    expect(await screen.findByText('Auf 12 m genau')).toBeInTheDocument();
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
  });

  it('shows the result while the phone still asks for the location', async () => {
    mockGeolocation('none');
    await show();
    slideToTheEnd();

    expect(await screen.findByText('Standort wird gesucht …')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Fertig' })).toBeEnabled();
  });

  it('says how to allow a location that is blocked, and that the alarm works without it', async () => {
    mockGeolocation({ code: 1 });
    await show();
    slideToTheEnd();

    expect(await screen.findByText('Standort blockiert')).toBeInTheDocument();
    expect(screen.getByText('Der Alarm funktioniert auch ohne Standort')).toBeInTheDocument();
    expect(screen.getByText(/in den Einstellungen deines Handys/)).toBeInTheDocument();
  });

  it('does not call a location blocked that the phone could not find', async () => {
    mockGeolocation({ code: 3 });
    await show();
    slideToTheEnd();

    expect(await screen.findByText('Standort nicht gefunden')).toBeInTheDocument();
    expect(screen.queryByText(/in den Einstellungen deines Handys/)).toBeNull();
  });

  it('tells what the alarm does, as the settings have it', async () => {
    await show(() => ({ ...number, callAfterAlert: false, openChatAfterAlert: true }));
    slideToTheEnd();

    expect(await screen.findByText(/bekommt die Einsatzzentrale jetzt/)).toBeInTheDocument();
    expect(screen.getByText(/Im Chat könnt ihr euch schreiben/)).toBeInTheDocument();
    expect(screen.queryByText(/wählt ihre Nummer/)).toBeNull();
  });

  it.each([
    ['is not signed in', 'Nicht angemeldet', (): unknown => (authStatus = 'unauthenticated')],
    ['is offline', 'Kein Internet', (): unknown => (isOnline = false)],
  ])('promises no alarm to whoever %s', async (_, shown, arrange) => {
    arrange();
    await show();
    slideToTheEnd();

    expect(await screen.findByText(shown)).toBeInTheDocument();
    expect(screen.getByText(/geht im Notfall kein Alarm raus/)).toBeInTheDocument();
    expect(screen.queryByText(/bekommt die Einsatzzentrale jetzt/)).toBeNull();
  });

  it('keeps the real number in reach before and after the practice', async () => {
    await show();
    const name = /Echter Notfall\? Einsatzzentrale/;
    expect(screen.getByRole('link', { name })).toHaveAttribute('href', 'tel:+41440000000');

    slideToTheEnd();
    await screen.findByText('Es wurde nichts gesendet.');
    expect(screen.getByRole('link', { name })).toHaveAttribute('href', 'tel:+41440000000');
  });
});
