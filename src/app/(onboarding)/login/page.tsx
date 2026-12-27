import { LoginScreen } from '@/app/(onboarding)/login/login-screen';
import { getLocaleFromCookies } from '@/utils/get-locale-from-cookies';
import type React from 'react';

/**
 * The login page. No `[locale]` segment names its language, so it is read from the cookie on the
 * server, as the layout does for `<html lang>`, and the browser hydrates the same text. The
 * layout already ties the document to the request, so this read takes nothing out of the
 * prerendered shell.
 */
const LoginPage: React.FC = async () => {
  const locale = await getLocaleFromCookies();
  return <LoginScreen locale={locale} />;
};

export default LoginPage;
