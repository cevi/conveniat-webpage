import type { StaticTranslationString } from '@/types/types';
import { BellOff, CircleAlert } from 'lucide-react';
import type React from 'react';

export const turnOnPushText: StaticTranslationString = {
  de: 'Push einschalten',
  en: 'Turn on push',
  fr: 'Activer le push',
};

export const continueWithoutPushText: StaticTranslationString = {
  de: 'Ohne Push weiter',
  en: 'Continue without push',
  fr: 'Continuer sans push',
};

const whyPushText: StaticTranslationString = {
  de: 'Im Notfall warnt dich die App per Push, selbst wenn sie zu ist. So erreichen dich auch neue Nachrichten.',
  en: 'In an emergency the app warns you by push, even when it is closed. New messages reach you this way too.',
  fr: 'En cas d’urgence, l’app t’alerte par push, même fermée. Les nouveaux messages t’arrivent aussi comme ça.',
};

const withoutPushText: StaticTranslationString = {
  de: 'Ohne Push siehst du eine Warnung erst, wenn du in der App die Chats öffnest.',
  en: 'Without push you only see a warning once you open the chats in the app.',
  fr: 'Sans push, tu ne vois une alerte qu’en ouvrant les chats dans l’app.',
};

/** What push is for. */
export const WhyPush: React.FC<{ locale: 'de' | 'fr' | 'en' }> = ({ locale }) => (
  <p className="mb-4 text-[15px] leading-normal text-balance text-green-700">
    {whyPushText[locale]}
  </p>
);

/** Why push could not be turned on. */
export const PushError: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p
    role="alert"
    className="bg-danger-soft text-danger-text flex items-start gap-2.5 rounded-xl p-3 text-left text-[15px] leading-normal"
  >
    <CircleAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
    <span>{children}</span>
  </p>
);

/** What somebody misses without push, after `children`, the reason why it is off. */
export const WithoutPushNotice: React.FC<{
  locale: 'de' | 'fr' | 'en';
  children?: React.ReactNode;
}> = ({ locale, children }) => (
  <div className="bg-quiet flex items-start gap-2.5 rounded-xl p-3 text-left text-[15px] leading-normal text-green-700">
    <BellOff className="text-conveniat-green mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
    <span>
      {children} {withoutPushText[locale]}
    </span>
  </div>
);
