import LoginPage from '@/app/(onboarding)/login/page';
import { renderToString } from 'react-dom/server';

// The browser hydrates in the locale of the cookie, so server HTML in another language is a
// hydration error (React #418) and a flash of German.
let localeCookie: string | undefined;
let callbackCookie: string | undefined;

jest.mock('server-only', () => ({}));
jest.mock('next/headers', () => ({
  cookies: (): Promise<unknown> =>
    Promise.resolve({
      get: (name: string) => {
        const value = { 'next-locale': localeCookie, 'authjs.callback-url': callbackCookie }[name];
        return value === undefined ? undefined : { value };
      },
    }),
}));
jest.mock('next/navigation', () => ({
  redirect: (url: string): never => {
    throw new Error(`redirect to ${url}`);
  },
}));
jest.mock('@/utils/login-handler', () => ({ handleLogin: jest.fn() }));
jest.mock('@/config/environment-variables', () => ({
  environmentVariables: { APP_SUPPORT_EMAIL: 'support@example.com' },
}));
jest.mock('@/lib/db/prisma', () => ({ __esModule: true, default: {} }));
// The logo reads `@/config/environment-variables`, which throws without the deployment's env.
jest.mock('@/features/onboarding/components/centered-conveniat-logo', () => ({
  CenteredConveniatLogo: (): undefined => undefined,
}));

const renderPage = async (searchParameters: Record<string, string>): Promise<string> =>
  renderToString(await LoginPage({ searchParams: Promise.resolve(searchParameters) }));

describe('server-rendered login page', () => {
  it.each([
    [undefined, 'Anmelden mit Cevi.DB', 'Für diesen Inhalt musst du angemeldet sein.'],
    ['de', 'Anmelden mit Cevi.DB', 'Für diesen Inhalt musst du angemeldet sein.'],
    ['fr', 'Connexion avec Cevi.DB', 'Tu dois être connecté pour voir ce contenu.'],
    ['en', 'Login with Cevi.DB', 'You need to log in to see this content.'],
  ])('is in the language of the locale cookie: %s', async (cookie, button, reason) => {
    localeCookie = cookie;

    const html = await renderPage({ callbackUrl: '/api/documents/file/x.zip' });

    expect(html).toContain(button);
    expect(html).toContain(reason);
  });
});

describe('login page after a failed login', () => {
  beforeEach(() => {
    localeCookie = 'de';
    callbackCookie = undefined;
  });

  it('says what went wrong and leads back to where the login started', async () => {
    callbackCookie = 'https://conveniat27.ch/app/story';

    const html = await renderPage({ error: 'OAuthCallbackError' });

    expect(html).toContain('Die Anmeldung mit Cevi.DB hat nicht geklappt.');
    expect(html).toContain('href="/app/story"');
  });

  it('stays in the app when it does not know where the login started', async () => {
    const html = await renderPage({ error: 'Configuration' });

    expect(html).toContain('Die Anmeldung mit Cevi.DB hat nicht geklappt.');
    expect(html).not.toContain('Zurück');
  });

  it.each([
    ['de', 'Zugang gesperrt'],
    ['fr', 'Accès bloqué'],
    ['en', 'Access blocked'],
  ])('tells a blocked person so, and offers no new login: %s', async (locale, title) => {
    localeCookie = locale;

    const html = await renderPage({ error: 'blocked' });

    expect(html).toContain(title);
    expect(html).toContain('mailto:');
    expect(html).not.toMatch(/(mit|avec|with) Cevi\.DB/);
  });

  it('ignores the page of an earlier login when none failed', async () => {
    callbackCookie = 'https://conveniat27.ch/admin';

    expect(await renderPage({})).toContain('Einige Funktionen der App');
  });

  it.each([
    ['https://conveniat27.ch/admin/collections/forms', '%2Fadmin%2Fcollections%2Fforms'],
    ['https://conveniat27.ch/admin/login', '%2Fadmin%2Flogin'],
  ])('sends a login from %s to the login of the admin panel', async (cookie, target) => {
    callbackCookie = cookie;

    await expect(renderPage({ error: 'Configuration' })).rejects.toThrow(
      `redirect to /admin/login?callbackUrl=${target}&error=Configuration`,
    );
  });
});
