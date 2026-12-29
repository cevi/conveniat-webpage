const mockGetAlertSettings = jest.fn();
jest.mock('@/features/payload-cms/api/cached-globals', () => ({
  getAlertSettingsCached: (locale: string): unknown => mockGetAlertSettings(locale),
}));
jest.mock('@/types/types', () => ({ i18nConfig: { locales: ['de', 'fr'] } }));

import { GET } from '@/app/api/emergency-contact/notfall.vcf/route';

const contactIn = (locale: string): Promise<Response> =>
  GET(new Request(`https://app.test/api/emergency-contact/notfall.vcf?locale=${locale}`));

describe('the emergency number as a contact', () => {
  beforeEach(() => {
    mockGetAlertSettings
      .mockReset()
      .mockResolvedValue({ emergencyPhoneNumber: '+41 27 555 01 23' });
  });

  it('is a contact file with the name in the language of the app', async () => {
    const response = await contactIn('fr');

    expect(response.headers.get('Content-Type')).toBe('text/vcard; charset=utf-8');
    await expect(response.text()).resolves.toBe(
      [
        'BEGIN:VCARD',
        'VERSION:3.0',
        'N:;conveniat27 Urgence;;;',
        'FN:conveniat27 Urgence',
        'TEL;TYPE=WORK,VOICE:+41275550123',
        'END:VCARD',
        '',
      ].join('\r\n'),
    );
  });

  it('is German for a language this deployment does not have', async () => {
    const response = await contactIn('en');

    await expect(response.text()).resolves.toContain('FN:conveniat27 Notfall');
    expect(mockGetAlertSettings).toHaveBeenCalledWith('de');
  });

  it('does not exist while no number is set', async () => {
    mockGetAlertSettings.mockResolvedValue({});

    const response = await contactIn('de');

    expect(response.status).toBe(404);
  });
});
