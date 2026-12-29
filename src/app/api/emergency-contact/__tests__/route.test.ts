const mockGetAlertSettings = jest.fn();
jest.mock('@/features/payload-cms/api/cached-globals', () => ({
  getAlertSettingsCached: (locale: string): unknown => mockGetAlertSettings(locale),
}));
const mockFindCards = jest.fn();
jest.mock('@/features/emergency/api/emergency-cards', () => ({
  findEmergencyCards: (locale: string): unknown => mockFindCards(locale),
}));
jest.mock('@/types/types', () => ({ i18nConfig: { locales: ['de', 'fr'] } }));

import { GET } from '@/app/api/emergency-contact/[file]/route';
import type { Locale } from '@/types/types';
import { emergencyContactPath } from '@/utils/emergency-contact';

const contactIn = (locale: Locale): Promise<Response> =>
  GET(new Request(`https://app.test${emergencyContactPath(locale)}`));

const help = {
  icon: 'HeartHandshake',
  title: 'Offenes Ohr',
  phoneNumbers: [{ number: '027 555 01 24' }],
};

const contact = (name: string, number: string): string[] => [
  'BEGIN:VCARD',
  'VERSION:3.0',
  `N:;${name};;;`,
  `FN:${name}`,
  `TEL;TYPE=WORK,VOICE:${number}`,
  'END:VCARD',
];

describe('the emergency numbers as contacts', () => {
  beforeEach(() => {
    mockGetAlertSettings
      .mockReset()
      .mockResolvedValue({ emergencyPhoneNumber: '+41 27 555 01 23' });
    mockFindCards.mockReset().mockResolvedValue([]);
  });

  it('are one file with a contact for each number, named in the language of the app', async () => {
    mockFindCards.mockResolvedValue([
      { icon: 'Phone', title: 'Autre', phoneNumbers: [{ number: '144' }] },
      { ...help, title: 'Une oreille; attentive' },
    ]);

    const response = await contactIn('fr');

    expect(response.headers.get('Content-Type')).toBe('text/vcard; charset=utf-8');
    expect(response.headers.get('Content-Disposition')).toBe(
      'inline; filename="conveniat27 Urgence.vcf"',
    );
    await expect(response.text()).resolves.toBe(
      [
        ...contact('conveniat27 Urgence', '+41275550123'),
        ...contact(String.raw`conveniat27 Une oreille\; attentive`, '0275550124'),
        '',
      ].join('\r\n'),
    );
    expect(mockFindCards).toHaveBeenCalledWith('fr');
  });

  it('are the Einsatzzentrale alone while no card for the psychological help is published', async () => {
    const response = await contactIn('de');

    await expect(response.text()).resolves.toBe(
      [...contact('conveniat27 Notfall', '+41275550123'), ''].join('\r\n'),
    );
  });

  it('are German for a language this deployment does not have', async () => {
    const response = await contactIn('en');

    await expect(response.text()).resolves.toContain('FN:conveniat27 Notfall');
    expect(mockGetAlertSettings).toHaveBeenCalledWith('de');
  });

  it('do not exist while no number is set', async () => {
    mockGetAlertSettings.mockResolvedValue({});
    mockFindCards.mockResolvedValue([help]);

    const response = await contactIn('de');

    expect(response.status).toBe(404);
  });
});
