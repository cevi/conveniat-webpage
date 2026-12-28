'use client';
import { Button } from '@/components/ui/buttons/button';
import { LoginButtonContent } from '@/components/ui/buttons/login-button-content';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import { useLogin } from '@/hooks/use-login';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { LogIn } from 'lucide-react';
import type React from 'react';

const loginText: StaticTranslationString = {
  de: 'Anmelden',
  en: 'Log In',
  fr: 'Connexion',
};

export const LoginButton: React.FC = () => {
  const locale = useCurrentLocale(i18nConfig) as Locale;
  const { login, isConnecting } = useLogin();

  return (
    <Button
      variant="primary"
      size="touch"
      className="w-full"
      disabled={isConnecting}
      onClick={() => login('/entrypoint')}
    >
      <LoginButtonContent isConnecting={isConnecting} locale={locale} icon={LogIn}>
        {loginText[locale]}
      </LoginButtonContent>
    </Button>
  );
};
