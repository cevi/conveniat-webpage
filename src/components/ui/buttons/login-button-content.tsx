import type { Locale, StaticTranslationString } from '@/types/types';
import type { LucideIcon } from 'lucide-react';
import { Loader2 } from 'lucide-react';
import type React from 'react';

/** What every login button says from the tap until the browser is at Cevi.DB. */
export const connectingText: StaticTranslationString = {
  en: 'Connecting…',
  de: 'Verbinde…',
  fr: 'Connexion…',
};

/** The icon and the text of a login button, and the spinner in their place while it waits. */
export const LoginButtonContent: React.FC<{
  isConnecting: boolean;
  locale: Locale;
  icon?: LucideIcon;
  children: React.ReactNode;
}> = ({ isConnecting, locale, icon: Icon, children }) => {
  if (isConnecting) {
    return (
      <>
        <Loader2 className="size-[1.2em] animate-spin" aria-hidden="true" />
        {connectingText[locale]}
      </>
    );
  }
  return (
    <>
      {Icon !== undefined && <Icon className="size-[1.2em]" aria-hidden="true" />}
      {children}
    </>
  );
};
