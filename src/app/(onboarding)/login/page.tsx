import { LoginBlockedScreen } from '@/app/(onboarding)/login/login-blocked-screen';
import { LoginScreen } from '@/app/(onboarding)/login/login-screen';
import { environmentVariables } from '@/config/environment-variables';
import { USER_BLOCKED_ERROR } from '@/features/next-auth/user-blocks/user-blocks';
import {
  resolveLoginReturnPath,
  returnsToAdminPanel,
} from '@/features/payload-cms/payload-cms/components/login-page/login-return-path';
import { supportMailLink } from '@/features/settings/utils/support-mail';
import { getLocaleFromCookies } from '@/utils/get-locale-from-cookies';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type React from 'react';

/** Auth.js prefixes its cookies with `__Secure-` whenever the site is served over HTTPS. */
const CALLBACK_COOKIE_NAMES = ['__Secure-authjs.callback-url', 'authjs.callback-url'];

const firstValue = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

/**
 * The login page, for a link that needs a login, like a file in a chat, and for every login that
 * failed, wherever on the site it started. One from the admin panel is sent on to the panel's own
 * login page.
 *
 * A link names the page to return to in `?callbackUrl`. A failed login names nothing but
 * `?error`, and only Auth.js's callback cookie still knows where it started. That cookie outlives
 * the login it was set for, so it counts after a failure only.
 *
 * No `[locale]` segment names its language, so it is read from the cookie on the server, as the
 * layout does for `<html lang>`, and the browser hydrates the same text. The layout already ties
 * the document to the request, so these reads take nothing out of the prerendered shell.
 */
const LoginPage: React.FC<{
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}> = async ({ searchParams }) => {
  const parameters = await searchParams;
  const error = firstValue(parameters['error']) ?? '';
  const hasFailed = error !== '';

  const cookieStore = hasFailed ? await cookies() : undefined;
  const returnPath = resolveLoginReturnPath([
    firstValue(parameters['callbackUrl']),
    ...CALLBACK_COOKIE_NAMES.map((name) => cookieStore?.get(name)?.value),
  ]);

  if (returnPath !== undefined && returnsToAdminPanel(returnPath)) {
    const search = new URLSearchParams({
      callbackUrl: returnPath,
      ...(hasFailed ? { error } : {}),
    });
    redirect(`/admin/login?${search.toString()}`);
  }

  const locale = await getLocaleFromCookies();
  if (error === USER_BLOCKED_ERROR) {
    return (
      <LoginBlockedScreen
        locale={locale}
        returnPath={returnPath}
        contactHref={supportMailLink(environmentVariables.APP_SUPPORT_EMAIL, locale)}
      />
    );
  }
  return <LoginScreen locale={locale} returnPath={returnPath} hasFailed={hasFailed} />;
};

export default LoginPage;
