import type { ChatWithMessagePreview } from '@/features/chat/types/api-dto-types';
import { splitDisplayName } from '@/features/chat/utils/split-display-name';
import type { Locale, StaticTranslationString } from '@/types/types';

const unknownKindText: StaticTranslationString = {
  de: 'Art noch unbekannt',
  en: 'Kind not known yet',
  fr: 'Nature encore inconnue',
};

/** Whose alert it is; the chat's own name says "Notfall von" in front, which the page says already. */
export const alertNameOf = (chat: ChatWithMessagePreview): string =>
  chat.alert?.raisedBy ?? chat.name;

/** The same in short, as people at camp call each other. */
export const alertShortNameOf = (chat: ChatWithMessagePreview): string =>
  splitDisplayName(alertNameOf(chat)).primary;

/** What happened, as the person answered it in the app. */
export const alertKindOf = (chat: ChatWithMessagePreview, locale: Locale): string =>
  chat.alert?.answer ?? unknownKindText[locale];
