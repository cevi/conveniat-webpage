import { environmentVariables } from '@/config/environment-variables';

/**
 * Keeps a login of the website in the browser it was started in, on an Android phone that has our
 * native app.
 *
 * Cevi.DB redirects to `/api/auth/callback/...`, which the app does not open, and Auth.js redirects
 * on to the page the login started from, which the app does open. Chrome counts both as one
 * redirect chain that came from Cevi.DB, and hands such a chain to an app as soon as one of its
 * addresses belongs to it. The user then stands in the app, and the browser is stuck on the login
 * form of Cevi.DB.
 *
 * Chrome never leaves for an app from a page of the same host that the app could open too. So the
 * callback answers with a page that takes the target address as its own and reloads: the browser is
 * already there, and no redirect is left to hand over. A `location.replace` or a `Refresh` would
 * still be part of the chain.
 * See `shouldStayWithinHost` in Chromium's `components/external_intents`.
 *
 * Every browser gets this page, because Chrome on Android hides behind the name of a desktop browser
 * when "Desktop site" is on.
 */

const CALLBACK_PATH = '/api/auth/callback/';

/** The name our native apps add to the user agent, and the mark of any Android WebView. */
const NATIVE_APP_USER_AGENT = /Conveniat27App\/|KonektaApp\/|; wv\)/;

/** Our native app completes its own login in its WebView, with the redirect. */
const isNativeApp = (request: Request): boolean =>
  NATIVE_APP_USER_AGENT.test(request.headers.get('user-agent') ?? '');

/** Path, query and fragment of a redirect to a page of this website, `undefined` for any other. */
const targetOnThisWebsite = (location: string): string | undefined => {
  try {
    const target = new URL(location, environmentVariables.APP_HOST_URL);
    if (target.origin !== new URL(environmentVariables.APP_HOST_URL).origin) return undefined;
    return `${target.pathname}${target.search}${target.hash}`;
  } catch {
    return undefined;
  }
};

/** A string literal that cannot close the script element it stands in. */
const asScriptString = (value: string): string =>
  JSON.stringify(value).replaceAll('<', String.raw`\u003C`);

const asAttribute = (value: string): string =>
  value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');

/**
 * Turns the redirect that ends a website login into a page that stays in the browser.
 *
 * @param request - any request to the Auth.js route
 * @param response - the answer of Auth.js to it
 * @returns the page, with the cookies of the redirect, or `response` itself when it is not a
 *   redirect of a login callback to a page of this website, or when our native app asked
 */
export const keepLoginInBrowser = (request: Request, response: Response): Response => {
  const { pathname } = new URL(request.url);
  const location = response.headers.get('location');
  if (!pathname.startsWith(CALLBACK_PATH) || location === null || isNativeApp(request)) {
    return response;
  }

  const target = targetOnThisWebsite(location);
  if (target === undefined) return response;

  const headers = new Headers(response.headers);
  headers.delete('location');
  headers.set('content-type', 'text/html; charset=utf-8');
  headers.set('cache-control', 'no-store');
  return new Response(
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>…</title>` +
      `<noscript><meta http-equiv="refresh" content="0;url=${asAttribute(target)}"></noscript>` +
      `<script>history.replaceState(null,'',${asScriptString(target)});location.reload()</script>`,
    { status: 200, headers },
  );
};
