const SECRET = 'a-very-secret-value';
const mockEnvironment: Record<string, unknown> = {};
jest.mock('@/config/environment-variables', () => ({
  // a variable without a value of its own holds the secret, so showing one fails the test
  get environmentVariables(): unknown {
    return new Proxy(mockEnvironment, {
      get: (target, name): unknown =>
        name in target ? target[String(name)] : 'a-very-secret-value',
    });
  },
}));

import { listServerSettings } from '@/features/payload-cms/payload-cms/feature-flags/server-settings';

const valueOf = (variable: string): unknown =>
  listServerSettings('de')
    .flatMap(({ settings }) => settings)
    .find((setting) => setting.variable === variable)?.value;

beforeEach(() => {
  for (const name of Object.keys(mockEnvironment)) delete mockEnvironment[name];
});

describe('the settings of the server', () => {
  it('says of a key only whether it is there', () => {
    expect(valueOf('GEMINI_API_KEY')).toBe(true);
    expect(valueOf('GOOGLE_TRANSLATE_API_KEY')).toBe(true);
    mockEnvironment['GEMINI_API_KEY'] = undefined;
    expect(valueOf('GEMINI_API_KEY')).toBe(false);
  });

  it('shows the value of nothing but what is known to be harmless', () => {
    const shown = listServerSettings('de')
      .flatMap(({ settings }) => settings)
      .filter(({ value }) => value === SECRET)
      .map(({ variable }) => variable)
      .filter((variable) => !variable.startsWith('FEATURE_ENABLE_'));
    expect(shown).toEqual([
      'ENABLE_NODEMAILER',
      'NFC_ALLOW_UNSIGNED_TAGS',
      'BILLING_ALLOW_REGENERATE_ALL',
      'BACKGROUND_EMAIL_HOURLY_LIMIT',
      'CEVI_DB_REFRESH_TOKEN_LIFETIME_DAYS',
      'APP_SUPPORT_EMAIL',
      'CAMP_MAP_INITIAL_MAP_CENTER',
      'CAMP_MAP_INITIAL_ZOOM',
      'CAMP_MAP_INITIAL_BEARING',
      'NEXT_PUBLIC_NAVIGATION_MODE',
      'NEXT_PUBLIC_ENABLED_LOCALES',
    ]);
  });

  it('counts the relay for calls as on only with both of its variables', () => {
    expect(valueOf('CALL_TURN_URLS, CALL_TURN_SECRET')).toBe(true);
    mockEnvironment['CALL_TURN_SECRET'] = undefined;
    expect(valueOf('CALL_TURN_URLS, CALL_TURN_SECRET')).toBe(false);
  });
});
