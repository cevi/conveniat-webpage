/**
 * @jest-environment jsdom
 */
import { SaveEmergencyContact } from '@/components/emergency-number/save-emergency-contact';
import { OwnNumberStep } from '@/features/onboarding/components/own-number-step';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const mockAssignLocation = jest.fn();
jest.mock('@/utils/assign-location', () => ({
  assignLocation: (url: string): unknown => mockAssignLocation(url),
}));
const mockIsIos = jest.fn(() => false);
jest.mock('@/utils/browser-detection', () => ({ isIosDevice: (): boolean => mockIsIos() }));
const mockIsNativeApp = jest.fn(() => false);
jest.mock('@/utils/standalone-check', () => ({
  isNativeAppWebView: (): boolean => mockIsNativeApp(),
}));

jest.mock('@/hooks/use-current-locale', () => ({ useCurrentLocale: (): string => 'de' }));

const mockSave = jest.fn<Promise<void>, [string]>();
let mockStored: string | null | undefined;
let mockHasFailed = false;
jest.mock('@/hooks/use-own-emergency-phone-number', () => ({
  useOwnEmergencyPhoneNumber: (): unknown => ({
    phoneNumber: mockStored,
    save: mockSave,
    remove: jest.fn(),
    isSaving: false,
    isRemoving: false,
    hasFailed: mockHasFailed,
  }),
}));

const CONTACTS = [
  { name: 'conveniat27 Notfall', phoneNumber: '+41 27 555 01 23' },
  { name: 'conveniat27 Offenes Ohr', phoneNumber: '+41 27 555 01 24' },
];
const FILE = '/api/emergency-contact/conveniat27%20Notfall.vcf?locale=de';

describe('saving the emergency numbers as contacts', () => {
  const copy = jest.fn<Promise<void>, [string]>();
  afterEach(() => {
    globalThis.AppWebViewNativeApp = undefined;
  });
  beforeEach(() => {
    jest.clearAllMocks();
    copy.mockResolvedValue();
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: copy },
      configurable: true,
    });
  });

  it.each([
    ['a browser', false, false, /Öffne jetzt «conveniat27\sNotfall»/],
    ['the Android app', true, false, /Wische vom oberen Rand .* tippe auf «conveniat27\sNotfall»/],
    ['Safari on an iPhone', false, true, /Speichern auf deinem Gerät/],
  ])('hands the contact file to %s and says what is left to do', async (_, isApp, isIos, hint) => {
    mockIsNativeApp.mockReturnValue(isApp);
    mockIsIos.mockReturnValue(isIos);
    const onHandedOver = jest.fn();
    render(<SaveEmergencyContact locale="de" contacts={CONTACTS} onHandedOver={onHandedOver} />);

    fireEvent.click(screen.getByRole('button', { name: 'In Kontakten speichern' }));

    expect(mockAssignLocation.mock.calls).toEqual([[FILE]]);
    await waitFor(() => expect(onHandedOver).toHaveBeenCalled());
    expect(screen.getByRole('status').textContent).toMatch(hint);
  });

  it('hands the contact file to an iPhone app build that shows it', () => {
    mockIsNativeApp.mockReturnValue(true);
    mockIsIos.mockReturnValue(true);
    globalThis.AppWebViewNativeApp = {
      version: '1.1.0',
      buildNumber: '20',
      platform: 'ios',
      contactFiles: true,
    };
    render(<SaveEmergencyContact locale="de" contacts={CONTACTS} />);

    fireEvent.click(screen.getByRole('button', { name: 'In Kontakten speichern' }));

    expect(mockAssignLocation.mock.calls).toEqual([[FILE]]);
    expect(screen.getByRole('status').textContent).toMatch(/Speichern auf deinem Gerät/);
    expect(screen.queryByRole('button', { name: /^Kopieren/ })).toBeNull();
  });

  it('copies one number at a time in an iPhone app build that cannot open a contact file', async () => {
    mockIsNativeApp.mockReturnValue(true);
    mockIsIos.mockReturnValue(true);
    globalThis.AppWebViewNativeApp = { version: '1.0.8', buildNumber: '18', platform: 'ios' };
    render(<SaveEmergencyContact locale="de" contacts={CONTACTS} />);

    fireEvent.click(screen.getByRole('button', { name: 'Kopieren: conveniat27 Offenes Ohr' }));

    const hint = await screen.findByRole('status');
    expect(hint.textContent).toMatch(/conveniat27\sOffenes\sOhr/);
    expect(copy).toHaveBeenCalledWith('+41 27 555 01 24');
    expect(mockAssignLocation).not.toHaveBeenCalled();
  });
});

const type = (value: string): void => {
  fireEvent.change(screen.getByRole('textbox', { name: 'Deine Handynummer' }), {
    target: { value },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Nummer speichern' }));
};

describe('asking for the own number', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSave.mockResolvedValue();
    mockStored = null;
    mockHasFailed = false;
  });

  it('goes on once the number is stored', async () => {
    const onContinue = jest.fn();
    render(<OwnNumberStep locale="de" onContinue={onContinue} />);

    type('079 555 01 23');

    await waitFor(() => expect(onContinue).toHaveBeenCalled());
    expect(mockSave).toHaveBeenCalledWith('+41795550123');
  });

  it('takes a number from another country with the code chosen from the list', async () => {
    render(<OwnNumberStep locale="de" onContinue={jest.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Vorwahl +41' }));
    fireEvent.change(await screen.findByRole('searchbox'), { target: { value: 'osterr' } });
    fireEvent.click(screen.getByRole('button', { name: /Österreich/ }));
    type('0664 555 0123');

    await waitFor(() => expect(mockSave).toHaveBeenCalledWith('+436645550123'));
  });

  it('takes the country code out of a number that is pasted with one', async () => {
    render(<OwnNumberStep locale="de" onContinue={jest.fn()} />);

    type('+49 151 5550 1234');

    expect(screen.getByRole('button', { name: 'Vorwahl +49' })).toBeTruthy();
    await waitFor(() => expect(mockSave).toHaveBeenCalledWith('+4915155501234'));
  });

  it('stays on an incomplete number and says so', () => {
    const onContinue = jest.fn();
    render(<OwnNumberStep locale="de" onContinue={onContinue} />);

    type('079 555');

    expect(screen.getByRole('alert').textContent).toContain('Prüfe die Vorwahl');
    expect(mockSave).not.toHaveBeenCalled();
    expect(onContinue).not.toHaveBeenCalled();
  });

  it('does not go on when the server did not take the number', async () => {
    mockSave.mockRejectedValue(new Error('offline'));
    mockHasFailed = true;
    const onContinue = jest.fn();
    render(<OwnNumberStep locale="de" onContinue={onContinue} />);

    type('079 555 01 23');

    await waitFor(() => expect(mockSave).toHaveBeenCalled());
    expect(screen.getByRole('alert').textContent).toContain('nicht geklappt');
    expect(onContinue).not.toHaveBeenCalled();
  });

  it('shows the number stored earlier', () => {
    mockStored = '+41795550123';
    render(<OwnNumberStep locale="de" onContinue={jest.fn()} />);

    expect(screen.getByRole<HTMLInputElement>('textbox').value).toBe('79 555 01 23');
    expect(screen.getByRole('button', { name: 'Vorwahl +41' })).toBeTruthy();
  });
});
