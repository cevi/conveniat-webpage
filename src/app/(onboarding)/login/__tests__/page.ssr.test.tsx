import LoginPage from '@/app/(onboarding)/login/page';
import { renderToString } from 'react-dom/server';

// The browser hydrates in the locale of the cookie, so server HTML in another language is a
// hydration error (React #418) and a flash of German.
let localeCookie: string | undefined;
let searchParameters = '';

jest.mock('server-only', () => ({}));
jest.mock('next/headers', () => ({
  cookies: (): Promise<unknown> =>
    Promise.resolve({
      get: (name: string) =>
        name === 'next-locale' && localeCookie !== undefined ? { value: localeCookie } : undefined,
    }),
}));
jest.mock('next/navigation', () => ({
  useSearchParams: (): URLSearchParams => new URLSearchParams(searchParameters),
}));
jest.mock('@/utils/login-handler', () => ({ handleLogin: jest.fn() }));
// The logo reads `@/config/environment-variables`, which throws without the deployment's env.
jest.mock('@/features/onboarding/components/centered-conveniat-logo', () => ({
  CenteredConveniatLogo: (): undefined => undefined,
}));

const renderPage = async (): Promise<string> => renderToString(await LoginPage({}));

describe('server-rendered login page', () => {
  it.each([
    [undefined, 'Anmelden mit Cevi.DB', 'Für diesen Inhalt musst du angemeldet sein.'],
    ['de', 'Anmelden mit Cevi.DB', 'Für diesen Inhalt musst du angemeldet sein.'],
    ['fr', 'Connexion avec Cevi.DB', 'Tu dois être connecté pour voir ce contenu.'],
    ['en', 'Login with Cevi.DB', 'You need to log in to see this content.'],
  ])('is in the language of the locale cookie: %s', async (cookie, button, reason) => {
    localeCookie = cookie;
    searchParameters = 'callbackUrl=%2Fapi%2Fdocuments%2Ffile%2Fx.zip';

    const html = await renderPage();

    expect(html).toContain(button);
    expect(html).toContain(reason);
  });
});
