'use client';
import { Button } from '@/components/ui/buttons/button';
import { useCurrentLocale } from '@/hooks/use-current-locale';
import type { Locale, StaticTranslationString } from '@/types/types';
import { i18nConfig } from '@/types/types';
import { LogIn } from 'lucide-react';
import { signIn } from 'next-auth/react';
import type React from 'react';

const loginText: StaticTranslationString = {
  de: 'Anmelden',
  en: 'Log In',
  fr: 'Connexion',
};

export const LoginButton: React.FC = () => {
  const locale = useCurrentLocale(i18nConfig) as Locale;

  return (
    <Button
      variant="primary"
      size="touch"
      className="w-full"
      onClick={() => {
        void signIn('cevi-db', { callbackUrl: '/entrypoint' });
      }}
    >
      <LogIn aria-hidden="true" />
      {loginText[locale]}
    </Button>
  );
};
