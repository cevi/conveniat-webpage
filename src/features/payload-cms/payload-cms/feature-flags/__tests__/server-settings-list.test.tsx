const mockEnvironment: Record<string, unknown> = {};
jest.mock('@/config/environment-variables', () => ({
  // every variable holds a text of its own, by which the tests find it on the page
  get environmentVariables(): unknown {
    return new Proxy(mockEnvironment, {
      get: (target, name): unknown =>
        name in target ? target[String(name)] : `value-of-${String(name)};`,
    });
  },
}));
const mockShow = ({ children }: { children: React.ReactNode }): React.ReactNode => children;
jest.mock('@payloadcms/ui', () => ({
  Banner: (properties: { children: React.ReactNode }): React.ReactNode => mockShow(properties),
  Pill: (properties: { children: React.ReactNode }): React.ReactNode => mockShow(properties),
  Popup: (properties: { children: React.ReactNode }): React.ReactNode => mockShow(properties),
}));

import { listServerSettings } from '@/features/payload-cms/payload-cms/feature-flags/server-settings';
import { ServerSettingsList } from '@/features/payload-cms/payload-cms/feature-flags/server-settings-list';
import type { ServerVariable } from '@/features/payload-cms/payload-cms/feature-flags/server-variables';
import { SERVER_VARIABLES } from '@/features/payload-cms/payload-cms/feature-flags/server-variables';
import type React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const LOCALES = ['de', 'en', 'fr'] as const;

const variablesThat = (isMeant: (name: ServerVariable) => boolean): ServerVariable[] =>
  (Object.keys(SERVER_VARIABLES) as ServerVariable[]).filter((name) => isMeant(name));

/** All that reaches the browser, and the settings it is made of. */
const everythingShown = (): string =>
  LOCALES.map(
    (locale) =>
      JSON.stringify(listServerSettings(locale)) +
      renderToStaticMarkup(
        <ServerSettingsList
          guideUrl="/konzepte/feature-flags"
          adminRoute="/admin"
          locale={locale}
        />,
      ),
  ).join('\n');

const valueOf = (variable: ServerVariable): unknown =>
  listServerSettings('de')
    .flatMap(({ settings }) => settings)
    .find(({ variables }) => variables.includes(variable))?.value;

beforeEach(() => {
  for (const name of Object.keys(mockEnvironment)) delete mockEnvironment[name];
});

describe('the settings of the server', () => {
  it('shows the value of no variable that is not meant to be read', () => {
    const shown = everythingShown();
    const leaked = variablesThat(
      (name) => SERVER_VARIABLES[name] !== 'value' && shown.includes(`value-of-${name};`),
    );
    expect(leaked).toEqual([]);
  });

  it('lists every variable that is not hidden, and no other', () => {
    const listed = listServerSettings('de').flatMap(({ settings }) =>
      settings.flatMap(({ variables }) => variables),
    );
    expect(listed.toSorted()).toEqual(
      variablesThat((name) => SERVER_VARIABLES[name] !== 'hidden').toSorted(),
    );
  });

  it('lets nobody declare a password, a key or an address with a login readable', () => {
    // a number of days, which only has the word in its name
    const harmless = new Set<ServerVariable>(['CEVI_DB_REFRESH_TOKEN_LIFETIME_DAYS']);
    const readable = variablesThat(
      (name) =>
        SERVER_VARIABLES[name] === 'value' &&
        /(^|_)(SECRET|PASS(WORD)?|TOKEN|KEY|CREDENTIALS?|DATABASE|URI|URLS?)(_|$)/.test(name) &&
        !harmless.has(name),
    );
    expect(readable).toEqual([]);
  });

  it('says of a key only whether it is there', () => {
    expect(valueOf('GEMINI_API_KEY')).toBe(true);
    mockEnvironment['GEMINI_API_KEY'] = undefined;
    expect(valueOf('GEMINI_API_KEY')).toBe(false);
  });

  it('counts the relay for calls as on only with both of its variables', () => {
    expect(valueOf('CALL_TURN_URLS')).toBe(true);
    mockEnvironment['CALL_TURN_SECRET'] = undefined;
    expect(valueOf('CALL_TURN_URLS')).toBe(false);
  });
});
