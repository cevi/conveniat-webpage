import { pageWithoutLogin } from '@/app/(onboarding)/login/page-without-login';

it.each([
  undefined,
  '/entrypoint',
  '/entrypoint?chatId=1',
  '/app/chat/1',
  '/api/documents/file/x.zip',
])('does not lead somebody without a login back to one: %s', (returnPath) => {
  expect(pageWithoutLogin(returnPath)).toBe('/app/dashboard');
});

it.each(['/', '/konzepte/anreise', '/apinette'])(
  'goes back to a page of the website: %s',
  (path) => {
    expect(pageWithoutLogin(path)).toBe(path);
  },
);
